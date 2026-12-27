// Night Run: game loop, chase rules, camera, lights, HUD.
import * as THREE from 'three';
import * as TX from './textures.js';
import { buildWorld, N, P, HALF } from './world.js';
import { Vehicle, SPECS, collideCars } from './vehicle.js';
import { buildCar, syncCar } from './carmesh.js';
import { Cop, Traffic, nodeX } from './ai.js';
import { Particles, Rain, Skids, coneMaterial, coneGeo, capHDR } from './fx.js';
import { Post } from './post.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const QUALITY = {
  low:    { pr: 0.7, msaa: 0, reflect: false, shadow: 0,    blur: false, rain: 1200, cones: false },
  medium: { pr: 1.0, msaa: 0, reflect: true,  shadow: 1024, blur: true,  rain: 3000, cones: true },
  high:   { pr: 1.5, msaa: 4, reflect: true,  shadow: 2048, blur: true,  rain: 5000, cones: true },
};
let qName = 'medium', Q = QUALITY.medium;

const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a0c15, 0.0042);
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1700); camera.layers.enable(1);

// ---- sky and image-based lighting
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec3 vD; void main(){ float h = normalize(vD).y;
    vec3 zen = vec3(0.004, 0.007, 0.02), hor = vec3(0.075, 0.04, 0.085), glow = vec3(0.22, 0.09, 0.05);
    vec3 c = mix(hor, zen, smoothstep(0.0, 0.45, h)); c += glow * pow(1.0 - clamp(abs(h), 0.0, 1.0), 14.0);
    if (h < 0.0) c = mix(c, vec3(0.008, 0.01, 0.018), smoothstep(0.0, -0.08, h));
    gl_FragColor = vec4(c, 1.0); }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 12), skyMat); sky.frustumCulled = false; scene.add(sky);
{
  const es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), skyMat));
  const cols = [[6, 1.4, 3], [1.2, 5, 6], [6, 3.6, 1.2], [4, 2.4, 6], [5, 5, 5], [6, 3, 1.4]];
  cols.forEach((c, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(14, 3, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); const a = k / 6 * Math.PI * 2; m.position.set(Math.cos(a) * 30, 4 + (k % 3) * 5, Math.sin(a) * 30); m.lookAt(0, 0, 0); es.add(m); });
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0.03).texture; scene.environmentIntensity = 0.55; pm.dispose();
}

// ---- lights
scene.add(new THREE.HemisphereLight(0x2a3a66, 0x4a3524, 1.1));
const moon = new THREE.DirectionalLight(0x8fa8ff, 0.75);
moon.shadow.camera.left = -60; moon.shadow.camera.right = 60; moon.shadow.camera.top = 60; moon.shadow.camera.bottom = -60; moon.shadow.camera.near = 10; moon.shadow.camera.far = 260; moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.05;
scene.add(moon, moon.target);
const barLights = [new THREE.PointLight(0xff2020, 0, 45, 1.6), new THREE.PointLight(0x2040ff, 0, 45, 1.6)];
barLights.forEach(l => l.position.set(0, -500, 0)); scene.add(...barLights);

// ---- textures and world
const U = { tReflect: { value: null }, tNoise: { value: TX.noiseTexture() }, uRes: { value: new THREE.Vector2(1, 1) }, uWet: { value: 1 } };
const tex = { fac: [TX.facade(1, 0), TX.facade(2, 1)], sidewalk: TX.sidewalk(), hazard: TX.hazard(), asphalt: TX.asphalt(), signs: TX.signAtlas(), glow: TX.glowTex() };
const world = buildWorld(scene, tex, U);
const gh = world.height;

// ---- effects
const sparks = new Particles(1500, true, tex.glow), smoke = new Particles(1500, false, tex.glow), rain = new Rain(5000), skids = new Skids(2500);
scene.add(skids.mesh, smoke.points, sparks.points, rain.mesh);
const post = new Post(renderer, U);
const sound = new Sound();

// ---- cars
const rnd = TX.rng(99);
function makeCar(kind, variant) { const car = { kind, veh: new Vehicle(SPECS[kind]), mesh: buildCar(kind, SPECS[kind], tex.glow, variant) }; scene.add(car.mesh.group); return car; }
const player = makeCar('player');
const headSpot = new THREE.SpotLight(0xdde8ff, 2600, 90, 0.5, 0.7, 1.7);
headSpot.position.set(0, 0.35, 1.6); headSpot.target.position.set(0, -0.9, 26); player.mesh.group.add(headSpot, headSpot.target);
const cops = ['cruiser', 'cruiser', 'interceptor', 'suv', 'interceptor', 'suv'].map((k, i) => new Cop(makeCar(k), k, i));
const traffic = Array.from({ length: 8 }, (_, i) => new Traffic(makeCar('civ', i)));
let activeCops = 0;

// ---- helicopter with a searchlight
const heli = new THREE.Group();
{
  const dark = capHDR(new THREE.MeshStandardMaterial({ color: 0x0d1016, roughness: 0.5, metalness: 0.4 }));
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 2.6, 6, 12).rotateX(Math.PI / 2), dark); heli.add(body);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 4.5), dark); tail.position.set(0, 0.3, -4); heli.add(tail);
  const rotor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.05, 0.35), dark); rotor.position.y = 1.4; heli.add(rotor);
  const rotor2 = rotor.clone(); rotor2.rotation.y = Math.PI / 2; rotor.add(rotor2); heli.userData.rotor = rotor;
  const nav = new THREE.Mesh(new THREE.SphereGeometry(0.18), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.3, 0.2) })); nav.position.set(0, -1.1, -1); heli.add(nav); heli.userData.nav = nav;
  heli.position.set(-30, 45, -30); scene.add(heli);
}
const heliSpot = new THREE.SpotLight(0xcfe0ff, 0, 140, 0.16, 0.5, 1.5); scene.add(heliSpot, heliSpot.target);
const heliCone = new THREE.Mesh(coneGeo(), coneMaterial(new THREE.Color(0.7, 0.82, 1.0), 0.5, 0.9)); heliCone.layers.set(1); heliCone.frustumCulled = false; heliCone.renderOrder = 4; scene.add(heliCone);
const heliPool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex.glow, color: new THREE.Color(0.16, 0.2, 0.28), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
heliPool.layers.set(1); heliPool.renderOrder = 3; scene.add(heliPool);
const heliAim = new THREE.Vector3();

// ---- game state
const G = { state: 'menu', time: 0, score: 0, heat: 1, takedowns: 0, top: 0, bust: 0, shake: 0, flash: 0, sinceHit: 9, paused: false, clock: 0 };
const keys = {};
const camDir = new THREE.Vector3(0, 0, 1), camPos = new THREE.Vector3(0, 3, -8), look = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), focus = new THREE.Vector2(0.5, 0.4);
const DOWN = new THREE.Vector3(0, -1, 0);

function spawnCop(c, dmin, dmax) {
  const p = player.veh, sp = Math.hypot(p.vel.x, p.vel.z);
  let best = null, bs = -1;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const x = nodeX(i), z = nodeX(j), d = Math.hypot(x - p.pos.x, z - p.pos.z);
    if (d < dmin || d > dmax) continue;
    let s = rnd();
    if (sp > 8 && ((x - p.pos.x) * p.vel.x + (z - p.pos.z) * p.vel.z) / (d * sp) > 0.2) s += 0.6;
    if (cops.some(o => o !== c && o.active && Math.hypot(o.car.veh.pos.x - x, o.car.veh.pos.z - z) < 12)) s -= 2;
    if (s > bs) { bs = s; best = [x, z]; }
  }
  if (!best) best = [nodeX(5), nodeX(5)];
  const v = c.car.veh; v.place(best[0], 0.8, best[1], Math.atan2(p.pos.x - best[0], p.pos.z - best[1]));
  v.health = 100; c.wreck = 0; c.active = true; c.st.rev = 0; c.st.stuck = 0; c.car.mesh.group.visible = true;
}
function spawnTraffic(t, dmin, dmax) {
  const p = player.veh;
  for (let tries = 0; tries < 40; tries++) {
    const i = Math.floor(rnd() * (N + 1)), j = Math.floor(rnd() * (N + 1)), d = Math.hypot(nodeX(i) - p.pos.x, nodeX(j) - p.pos.z);
    if (d >= dmin && d <= dmax) { t.spawn(i, j, rnd); return; }
  }
  t.spawn(Math.floor(rnd() * (N + 1)), Math.floor(rnd() * (N + 1)), rnd);
}
function resetRun() {
  world.reset(); sparks.clear(); smoke.clear(); skids.clear();
  player.veh.place(0, 0.8, 0, 0); player.veh.health = 100; player.veh.events.length = 0;
  Object.assign(G, { time: 0, score: 0, heat: 1, takedowns: 0, top: 0, bust: 0, shake: 0, flash: 0, sinceHit: 9 });
  cops.forEach(c => { c.active = false; c.car.mesh.group.visible = false; c.car.veh.place(0, -50, 0, 0); });
  activeCops = 0;
  traffic.forEach(t => spawnTraffic(t, 60, 330));
  camDir.set(0, 0, 1);
}
function start() {
  resetRun(); G.state = 'playing'; G.paused = false;
  $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('hud').classList.remove('hidden');
  sound.start(); toast('RUN', 1.2);
}
function gameOver(reason) {
  G.state = 'over';
  $('overTitle').textContent = reason;
  $('overSub').textContent = reason === 'BUSTED' ? 'They boxed you in.' : 'Your car is a write-off.';
  $('sTime').textContent = fmtTime(G.time); $('sScore').textContent = Math.round(G.score).toLocaleString('en-GB');
  $('sTake').textContent = G.takedowns; $('sTop').textContent = Math.round(G.top * 2.237) + ' mph';
  $('over').classList.remove('hidden'); $('hud').classList.add('hidden');
  player.veh.input.throttle = 0; player.veh.input.brake = 0; player.veh.input.hand = true;
  setTimeout(() => $('again').focus(), 50);
}
const fmtTime = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
let toastT = 0;
function toast(txt, t = 1.6) { const e = $('toast'); e.textContent = txt; e.classList.add('show'); toastT = t; }

// ---- effects helpers
function burst(x, y, z, n, power) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * 6.283, s = power * (0.3 + Math.random());
    sparks.emit(x, y, z, Math.cos(a) * s, 1 + Math.random() * power * 0.8, Math.sin(a) * s, 0.35 + Math.random() * 0.6, 0.09 + Math.random() * 0.08, 0, 4, 1.9 + Math.random(), 0.5, 1, 14, 0.6);
  }
}
function explode(p) {
  burst(p.x, p.y + 0.3, p.z, 70, 9);
  for (let k = 0; k < 16; k++) {
    sparks.emit(p.x + (Math.random() - 0.5) * 2, p.y + 0.4, p.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 4, 0.45 + Math.random() * 0.45, 0.9, 2.2, 1.7, 0.62, 0.14, 0.5, -1, 1.5);
    smoke.emit(p.x, p.y + 0.6, p.z, (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3, 1.6 + Math.random(), 1.5, 2.6, 0.06, 0.06, 0.07, 0.6, -0.6, 0.8);
  }
}
function handleEvents(car, isPlayer) {
  const ev = car.veh.events; if (!ev.length) return;
  for (const e of ev) {
    if (e.scrape) { if (Math.random() < 0.5) burst(e.x, e.y, e.z, 2, 3); continue; }
    burst(e.x, e.y + 0.2, e.z, Math.min(36, 4 + e.dv * 4), 2 + e.dv * 0.5);
    const d = Math.hypot(e.x - player.veh.pos.x, e.z - player.veh.pos.z);
    if (isPlayer) { G.shake = Math.min(1.2, G.shake + e.dv * 0.07); if (e.dv > 4) G.flash = Math.min(0.8, e.dv * 0.05); G.sinceHit = 0; sound.crash(e.dv); }
    else if (d < 70) sound.crash(e.dv * (1 - d / 70) * 0.6);
  }
  ev.length = 0;
}
function wheelFx(car, key, dt, marks) {
  const v = car.veh;
  if (v.pos.distanceToSquared(camera.position) > 110 * 110) return;
  v.forward(v1); const sx = v1.z, sz = -v1.x;
  for (let i = 0; i < 4; i++) {
    const w = v.wheels[i], on = w.contact && w.skid > 0.4;
    if (marks) skids.mark(key * 4 + i, on, w.cp.x, w.cp.y + 0.03, w.cp.z, sx, sz);
    if (!w.contact) continue;
    if (w.skid > 0.3 && Math.random() < dt * 45) smoke.emit(w.cp.x, w.cp.y + 0.15, w.cp.z, v.vel.x * 0.15 + (Math.random() - 0.5), 0.5 + Math.random(), v.vel.z * 0.15 + (Math.random() - 0.5), 0.8 + Math.random() * 0.6, 0.5, 2.2, 0.42, 0.43, 0.46, 0.2 * w.skid, -0.3, 1.2);
    if (!w.front && v.speed > 13 && Math.random() < dt * 0.9 * v.speed) smoke.emit(w.cp.x, w.cp.y + 0.1, w.cp.z, v.vel.x * 0.35 + (Math.random() - 0.5) * 1.5, 1 + Math.random() * 1.6, v.vel.z * 0.35 + (Math.random() - 0.5) * 1.5, 0.4 + Math.random() * 0.3, 0.3, 2.4, 0.5, 0.56, 0.66, 0.1, 5, 0.5);
  }
}

// ---- simulation
const cars = [];
function update(dt) {
  const p = player.veh;
  if (G.state === 'playing') {
    p.input.throttle = keys.ArrowUp || keys.KeyW ? 1 : 0; p.input.brake = keys.ArrowDown || keys.KeyS ? 1 : 0;
    p.input.steer = (keys.ArrowLeft || keys.KeyA ? 1 : 0) - (keys.ArrowRight || keys.KeyD ? 1 : 0); p.input.hand = !!keys.Space;
    G.time += dt; G.sinceHit += dt;
    G.heat = Math.min(5, 1 + Math.floor(G.time / 22) + Math.min(1, Math.floor(G.takedowns / 3)));
    const want = Math.min(cops.length, G.heat + 1);
    while (activeCops < want) { const c = cops[activeCops++]; c.base = 0.92 + G.heat * 0.04; spawnCop(c, activeCops <= 2 ? 60 : 110, activeCops <= 2 ? 110 : 190); if (activeCops > 2) toast('HEAT ' + G.heat + (G.heat === 2 ? '  AIR UNIT INBOUND' : ''), 2); }
    if (p.speed > 5) G.score += dt * 10 * G.heat;
    G.top = Math.max(G.top, p.speed);
  }
  let near = 0, sirenD = 999;
  for (const c of cops) {
    if (!c.active) continue;
    if (G.state === 'playing') c.update(dt, p, world); else { c.car.veh.input.throttle = 0; c.car.veh.input.hand = true; }
    if (c.wreck > 0) { c.wreck -= dt; if (c.wreck <= 0 && G.state === 'playing') spawnCop(c, 120, 200); continue; }
    sirenD = Math.min(sirenD, c.dist);
    if (c.dist < 8.5) near++;
    if (c.car.veh.health <= 0) { c.wreck = 7; G.takedowns++; G.score += 500; toast('TAKEDOWN +500'); explode(c.car.veh.pos); sound.crash(14); }
    else if (c.dist > 280 && G.state === 'playing') spawnCop(c, 110, 190);
  }
  for (const t of traffic) {
    t.update(dt, rnd);
    const d = t.car.veh.pos.distanceTo(p.pos);
    if (d > 340) spawnTraffic(t, 150, 300);
    else if (G.state === 'playing' && d < 3.5 && p.speed > 18 && t.missT <= 0 && G.sinceHit > 0.6) { t.missT = 4; G.score += 100; toast('NEAR MISS +100', 1.1); }
  }
  // physics substeps
  cars.length = 0; cars.push(player); for (const c of cops) if (c.active) cars.push(c.car); for (const t of traffic) cars.push(t.car);
  const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
  for (let s = 0; s < n; s++) {
    for (const c of cars) { c.veh.step(h, gh); c.veh.collideWorld(world); }
    for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) collideCars(cars[a].veh, cars[b].veh);
  }
  cars.forEach((c, k) => { handleEvents(c, k === 0); wheelFx(c, k, dt, c.kind !== 'civ'); });
  for (const c of cops) if (c.active && c.wreck > 0) {
    const q = c.car.veh.pos;
    if (Math.random() < dt * 30) smoke.emit(q.x, q.y + 0.6, q.z, (Math.random() - 0.5), 2 + Math.random() * 2, (Math.random() - 0.5), 1.8, 0.8, 2.2, 0.05, 0.05, 0.06, 0.55, -0.5, 0.5);
    if (Math.random() < dt * 25) sparks.emit(q.x + (Math.random() - 0.5), q.y + 0.5, q.z + (Math.random() - 0.5), 0, 1.5 + Math.random() * 2, 0, 0.4, 0.6, 1, 1.6, 0.6, 0.12, 0.5, -1, 1);
  }
  if (G.state === 'playing') {
    if (p.health < 35 && Math.random() < dt * (40 - p.health)) smoke.emit(p.pos.x, p.pos.y + 0.5, p.pos.z, (Math.random() - 0.5), 1.5 + Math.random(), (Math.random() - 0.5), 1.2, 0.5, 2, 0.1, 0.1, 0.11, 0.4, -0.4, 0.6);
    G.bust = clamp(G.bust + (p.speed < 3.5 && near > 0 ? dt / 3.2 : -dt / 1.2), 0, 1);
    if (G.bust >= 1) gameOver('BUSTED');
    else if (p.health <= 0) { explode(p.pos); sound.crash(18); gameOver('WRECKED'); }
  }
  // sound
  const gs = [0, 13, 23, 34, 46, 62], sp = Math.abs(p.fwdSpeed); let g = 1; while (g < 5 && sp > gs[g]) g++;
  G.gear = p.fwdSpeed < -1 ? 'R' : g; G.rpm = clamp(0.22 + 0.78 * (sp - gs[g - 1]) / (gs[g] - gs[g - 1]), 0, 1.1);
  sound.update(G.rpm, p.input.throttle, Math.max(...p.wheels.map(w => w.skid)) * clamp(p.speed / 12, 0, 1), sirenD, G.state === 'playing');
}

// ---- per-frame visuals
function visuals(dt, time) {
  const p = player.veh;
  syncCar(player, time, p.health > 0 || G.state !== 'over');
  headSpot.intensity = p.health > 0 ? 2600 : 0;
  let l0 = null, l1 = null;
  for (const c of cops) if (c.active) {
    syncCar(c.car, time, c.wreck <= 0);
    if (c.wreck <= 0) { if (!l0 || c.dist < l0.dist) { l1 = l0; l0 = c; } else if (!l1 || c.dist < l1.dist) l1 = c; }
  }
  [l0, l1].forEach((c, k) => {
    const L = barLights[k];
    if (!c || !c.car.mesh.barState) { L.intensity = 0; L.position.set(0, -500, 0); return; }
    L.color.setHex(c.car.mesh.barState === 1 ? 0xff2020 : 0x2848ff); L.intensity = 110; L.position.copy(c.car.veh.pos); L.position.y += 1.6;
  });
  for (const t of traffic) syncCar(t.car, time, true);
  world.update(dt); sparks.update(dt); smoke.update(dt);

  // camera
  const menu = G.state !== 'playing';
  if (menu) {
    // Slow orbit that starts behind the car and keeps it in the right half of the frame, clear of the menu.
    const a = 3.9 + time * 0.12, sx = Math.sin(a), cz = Math.cos(a);
    camPos.set(p.pos.x + sx * 8.5, p.pos.y + 1.5 + Math.sin(time * 0.2) * 0.4, p.pos.z + cz * 8.5);
    look.set(p.pos.x - cz * 3.2, p.pos.y + 0.5, p.pos.z + sx * 3.2); camera.fov = 50;
  } else {
    p.forward(v1); v1.y = 0; v1.normalize();
    const sp = Math.hypot(p.vel.x, p.vel.z);
    if (sp > 6 && p.fwdSpeed > 0) v1.addScaledVector(v2.set(p.vel.x / sp, 0, p.vel.z / sp), clamp(sp / 30, 0, 0.7)).normalize();
    camDir.lerp(v1, 1 - Math.exp(-dt * 4.5)).normalize();
    v2.copy(p.pos).addScaledVector(camDir, -(7.4 + sp * 0.035)); v2.y = Math.max(gh(v2.x, v2.z) + 1.2, p.pos.y + 2.35);
    camPos.lerp(v2, 1 - Math.exp(-dt * 12));
    const b = world.blockAt(camPos.x, camPos.z), c = b && b.col, mgn = 0.8;
    if (c && camPos.x > c.x0 - mgn && camPos.x < c.x1 + mgn && camPos.z > c.z0 - mgn && camPos.z < c.z1 + mgn) {
      const dl = camPos.x - (c.x0 - mgn), dr = c.x1 + mgn - camPos.x, dn = camPos.z - (c.z0 - mgn), df = c.z1 + mgn - camPos.z, mn = Math.min(dl, dr, dn, df);
      if (mn === dl) camPos.x = c.x0 - mgn; else if (mn === dr) camPos.x = c.x1 + mgn; else if (mn === dn) camPos.z = c.z0 - mgn; else camPos.z = c.z1 + mgn;
    }
    look.copy(p.pos).addScaledVector(camDir, 4.5); look.y += 1.0;
    camera.fov += (60 + clamp(sp / 55, 0, 1) * 20 - camera.fov) * Math.min(1, dt * 4);
  }
  G.shake = Math.max(0, G.shake - dt * 2.2); G.flash = Math.max(0, G.flash - dt * 1.6);
  const sh = G.shake * G.shake * 0.5 + (menu ? 0 : clamp((p.speed - 30) / 40, 0, 1) * 0.02);
  camera.position.set(camPos.x + (Math.random() - 0.5) * sh, camPos.y + (Math.random() - 0.5) * sh, camPos.z + (Math.random() - 0.5) * sh);
  camera.lookAt(look); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  sky.position.copy(camera.position);
  v1.copy(p.pos).project(camera); focus.set(v1.x * 0.5 + 0.5, v1.y * 0.5 + 0.5);

  moon.position.set(p.pos.x + 45, 110, p.pos.z + 30); moon.target.position.copy(p.pos);
  rain.update(time, camera.position, p.vel);
  const ps = post.h / (2 * Math.tan(camera.fov * Math.PI / 360)); sparks.mat.uniforms.uScale.value = ps; smoke.mat.uniforms.uScale.value = ps;

  // helicopter
  const heliOn = G.state === 'menu' || G.heat >= 2;
  const tx = p.pos.x - 26 + Math.sin(time * 0.31) * 10, tz = p.pos.z - 22 + Math.cos(time * 0.23) * 10, ty = heliOn ? 44 + Math.sin(time * 0.7) * 1.5 : 150;
  const hk = 1 - Math.exp(-dt * 0.9);
  heli.position.x += (tx - heli.position.x) * hk; heli.position.y += (ty - heli.position.y) * hk; heli.position.z += (tz - heli.position.z) * hk;
  heli.userData.rotor.rotation.y += dt * 38; heli.userData.nav.visible = (time % 1) < 0.5;
  heli.rotation.y = Math.atan2(p.pos.x - heli.position.x, p.pos.z - heli.position.z);
  v1.set(p.pos.x + p.vel.x * 0.25, gh(p.pos.x, p.pos.z), p.pos.z + p.vel.z * 0.25);
  heliAim.lerp(v1, 1 - Math.exp(-dt * 3.2));
  const lit = heliOn && heli.position.y < 70;
  heliSpot.intensity = lit ? 3400 : 0; heliSpot.position.copy(heli.position); heliSpot.target.position.copy(heliAim);
  heliCone.visible = heliPool.visible = lit && Q.cones;
  if (lit) {
    v2.subVectors(heliAim, heli.position); const len = v2.length(); v2.multiplyScalar(1 / len);
    heliCone.position.copy(heli.position); heliCone.quaternion.setFromUnitVectors(DOWN, v2); const rr = len * 0.13; heliCone.scale.set(rr, len, rr);
    heliPool.position.copy(heliAim); heliPool.position.y += 0.08; heliPool.scale.set(rr * 4.2, 1, rr * 4.2);
  }
}

// ---- HUD
const mapC = $('map'), mctx = mapC.getContext('2d');
let hudT = 0;
function hud(dt) {
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
  hudT -= dt; if (hudT > 0 || G.state !== 'playing') return; hudT = 0.05;
  const p = player.veh;
  $('speed').textContent = Math.round(p.speed * 2.237); $('gear').textContent = G.gear;
  $('score').textContent = Math.round(G.score).toLocaleString('en-GB'); $('time').textContent = fmtTime(G.time);
  $('dmg').style.transform = `scaleX(${p.health / 100})`; $('dmg').classList.toggle('low', p.health < 35);
  $('rev').style.transform = `scaleX(${clamp(G.rpm, 0, 1)})`;
  const pips = $('heat').children; for (let i = 0; i < 5; i++) pips[i].classList.toggle('on', i < G.heat);
  $('bust').classList.toggle('show', G.bust > 0.05); $('bustFill').style.transform = `scaleX(${G.bust})`;
  // minimap, heading up
  const S = 168, k = S / 380, yaw = p.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), lx = fz, lz = -fx;
  const mx = (x, z) => S / 2 - ((x - p.pos.x) * lx + (z - p.pos.z) * lz) * k, my = (x, z) => S / 2 - ((x - p.pos.x) * fx + (z - p.pos.z) * fz) * k;
  mctx.clearRect(0, 0, S, S); mctx.save(); mctx.beginPath(); mctx.arc(S / 2, S / 2, S / 2 - 2, 0, 7); mctx.clip();
  mctx.fillStyle = 'rgba(7,10,18,0.72)'; mctx.fillRect(0, 0, S, S);
  mctx.strokeStyle = 'rgba(150,170,200,0.55)'; mctx.lineWidth = 18 * k; mctx.beginPath();
  for (let i = 0; i <= N; i++) { const c = nodeX(i); mctx.moveTo(mx(c, -HALF), my(c, -HALF)); mctx.lineTo(mx(c, HALF), my(c, HALF)); mctx.moveTo(mx(-HALF, c), my(-HALF, c)); mctx.lineTo(mx(HALF, c), my(HALF, c)); }
  mctx.stroke();
  for (const c of cops) if (c.active && c.wreck <= 0) { const q = c.car.veh.pos; mctx.fillStyle = (G.time * 4 | 0) % 2 ? '#ff2d55' : '#4d7cff'; mctx.beginPath(); mctx.arc(mx(q.x, q.z), my(q.x, q.z), 4, 0, 7); mctx.fill(); }
  mctx.fillStyle = '#ff5a1f'; mctx.beginPath(); mctx.moveTo(S / 2, S / 2 - 8); mctx.lineTo(S / 2 + 5.5, S / 2 + 6); mctx.lineTo(S / 2 - 5.5, S / 2 + 6); mctx.fill();
  mctx.restore();
}

// ---- quality and sizing
function applyQuality(name) {
  qName = name; Q = QUALITY[name];
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, pr = Q.pr < 1 ? Q.pr * Math.min(devicePixelRatio || 1, 1) : Math.min(devicePixelRatio || 1, Q.pr);
  renderer.setPixelRatio(Math.max(0.5, pr)); renderer.setSize(w, h, false);
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  post.build(s.x, s.y, Q);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  moon.castShadow = Q.shadow > 0;
  if (Q.shadow && moon.shadow.mapSize.x !== Q.shadow) { moon.shadow.mapSize.set(Q.shadow, Q.shadow); if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; } }
  rain.setCount(Q.rain); world.cone.visible = Q.cones;
  document.querySelectorAll('input[name=q]').forEach(r => { r.checked = r.value === name; });
}
addEventListener('resize', () => applyQuality(qName));
document.querySelectorAll('input[name=q]').forEach(r => r.addEventListener('change', () => { autoQ = false; applyQuality(r.value); }));
let autoQ = true, slowT = 0, fpsAvg = 60;

// ---- input
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT' && e.code !== 'Enter') return;
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'Enter' && G.state !== 'playing') start();
  if (e.code === 'KeyR' && G.state === 'playing') start();
  if (e.code === 'KeyM') $('mute').textContent = sound.toggle() ? 'Sound off (M)' : 'Sound on (M)';
  if (e.code === 'KeyP' && G.state === 'playing') { G.paused = !G.paused; $('pause').classList.toggle('show', G.paused); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
$('start').addEventListener('click', start); $('again').addEventListener('click', start);
$('mute').addEventListener('click', () => { sound.start(); $('mute').textContent = sound.toggle() ? 'Sound off (M)' : 'Sound on (M)'; });

// ---- main loop
resetRun(); applyQuality(qName);
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now;
  if (document.hidden || raw <= 0) return;
  const dt = Math.min(0.05, raw);
  if (!G.paused) { G.clock += dt; update(dt); }
  visuals(G.paused ? 0 : dt, G.clock);
  post.render(scene, camera, look, dt, G.clock, G.flash + (player.veh.health < 25 && G.state === 'playing' ? 0.12 : 0), focus);
  hud(dt);
  // Step the quality down if the machine cannot keep up.
  fpsAvg += (1 / raw - fpsAvg) * 0.05;
  if (autoQ && qName !== 'low' && G.clock > 4) { slowT = fpsAvg < 27 ? slowT + raw : 0; if (slowT > 3) { slowT = 0; fpsAvg = 60; applyQuality(qName === 'high' ? 'medium' : 'low'); toast('Graphics lowered for speed', 2.2); } }
}
requestAnimationFrame(frame);
window.__game = { step: update, scene, post, heli, G, player, cops, traffic, world, keys, start, applyQuality, camera, get fps() { return fpsAvg; } };
