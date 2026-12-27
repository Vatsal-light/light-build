// Night Run, London: game loop, day and night, weather, chase rules, wreckage, camera, HUD.
import * as THREE from 'three';
import * as TX from './textures.js';
import { buildWorld, cx, slope, CL, WALL, KERB, LANES } from './world.js';
import { Vehicle, SPECS, collideCars } from './vehicle.js';
import { buildCar, syncCar, deformCar, repairCar, charCar, busGlass, PAINTS } from './carmesh.js';
import { Cop, Traffic, Auto } from './ai.js';
import { Particles, Rain, Skids } from './fx.js';
import { Post } from './post.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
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
scene.fog = new THREE.FogExp2(0x0a0c15, 0.0036);
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 1900); camera.layers.enable(1);

// ---- sky: gradient, sun, moon, stars and drifting cloud
const U = { tReflect: { value: null }, tNoise: { value: TX.noiseTexture() }, uRes: { value: new THREE.Vector2(1, 1) }, uWet: { value: 0 } };
const env = { zen: new THREE.Color(), hor: new THREE.Color(), sunDir: new THREE.Vector3(0, 1, 0), sunCol: new THREE.Color(), fog: 0.0036 };
const skyU = { uZen: { value: env.zen }, uHor: { value: env.hor }, uSun: { value: env.sunDir }, uSunCol: { value: env.sunCol }, uMoon: { value: new THREE.Vector3(-0.4, 0.75, -0.5).normalize() }, uCloudCol: { value: new THREE.Color() }, uNight: { value: 0 }, uTime: { value: 0 }, uCloud: { value: 0.3 }, tNoise: U.tNoise };
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform vec3 uZen, uHor, uSun, uSunCol, uMoon, uCloudCol; uniform float uNight, uTime, uCloud; uniform sampler2D tNoise; varying vec3 vD;
    float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    void main(){ vec3 d = normalize(vD); float h = d.y;
      vec3 c = mix(uHor, uZen, smoothstep(0.0, 0.5, h));
      float sd = max(dot(d, uSun), 0.0); c += uSunCol * (smoothstep(0.9994, 0.9997, sd) * 30.0 + pow(sd, 14.0) * 0.4);
      float md = max(dot(d, uMoon), 0.0); c += vec3(0.75, 0.82, 1.0) * uNight * (smoothstep(0.9996, 0.9998, md) * 5.0 + pow(md, 260.0) * 0.12);
      vec2 uv = d.xz / (abs(h) + 0.14) * 0.3 + uTime * 0.003;
      float n = texture2D(tNoise, uv).r * 0.62 + texture2D(tNoise, uv * 2.7 + 0.3).r * 0.38;
      float cl = smoothstep(0.52 - uCloud * 0.3, 0.8 - uCloud * 0.3, n) * smoothstep(0.0, 0.16, h);
      c += step(0.9988, hash(floor(d * 240.0))) * uNight * step(0.04, h) * 1.4 * (1.0 - cl);
      c = mix(c, uCloudCol * (0.7 + 0.6 * n), cl * 0.9);
      if (h < 0.0) c = mix(c, uHor * 0.55, smoothstep(0.0, -0.1, h));
      gl_FragColor = vec4(c, 1.0); }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 12), skyMat); sky.frustumCulled = false; scene.add(sky);
{ // a neutral overcast environment for reflections on paint and glass
  const es = new THREE.Scene(), em = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vD; void main(){ float h = normalize(vD).y; vec3 c = mix(vec3(0.75, 0.8, 0.9), vec3(0.3, 0.45, 0.8), smoothstep(0.0, 0.7, h)); c = mix(c, vec3(0.12, 0.11, 0.1), smoothstep(0.02, -0.12, h)); c += vec3(2.0, 1.8, 1.5) * pow(max(dot(normalize(vD), normalize(vec3(0.5, 0.6, 0.3))), 0.0), 40.0); gl_FragColor = vec4(c, 1.0); }` });
  es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 8), em));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0.03).texture; pm.dispose();
}

// ---- lights
const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 420 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
scene.add(sun, sun.target);
const barLights = [0, 1].map(() => new THREE.PointLight(0x2050ff, 0, 42, 1.6));
const lampLights = [0, 1, 2].map(() => new THREE.PointLight(0xffb468, 0, 30, 1.5));
[...barLights, ...lampLights].forEach(l => { l.position.set(0, -500, 0); scene.add(l); });

// ---- world and effects
const glow = TX.glowTex();
const world = buildWorld(scene, U, glow);
const gh = world.height;
const sparks = new Particles(1800, true, glow), smoke = new Particles(1800, false, glow), rain = new Rain(5000), skids = new Skids(2500);
scene.add(skids.mesh, smoke.points, sparks.points, rain.mesh);
const post = new Post(renderer, U);
const sound = new Sound();

// ---- cars
const rnd = TX.rng(99);
function mk(kind, o) { const spec = SPECS[kind], veh = new Vehicle(spec), car = buildCar(spec, glow, o); scene.add(car.group); return { veh, car }; }
const player = { ...mk('player', { color: 0xe8410c, beams: true }), active: true };
const headSpot = new THREE.SpotLight(0xdde8ff, 0, 95, 0.5, 0.7, 1.7);
headSpot.position.set(0, 0.3, 1.7); headSpot.target.position.set(0, -0.9, 26); player.car.group.add(headSpot, headSpot.target);
const cops = ['cruiser', 'cruiser', 'suv', 'cruiser', 'suv'].map((k, i) => { const e = mk(k, { police: true, beams: true, color: 0xf0f0ee }), c = new Cop(e.veh, e.car, [-2.2, 2.2, -4.2, 4.2, 0][i]); c.car.flash = i * 0.37; c.fire = 0; return c; });
const TK = ['civ', 'hatch', 'cab', 'civ', 'hatch', 'van', 'bus', 'cab', 'civ', 'hatch', 'suv', 'cab', 'bus', 'civ', 'van', 'hatch'];
const traffic = TK.map((k, i) => { const color = k === 'cab' ? 0x0b0b0d : k === 'van' ? 0xe2e2de : k === 'bus' ? 0xb00d0d : PAINTS[(i * 5 + 2) % PAINTS.length]; const e = mk(k, { color }), t = new Traffic(e.veh, e.car, k); t.fire = 0; return t; });
const all = [player, ...cops, ...traffic];
const ai = { world, player: player.veh, cars: all };
const auto = new Auto();

// ---- game state
const G = { state: 'menu', time: 0, score: 0, heat: 1, takedowns: 0, top: 0, bust: 0, shake: 0, flash: 0, sinceHit: 9, paused: false, clock: 0, tod: 0.715, night: 0, rain: 0, wet: 0, air: 0, dist: 0, lastZ: 0, auto: false, spawnT: 0, fire: 0, lift: 0 };
const keys = {};
const camDir = new THREE.Vector3(0, 0, 1), camPos = new THREE.Vector3(0, 3, -8), look = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), focus = new THREE.Vector2(0.5, 0.4), qT = new THREE.Quaternion();
const debris = [];

function hide(e) { e.active = false; e.car.group.visible = false; e.veh.place(0, -200, 0, 0); e.veh.asleep = true; e.fire = 0; }
function spawnTraffic(t, zMin, zMax) {
  const p = player.veh, r = rnd(), s = r < 0.58 ? -1 : 1, lane = LANES[s > 0 ? (rnd() < 0.5 ? 0 : 1) : (rnd() < 0.5 ? 2 : 3)];
  const z = p.pos.z + zMin + rnd() * (zMax - zMin);
  for (const o of traffic) if (o.active && Math.abs(o.veh.pos.z - z) < 22 && Math.abs(o.d - lane) < 2) return false;
  const v = t.kind === 'bus' ? 8.5 + rnd() * 2.5 : 10.5 + rnd() * 4.5;
  repairCar(t.car); t.spawn(z, lane, s, v, false); t.fire = 0; t.car.group.visible = true;
  return true;
}
function spawnCop(c) {
  const p = player.veh, z = p.pos.z - 58 - rnd() * 22;
  let d = clamp(c.slot * 0.8, -5.4, 5.4);
  for (const o of all) if (o !== c && o.active && Math.abs(o.veh.pos.z - z) < 9 && Math.abs(o.veh.pos.x - cx(o.veh.pos.z) - d) < 2.6) d = -d;
  repairCar(c.car); c.spawn(z, d); c.fire = 0; c.car.group.visible = true;
  const v = Math.max(p.vel.z, 12); c.veh.vel.set(slope(z) * v, 0, v);
}
function clearDebris() { for (const d of debris) scene.remove(d.m); debris.length = 0; }
function resetRun() {
  world.reset(); sparks.clear(); smoke.clear(); skids.clear(); clearDebris();
  const p = player.veh; repairCar(player.car); p.place(LANES[1], p.spec.com + 0.05, 0, 0); p.health = 100; p.vel.set(0, 0, 16); p.boost = 1; p.parked = false;
  Object.assign(G, { time: 0, score: 0, heat: 1, takedowns: 0, top: 0, bust: 0, shake: 0, flash: 0, sinceHit: 9, air: 0, dist: 0, lastZ: 0, spawnT: 0, fire: 0 });
  cops.forEach(c => { hide(c); c.respawn = 0; c.dead = false; });
  traffic.forEach(hide);
  world.update(0, 0, G.clock);
  let n = 0; for (const t of traffic) { if (n >= 7) break; if (spawnTraffic(t, 70 + n * 45, 110 + n * 45)) n++; }
  camDir.set(0, 0, 1); auto.d = LANES[1]; auto.st = {};
}
function start() {
  G.tod = 0.66; resetRun(); G.state = 'playing'; G.paused = false;
  $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('hud').classList.remove('hidden'); $('pause').classList.remove('show');
  sound.start(); toast('RUN', 1.2);
}
function gameOver(reason) {
  G.state = 'over';
  $('overTitle').textContent = reason;
  $('overSub').textContent = reason === 'BUSTED' ? 'They boxed you in.' : 'Your car is a write-off.';
  $('sTime').textContent = fmtTime(G.time); $('sScore').textContent = Math.round(G.score).toLocaleString('en-GB');
  $('sTake').textContent = G.takedowns; $('sDist').textContent = (G.dist / 1609).toFixed(1) + ' mi';
  $('over').classList.remove('hidden'); $('hud').classList.add('hidden');
  const i = player.veh.input; i.throttle = 0; i.brake = 0; i.steer = 0; i.hand = true;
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
function glassBurst(x, y, z, n) { for (let k = 0; k < n; k++) sparks.emit(x, y + 0.4, z, (Math.random() - 0.5) * 7, 1 + Math.random() * 4, (Math.random() - 0.5) * 7, 0.5 + Math.random() * 0.5, 0.05, 0, 0.7, 0.85, 1.0, 0.8, 14, 0.4); }
function flames(p, dt, k) {
  if (Math.random() < dt * 34 * k) sparks.emit(p.x + (Math.random() - 0.5) * 1.4, p.y + 0.3, p.z + (Math.random() - 0.5) * 2.2, (Math.random() - 0.5), 1.6 + Math.random() * 2.2, (Math.random() - 0.5), 0.4 + Math.random() * 0.4, 0.7, 1.2, 1.9, 0.62, 0.13, 0.5, -1.5, 1);
  if (Math.random() < dt * 26) smoke.emit(p.x + (Math.random() - 0.5), p.y + 0.8, p.z + (Math.random() - 0.5), (Math.random() - 0.5) * 1.5 + 1.2, 2.2 + Math.random() * 2, (Math.random() - 0.5) * 1.5, 2.2 + Math.random(), 0.9, 2.4, 0.045, 0.045, 0.05, 0.6, -0.6, 0.4);
}
function explode(p) {
  burst(p.x, p.y + 0.3, p.z, 60, 9);
  for (let k = 0; k < 14; k++) {
    sparks.emit(p.x + (Math.random() - 0.5) * 2, p.y + 0.4, p.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 4, 2 + Math.random() * 4, (Math.random() - 0.5) * 4, 0.45 + Math.random() * 0.45, 0.9, 2.2, 1.7, 0.62, 0.14, 0.5, -1, 1.5);
    smoke.emit(p.x, p.y + 0.6, p.z, (Math.random() - 0.5) * 3, 2 + Math.random() * 3, (Math.random() - 0.5) * 3, 1.6 + Math.random(), 1.5, 2.6, 0.06, 0.06, 0.07, 0.6, -0.6, 0.8);
  }
}
// A part that has come off a car becomes loose wreckage on the road.
function shed(src, veh) {
  const m = src.clone(true); m.visible = true; src.getWorldPosition(m.position); src.getWorldQuaternion(m.quaternion); scene.add(m);
  debris.push({ m, vel: veh.vel.clone().multiplyScalar(0.75).add(v1.set((Math.random() - 0.5) * 5, 2 + Math.random() * 3, (Math.random() - 0.5) * 5)), ang: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14), life: 16 });
  if (debris.length > 40) scene.remove(debris.shift().m);
}
function handleEvents(e, isPlayer) {
  const veh = e.veh, ev = veh.events; let worst = 0; if (!ev.length) return 0;
  for (const q of ev) {
    if (q.scrape) { if (Math.random() < 0.5) burst(q.x, q.y, q.z, 2, 3); continue; }
    worst = Math.max(worst, q.dv);
    const d = Math.hypot(q.x - player.veh.pos.x, q.z - player.veh.pos.z);
    if (d < 140) {
      burst(q.x, q.y + 0.2, q.z, Math.min(30, 3 + q.dv * 3), 2 + q.dv * 0.5);
      if (q.dv > 5) glassBurst(q.x, q.y, q.z, Math.min(24, q.dv * 2));
      if (q.dv > 4) for (let k = 0; k < 4; k++) smoke.emit(q.x, q.y + 0.4, q.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 1 + Math.random(), 0.7, 2, 0.3, 0.3, 0.32, 0.3, -0.3, 1);
    }
    e.car.group.updateMatrixWorld(true);
    for (const part of deformCar(e.car, veh, q.x, q.y, q.z, q.nx || 0, q.nz || 0, q.dv)) shed(part.mesh, veh);
    if (q.dv > 9 && (!isPlayer || veh.health < 30) && Math.random() < 0.55) {
      let bi = -1, bd = 9; veh.wheels.forEach((w, i) => { if (w.off) return; const dd = Math.hypot(w.cp.x - q.x, w.cp.z - q.z); if (dd < bd) { bd = dd; bi = i; } });
      if (bi >= 0 && bd < 1.6) { veh.wheels[bi].off = true; shed(e.car.wheels[bi].spin, veh); }
    }
    if (isPlayer) { G.shake = Math.min(1.2, G.shake + q.dv * 0.07); if (q.dv > 4) G.flash = Math.min(0.8, q.dv * 0.05); if (q.dv > 1.5) G.sinceHit = 0; sound.crash(q.dv); }
    else if (d < 80 && !q.quiet) sound.crash(q.dv * (1 - d / 80) * 0.6);
  }
  ev.length = 0;
  return worst;
}
function wheelFx(e, key, dt, marks) {
  const v = e.veh;
  if (v.asleep || v.pos.distanceToSquared(camera.position) > 110 * 110) return;
  v.forward(v1); const sx = v1.z, sz = -v1.x;
  for (let i = 0; i < 4; i++) {
    const w = v.wheels[i], on = w.contact && w.skid > 0.4;
    if (marks) skids.mark(key * 4 + i, on, w.cp.x, w.cp.y + 0.03, w.cp.z, sx, sz);
    if (!w.contact) continue;
    if (w.skid > 0.3 && Math.random() < dt * 45) smoke.emit(w.cp.x, w.cp.y + 0.15, w.cp.z, v.vel.x * 0.15 + (Math.random() - 0.5), 0.5 + Math.random(), v.vel.z * 0.15 + (Math.random() - 0.5), 0.8 + Math.random() * 0.6, 0.5, 2.2, 0.62, 0.63, 0.66, 0.22 * w.skid, -0.3, 1.2);
    if (!w.front && G.wet > 0.2 && v.speed > 13 && Math.random() < dt * 0.9 * v.speed * G.wet) smoke.emit(w.cp.x, w.cp.y + 0.1, w.cp.z, v.vel.x * 0.35 + (Math.random() - 0.5) * 1.5, 1 + Math.random() * 1.6, v.vel.z * 0.35 + (Math.random() - 0.5) * 1.5, 0.4 + Math.random() * 0.3, 0.3, 2.4, 0.6, 0.66, 0.74, 0.1, 5, 0.5);
  }
}
// Cones, barriers, bollards and lamp posts get knocked flying.
function knockCheck(e, isPlayer) {
  const veh = e.veh; if (veh.asleep || veh.speed < 1.5) return;
  veh.forward(v1); const fx = v1.x, fz = v1.z;
  for (let i = -1; i <= 1; i += 2) {
    const ch = world.chunkAt(veh.pos.z + i * veh.hl); if (!ch || (i === 1 && ch === world.chunkAt(veh.pos.z - veh.hl))) continue;
    for (const k of ch.knocks) {
      if (k.state) continue;
      const dx = k.x - veh.pos.x, dz = k.z - veh.pos.z, lz = dx * fx + dz * fz, lx = dx * fz - dz * fx;
      if (Math.abs(lz) > veh.hl + k.r || Math.abs(lx) > veh.hw + k.r || veh.pos.y - veh.spec.com > 1.2) continue;
      const sp = veh.speed, inv = 1 / Math.max(sp, 0.1), slow = k.slow * Math.min(1, 1350 / veh.m);
      world.knock(k, veh.vel.x * inv, veh.vel.z * inv, sp);
      veh.vel.multiplyScalar(1 - slow);
      if (sp > 8) veh.health = Math.max(0, veh.health - k.dmg * (isPlayer ? 1 : 0.4));
      veh.events.push({ x: k.x, y: veh.pos.y, z: k.z, dv: slow * sp * 1.6 + 0.7, nx: -veh.vel.x * inv, nz: -veh.vel.z * inv, quiet: !isPlayer });
      if (k.lamp) burst(k.x, 5.4, k.z, 26, 5);
      if (isPlayer && G.state === 'playing' && k.slow < 0.03) G.score += 5;
    }
  }
}

// ---- simulation
const phys = [];
function update(dt) {
  const p = player.veh, pz = p.pos.z;
  G.tod = (G.tod + dt / 240) % 1;
  const rs = Math.sin(G.clock / 160 * 6.2832 - 0.9); G.rain = sstep(0.2, 0.7, rs);
  G.wet = clamp(G.wet + (G.rain > 0.15 ? dt / 9 : -dt / 45), 0, 1);
  const playing = G.state === 'playing';
  if (playing) {
    G.time += dt; G.sinceHit += dt;
    if (G.auto) { auto.update(dt, ai, p, 27 + 10 * clamp(G.time / 150, 0, 1)); p.boost = 1.15; }
    else {
      const boost = keys.ArrowUp || keys.KeyW || keys.ShiftLeft || keys.ShiftRight, brk = keys.ArrowDown || keys.KeyS;
      const vT = 26 + 12 * clamp(G.time / 150, 0, 1) + (boost ? 9 : 0);
      p.input.throttle = brk ? 0 : clamp((vT - p.fwdSpeed) * 0.4, 0, 1); p.input.brake = brk ? 1 : 0; p.boost = boost ? 1.5 : 1.15;
      const st = (keys.ArrowLeft || keys.KeyA ? 1 : 0) - (keys.ArrowRight || keys.KeyD ? 1 : 0); p.input.hand = !!keys.Space;
      // hands off, the car follows the bend in the road by itself; the keys are for dodging
      if (st === 0 && p.fwdSpeed > 5) { let e = Math.atan(slope(pz + 6 + p.speed * 0.25)) - p.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); p.input.steer = clamp(e * 2.2, -0.5, 0.5); } else p.input.steer = st;
    }
    p.gripK = 1 - G.wet * 0.1;
    const heat = Math.min(5, 1 + Math.floor(G.time / 28));
    if (heat !== G.heat) { G.heat = heat; toast('HEAT ' + heat, 2); }
    if (pz > G.lastZ) { G.score += (pz - G.lastZ) * 0.5 * G.heat; G.dist += pz - G.lastZ; G.lastZ = pz; }
    G.top = Math.max(G.top, p.speed);
    if (p.grounded === 0 && p.pos.y > 1) G.air += dt; else { if (G.air > 0.6 && G.sinceHit > 0.4) { const b = Math.round(G.air * 6) * 50; G.score += b; toast('AIR +' + b, 1.2); } G.air = 0; }
  } else if (G.state === 'menu') {
    auto.update(dt, ai, p, 21); p.boost = 1;
    if (p.health <= 0 || p.speed < 0.5 && G.clock > 3 && (G.stuck = (G.stuck || 0) + dt) > 4) { G.stuck = 0; resetRun(); }
  }

  // police
  let near = 0, sirenD = 999;
  const want = playing ? (G.time > 3 ? Math.min(cops.length, G.heat) : 0) : 0;
  let alive = 0;
  for (const c of cops) {
    if (!c.active) continue;
    const v = c.veh, rel = v.pos.z - pz, d = v.pos.distanceTo(p.pos);
    if (c.dead) {
      c.respawn -= dt; if (c.fire > 0) { c.fire -= dt; flames(v.pos, dt, clamp(c.fire / 3, 0, 1)); if (c.fire <= 0) charCar(c.car); }
      if (c.respawn <= 0 && (rel < -70 || rel > 420 || !playing)) hide(c);
      continue;
    }
    alive++;
    if (!playing) { v.input.throttle = 0; v.input.brake = 0.6; v.input.hand = v.speed < 3; }
    else {
      c.update(dt, ai, G.heat);
      if (rel < -170 || rel > 200 || v.pos.y < -20) { spawnCop(c); continue; }
      sirenD = Math.min(sirenD, d); if (d < 9) near++;
      if (v.health <= 0) { c.dead = true; c.respawn = 5; c.fire = 9; v.parked = true; v.input.throttle = 0; v.input.hand = true; G.takedowns++; G.score += 500; toast('TAKEDOWN +500'); explode(v.pos); sound.crash(14); }
    }
  }
  if (playing && alive < want) { const c = cops.find(o => !o.active); if (c) spawnCop(c); }

  // traffic
  let count = 0;
  for (const t of traffic) {
    if (!t.active) continue;
    const v = t.veh, rel = v.pos.z - pz;
    if (rel < -75 || rel > 540 || v.pos.y < -20) { hide(t); continue; }
    count++;
    t.kin = !t.wreck && (rel > 150 || rel < -50);
    if (t.kin) { t.glide(dt); continue; }
    if (v.asleep && !t.wreck) v.wake();
    t.update(dt, ai);
    if (t.fire > 0) { t.fire -= dt; flames(v.pos, dt, clamp(t.fire / 3, 0, 1)); if (t.fire <= 0) charCar(t.car); }
    else if (t.wreck && v.health < 45 && Math.random() < dt * 8) smoke.emit(v.pos.x, v.pos.y + 0.5, v.pos.z + Math.sign(v.vel.z || 1), (Math.random() - 0.5), 1.5 + Math.random(), (Math.random() - 0.5), 1.6, 0.5, 1.8, 0.5, 0.5, 0.52, 0.3, -0.4, 0.6);
    t.missT -= dt;
    if (playing && !t.wreck && t.missT <= 0 && G.sinceHit > 0.9 && Math.abs(rel) < v.hl + 2.6 && Math.abs(v.pos.x - p.pos.x) < v.hw + p.hw + 1.3 && Math.abs(p.vel.z - v.vel.z) > 14 && p.speed > 15) { t.missT = 5; t.pending = 0.35; }
    if (t.pending > 0) { t.pending -= dt; if (t.pending <= 0 && G.sinceHit > 0.9 && playing) { G.score += 100; toast('NEAR MISS +100', 1.1); } }
  }
  G.spawnT -= dt;
  if (G.spawnT <= 0) { G.spawnT = 0.35; const target = (playing ? 8 : 6) + (playing ? Math.round(5 * clamp(G.dist / 3500, 0, 1)) : 0); if (count < target) { const t = traffic.find(o => !o.active); if (t) spawnTraffic(t, 400, 480); } }

  // physics substeps
  phys.length = 0; phys.push(player); for (const c of cops) if (c.active) phys.push(c); for (const t of traffic) if (t.active && !t.kin) phys.push(t);
  const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
  for (let s = 0; s < n; s++) {
    for (const e of phys) { e.veh.step(h, gh); e.veh.collideWorld(world); }
    for (let a = 0; a < phys.length; a++) for (let b = a + 1; b < phys.length; b++) collideCars(phys[a].veh, phys[b].veh);
  }
  phys.forEach((e, k) => {
    knockCheck(e, k === 0);
    const worst = handleEvents(e, k === 0);
    wheelFx(e, all.indexOf(e), dt, e.kind !== 'bus');
    if (e instanceof Traffic && !e.wreck && (worst > 3.2 || e.veh.health <= 0)) {
      e.wreck = true; e.veh.parked = true; const i = e.veh.input; i.throttle = 0; i.brake = 1; i.steer = 0; i.hand = true;
      if (e.veh.health <= 0) { e.fire = 10; explode(e.veh.pos); }
    }
  });
  // loose wreckage
  for (let k = debris.length - 1; k >= 0; k--) {
    const d = debris[k], m = d.m; d.life -= dt;
    if (d.life <= 0 || m.position.z < pz - 90) { scene.remove(m); debris.splice(k, 1); continue; }
    if (d.rest) continue;
    d.vel.y -= 16 * dt; m.position.addScaledVector(d.vel, dt);
    const a = d.ang.length(); if (a > 0.01) { qT.setFromAxisAngle(v1.copy(d.ang).multiplyScalar(1 / a), a * dt); m.quaternion.premultiply(qT); }
    const g = gh(m.position.x, m.position.z) + 0.14;
    if (m.position.y < g && d.vel.y < 0) { m.position.y = g; d.vel.y *= -0.35; d.vel.x *= 0.72; d.vel.z *= 0.72; d.ang.multiplyScalar(0.6); if (d.vel.lengthSq() < 1.2) d.rest = true; }
    const dd = m.position.x - cx(m.position.z); if (Math.abs(dd) > WALL - 0.3) { m.position.x = cx(m.position.z) + Math.sign(dd) * (WALL - 0.3); d.vel.x *= -0.4; }
  }

  if (playing) {
    if (p.health < 40 && Math.random() < dt * (46 - p.health)) { p.forward(v1); smoke.emit(p.pos.x + v1.x * 1.6, p.pos.y + 0.4, p.pos.z + v1.z * 1.6, (Math.random() - 0.5), 1.5 + Math.random(), (Math.random() - 0.5), 1.2, 0.5, 2, p.health < 20 ? 0.08 : 0.5, p.health < 20 ? 0.08 : 0.5, p.health < 20 ? 0.09 : 0.52, 0.4, -0.4, 0.6); }
    G.bust = clamp(G.bust + (p.speed < 4 && near > 0 ? dt / 3.5 : -dt / 1.2), 0, 1);
    if (G.bust >= 1) gameOver('BUSTED');
    else if (p.health <= 0) { explode(p.pos); sound.crash(18); G.fire = 14; p.parked = true; gameOver('WRECKED'); }
  }
  if (G.fire > 0) { G.fire -= dt; flames(p.pos, dt, clamp(G.fire / 3, 0, 1)); if (G.fire <= 0) charCar(player.car); }
  // sound
  const gs = [0, 13, 23, 34, 46, 62], sp = Math.abs(p.fwdSpeed); let g = 1; while (g < 5 && sp > gs[g]) g++;
  G.gear = p.fwdSpeed < -1 ? 'R' : g; G.rpm = clamp(0.22 + 0.78 * (sp - gs[g - 1]) / (gs[g] - gs[g - 1]), 0, 1.1);
  sound.update(G.rpm, p.input.throttle, Math.max(...p.wheels.map(w => w.skid)) * clamp(p.speed / 12, 0, 1), sirenD, playing, G.rain);
}

// ---- time of day
const C = (r, g, b) => new THREE.Color(r, g, b);
const K = { zen: [C(0.004, 0.007, 0.02), C(0.07, 0.1, 0.27), C(0.13, 0.32, 0.8)], hor: [C(0.05, 0.04, 0.075), C(0.95, 0.42, 0.17), C(0.62, 0.76, 0.95)], sky: [C(0.023, 0.042, 0.133), C(0.3, 0.28, 0.45), C(0.5, 0.65, 1.0)], gnd: [C(0.07, 0.036, 0.018), C(0.2, 0.13, 0.1), C(0.25, 0.22, 0.18)], cloud: [C(0.022, 0.022, 0.035), C(0.55, 0.3, 0.24), C(0.9, 0.92, 0.95)] };
const tri = (out, k, a, b) => out.copy(k[0]).lerp(k[1], a).lerp(k[2], b);
const grey = new THREE.Color(), tmpC = new THREE.Color(), moonDir = skyU.uMoon.value;
function daylight(time) {
  const th = (G.tod - 0.25) * 6.2832, el = Math.sin(th), a = sstep(-0.25, 0.02, el), b = sstep(0.02, 0.35, el), cloudy = Math.max(0.25, G.rain, G.wet * 0.8);
  G.night = sstep(0.14, -0.08, el);
  tri(env.zen, K.zen, a, b); tri(env.hor, K.hor, a, b);
  const lum = env.zen.r * 0.3 + env.zen.g * 0.5 + env.zen.b * 0.2 + 0.25 * b; grey.setRGB(lum, lum * 1.02, lum * 1.08);
  env.zen.lerp(grey, cloudy * 0.7); const hl = env.hor.r * 0.3 + env.hor.g * 0.5 + env.hor.b * 0.2; env.hor.lerp(grey.setRGB(hl, hl, hl * 1.05), (cloudy - 0.25) * 0.8);
  env.sunDir.set(Math.cos(th) * 0.8, el, 0.45).normalize();
  const warm = sstep(0.03, 0.4, el), vis = sstep(-0.06, 0.06, el) * (1 - (cloudy - 0.25) * 0.9);
  env.sunCol.setRGB(1, lerp(0.5, 0.95, warm), lerp(0.22, 0.85, warm)).multiplyScalar(vis);
  tri(skyU.uCloudCol.value, K.cloud, a, b).multiplyScalar(1 - (cloudy - 0.25) * 0.45);
  skyU.uNight.value = sstep(0.0, -0.2, el); skyU.uTime.value = time; skyU.uCloud.value = cloudy;
  tri(hemi.color, K.sky, a, b); tri(hemi.groundColor, K.gnd, a, b); hemi.intensity = lerp(1.15, 1.7, b);
  const p = player.veh.pos;
  if (el > -0.03) { sun.color.copy(env.sunCol); sun.intensity = 3.5 * sstep(-0.03, 0.22, el) * (1 - (cloudy - 0.25) * 0.75); v1.copy(env.sunDir); if (v1.y < 0.12) { v1.y = 0.12; v1.normalize(); } }
  else { sun.color.setRGB(0.27, 0.39, 1.0); sun.intensity = 0.75 * sstep(-0.03, -0.2, el); v1.copy(moonDir); }
  sun.position.copy(p).addScaledVector(v1, 190); sun.target.position.copy(p);
  env.fog = lerp(0.0030, 0.0040, G.night) + G.rain * 0.0022;
  scene.fog.density = env.fog; scene.fog.color.copy(env.hor).lerp(env.zen, 0.25).multiplyScalar(0.92);
  scene.environmentIntensity = lerp(0.5, 0.2, G.night) * (1 - (cloudy - 0.25) * 0.3);
  post.mat.uniforms.uExposure.value = lerp(0.92, 1.15, G.night);
  world.setEnv(G.night, env);
  busGlass.emissiveIntensity = G.night * 1.6;
  U.uWet.value = G.wet;
  rain.setCount(Math.floor(Q.rain * G.rain));
}

// ---- per-frame visuals
const lampList = [];
function visuals(dt, time) {
  const p = player.veh, pz = p.pos.z, playing = G.state === 'playing';
  daylight(time);
  syncCar(player.car, p, time, G.night, false);
  headSpot.intensity = p.health > 0 && player.car.lamps[0].on | player.car.lamps[2].on ? 1800 * G.night : 0;
  let l0 = null, l1 = null;
  for (const c of cops) if (c.active) {
    syncCar(c.car, c.veh, time, G.night, playing && !c.dead);
    if (!c.dead && c.car.flashNow) { c.dist = c.veh.pos.distanceToSquared(p.pos); if (!l0 || c.dist < l0.dist) { l1 = l0; l0 = c; } else if (!l1 || c.dist < l1.dist) l1 = c; }
  }
  [l0, l1].forEach((c, k) => { const L = barLights[k]; if (!c) { L.intensity = 0; L.position.set(0, -500, 0); return; } L.intensity = 40 + 50 * G.night; L.position.copy(c.veh.pos); L.position.y += 1.7; });
  for (const t of traffic) if (t.active) syncCar(t.car, t.veh, time, G.night, false);
  world.update(dt, pz, time); sparks.update(dt); smoke.update(dt);
  // three real lights follow the nearest street lamps
  lampList.length = 0;
  if (G.night > 0.02) for (let i = -1; i <= 2; i++) { const ch = world.chunkAt(pz + i * CL); if (ch) for (const k of ch.knocks) if (k.lamp && !k.state) lampList.push(k); }
  lampList.sort((a, b) => Math.abs(a.z - pz - 14) - Math.abs(b.z - pz - 14));
  lampLights.forEach((L, k) => { const q = lampList[k]; if (!q) { L.intensity = 0; L.position.set(0, -500, 0); return; } const rel = q.z - pz; L.intensity = 90 * G.night * sstep(-24, -8, rel) * sstep(62, 40, rel); L.position.set(q.x - Math.sign(q.x - cx(q.z)) * 0.8, KERB + 5.1, q.z); });

  // camera
  const sp = Math.hypot(p.vel.x, p.vel.z);
  if (G.state === 'over') {
    const a = 3.9 + time * 0.12, sx = Math.sin(a), cz = Math.cos(a);
    camPos.set(p.pos.x + sx * 8.5, p.pos.y + 1.7 + Math.sin(time * 0.2) * 0.4, p.pos.z + cz * 8.5);
    look.set(p.pos.x - cz * 3.2, p.pos.y + 0.5, p.pos.z + sx * 3.2); camera.fov = 50;
  } else {
    p.forward(v1); v1.y = 0; v1.normalize();
    if (sp > 6 && p.fwdSpeed > 0) v1.addScaledVector(v2.set(p.vel.x / sp, 0, p.vel.z / sp), clamp(sp / 30, 0, 0.7));
    const sl = slope(pz + 12); v1.addScaledVector(v2.set(sl, 0, 1).normalize(), 0.5).normalize();
    camDir.lerp(v1, 1 - Math.exp(-dt * 4.5)).normalize();
    if (playing) {
      // lift the camera when a police car is sitting on the back bumper, so it does not fill the view
      let lift = 0; for (const c of cops) if (c.active) { const r = pz - c.veh.pos.z; if (r > 0 && r < 16 && Math.abs(c.veh.pos.x - p.pos.x) < 3.5) lift = Math.max(lift, 1 - r / 16); }
      G.lift += (lift - G.lift) * Math.min(1, dt * 3);
      v2.copy(p.pos).addScaledVector(camDir, -(7.2 + sp * 0.03 - G.lift * 1.2)); v2.y = Math.max(gh(v2.x, v2.z) + 1.2, p.pos.y + 2.3 + G.lift * 2.4);
      look.copy(p.pos).addScaledVector(camDir, 5); look.y += 1.0;
      camera.fov += (60 + clamp(sp / 50, 0, 1) * 18 - camera.fov) * Math.min(1, dt * 4);
    } else {
      // attract view: low and to one side, with the car right of centre so the menu stays clear
      v2.copy(p.pos).addScaledVector(camDir, -7.6); v2.x += camDir.z * 1.6; v2.z -= camDir.x * 1.6; v2.y = p.pos.y + 1.25;
      look.copy(p.pos).addScaledVector(camDir, 7); look.x += camDir.z * 3.6; look.z -= camDir.x * 3.6; look.y += 0.9; camera.fov = 52;
    }
    camPos.lerp(v2, 1 - Math.exp(-dt * 12));
  }
  const cd = camPos.x - cx(camPos.z); if (Math.abs(cd) > WALL - 1.3) camPos.x = cx(camPos.z) + Math.sign(cd) * (WALL - 1.3);
  G.shake = Math.max(0, G.shake - dt * 2.2); G.flash = Math.max(0, G.flash - dt * 1.6);
  const sh = G.shake * G.shake * 0.5 + (playing ? clamp((p.speed - 28) / 30, 0, 1) * 0.02 : 0);
  camera.position.set(camPos.x + (Math.random() - 0.5) * sh, camPos.y + (Math.random() - 0.5) * sh, camPos.z + (Math.random() - 0.5) * sh);
  camera.lookAt(look); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  sky.position.copy(camera.position);
  v1.copy(p.pos).project(camera); focus.set(v1.x * 0.5 + 0.5, v1.y * 0.5 + 0.5);
  rain.update(time, camera.position, p.vel);
  const ps = post.h / (2 * Math.tan(camera.fov * Math.PI / 360)); sparks.mat.uniforms.uScale.value = ps; smoke.mat.uniforms.uScale.value = ps;
}

// ---- HUD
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
  const hrs = G.tod * 24; $('clock').textContent = String(Math.floor(hrs)).padStart(2, '0') + ':' + String(Math.floor(hrs % 1 * 60)).padStart(2, '0');
  $('dist').textContent = (G.dist / 1609).toFixed(1) + ' mi';
  $('sky').textContent = G.rain > 0.3 ? 'RAIN' : G.night > 0.6 ? 'NIGHT' : G.night > 0.05 ? (G.tod > 0.5 ? 'DUSK' : 'DAWN') : 'DAY';
}

// ---- quality and sizing
function applyQuality(name) {
  qName = name; Q = QUALITY[name];
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, pr = Q.pr < 1 ? Q.pr * Math.min(devicePixelRatio || 1, 1) : Math.min(devicePixelRatio || 1, Q.pr);
  renderer.setPixelRatio(Math.max(0.5, pr)); renderer.setSize(w, h, false);
  const s = renderer.getDrawingBufferSize(new THREE.Vector2());
  post.build(s.x, s.y, Q);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  sun.castShadow = Q.shadow > 0;
  if (Q.shadow && sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  world.pools.lampCone.mesh.visible = Q.cones;
  for (const e of all) if (e.car.beams) e.car.beams.forEach(b => { b.material.visible = Q.cones; });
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
window.__game = { step: update, visuals, scene, post, G, player, cops, traffic, world, keys, start, applyQuality, camera, debris, get fps() { return fpsAvg; } };
