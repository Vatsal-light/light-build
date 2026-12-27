// Car visuals: lofted bodies with glass, arches and trim, sprung wheels, lights,
// and crash damage (dented panels, scraped paint, cracked glass, parts that come off).
import * as THREE from 'three';
import { coneMaterial, coneGeo } from './fx.js';
import { damageTex } from './textures.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const L0 = 0.45;

// Body stations from nose to tail: [z, half width, floor, beltline, roof, roof half width], heights above the road.
const BODIES = {
  sport:  { hy: 0.6, ty: 0.8, st: [[2.25, .6, .28, .5, .5, .5], [2.1, .84, .17, .6, .6, .6], [1.5, .92, .15, .7, .7, .7], [.75, .925, .15, .8, .82, .7], [.15, .925, .15, .86, 1.22, .66], [-.6, .925, .15, .88, 1.27, .68], [-1.35, .925, .15, .9, 1.06, .66], [-1.9, .92, .15, .92, .94, .7], [-2.2, .86, .24, .88, .88, .7], [-2.25, .7, .32, .8, .8, .5]] },
  saloon: { hy: 0.68, ty: 0.84, st: [[2.25, .6, .34, .52, .52, .5], [2.12, .84, .24, .66, .66, .6], [1.55, .92, .2, .78, .78, .7], [.85, .925, .2, .86, .86, .7], [.3, .925, .2, .9, 1.36, .68], [-.55, .925, .2, .9, 1.42, .7], [-1.15, .925, .2, .92, 1.36, .68], [-1.6, .92, .2, .95, .97, .7], [-2.1, .88, .24, .92, .92, .7], [-2.25, .66, .36, .8, .8, .5]] },
  hatch:  { hy: 0.7, ty: 0.9, st: [[2.0, .6, .34, .55, .55, .5], [1.88, .84, .24, .68, .68, .6], [1.4, .92, .2, .8, .8, .7], [.9, .925, .2, .88, .88, .7], [.4, .925, .2, .92, 1.38, .68], [-.6, .925, .2, .92, 1.42, .7], [-1.5, .925, .2, .94, 1.36, .7], [-1.9, .9, .24, .94, .98, .7], [-2.0, .7, .36, .8, .8, .5]] },
  suv:    { hy: 0.9, ty: 1.02, st: [[2.25, .66, .42, .7, .7, .5], [2.1, .9, .32, .9, .9, .6], [1.5, .965, .3, 1.0, 1.0, .7], [.9, .97, .3, 1.04, 1.04, .7], [.45, .97, .3, 1.08, 1.64, .74], [-.6, .97, .3, 1.08, 1.7, .76], [-1.75, .97, .3, 1.08, 1.66, .76], [-2.15, .94, .34, 1.08, 1.2, .74], [-2.25, .74, .44, .9, .9, .5]] },
  cab:    { hy: 0.8, ty: 0.92, st: [[2.25, .62, .36, .66, .66, .5], [2.1, .84, .26, .84, .84, .6], [1.5, .9, .22, .94, .94, .6], [1.0, .925, .22, .98, .98, .7], [.7, .925, .22, 1.0, 1.72, .74], [-.5, .925, .22, 1.0, 1.8, .76], [-1.5, .925, .22, 1.0, 1.76, .76], [-1.95, .92, .24, 1.0, 1.1, .74], [-2.2, .88, .28, .96, .96, .7], [-2.25, .66, .38, .8, .8, .5]] },
  van:    { hy: 0.86, ty: 1.0, sideGlass: [1.0, 1.9], noRear: true, st: [[2.6, .7, .4, .7, .7, .5], [2.48, .92, .3, .9, .9, .6], [2.1, .99, .28, 1.05, 1.05, .7], [1.9, 1.0, .28, 1.1, 1.15, .8], [1.3, 1.0, .28, 1.12, 2.18, .9], [0, 1.0, .28, 1.12, 2.25, .92], [-2.45, 1.0, .28, 1.12, 2.25, .92], [-2.6, .94, .34, 1.12, 2.2, .88]] },
  bus:    { hy: 0.85, ty: 1.0, flat: true, st: [[5.3, 1.1, .4, 4.2, 4.2, 1], [5.2, 1.26, .34, 4.33, 4.33, 1], [0, 1.27, .34, 4.35, 4.35, 1], [-5.2, 1.26, .34, 4.33, 4.33, 1], [-5.3, 1.1, .4, 4.2, 4.2, 1]] },
};
const NP = 14, RING = NP * 2 - 2;

function sample(st, z) {
  let i = 0; while (i < st.length - 2 && z < st[i + 1][0]) i++;
  const a = st[i], b = st[i + 1], p = st[Math.max(0, i - 1)], n = st[Math.min(st.length - 1, i + 2)];
  const t = clamp((a[0] - z) / (a[0] - b[0]), 0, 1), out = [z];
  for (let k = 1; k < 6; k++) {
    const v = 0.5 * ((2 * a[k]) + (-p[k] + b[k]) * t + (2 * p[k] - 5 * a[k] + 4 * b[k] - n[k]) * t * t + (-p[k] + 3 * a[k] - 3 * b[k] + n[k]) * t * t * t);
    out.push(clamp(v, Math.min(a[k], b[k]), Math.max(a[k], b[k])));
  }
  return out;
}

function bodyGeo(spec, police) {
  const B = BODIES[spec.body], st = B.st, hl = st[0][0], com = spec.com;
  const maxRoof = Math.max(...st.map(s => s[4]));
  const pos = [], col = [], gl = [], idx = [];
  const rings = Math.max(24, Math.round(hl * 2 / 0.1));
  const zs = []; for (let r = 0; r <= rings; r++) zs.push(hl - (r / rings) * hl * 2);
  for (const s of st) { let bi = 0; for (let r = 1; r < zs.length - 1; r++) if (Math.abs(zs[r] - s[0]) < Math.abs(zs[bi] - s[0])) bi = r; if (bi > 0) zs[bi] = s[0]; }   // keep the hard stations exact
  zs.forEach((z, r) => {
    const [, w, yb, belt, roof, rw] = sample(st, z);
    const c = B.flat ? 0 : clamp((roof - belt) / 0.25, 0, 1), cs = c * c * (3 - 2 * c), H = belt - yb;
    const pts = [[0, yb], [w * .82, yb], [w * .97, yb + .07], [w, yb + H * .25], [w, yb + H * .32], [w, yb + H * .68], [w, yb + H * .75], [w * .985, belt - H * .07], [w * .93, belt]];
    const deck = [[w * .82, belt + .02], [w * .6, belt + .035], [w * .4, belt + .045], [w * .2, belt + .05], [0, belt + .05]];
    const cab = [[w * .93 - .03, belt + .03], [rw + .03, roof - .09], [rw - .04, roof - .02], [rw * .5, roof], [0, roof + .01]];
    for (let k = 0; k < 5; k++) pts.push([lerp(deck[k][0], cab[k][0], cs), lerp(deck[k][1], cab[k][1], cs)]);
    const sideOK = !B.sideGlass || (z > B.sideGlass[0] && z < B.sideGlass[1]);
    const screen = cs > 0.25 && roof < maxRoof - 0.035 && !(B.noRear && z < 0);
    for (let k = 0; k < RING; k++) {
      const j = k < NP ? k : RING - k, sg = k < NP ? 1 : -1, p = pts[j];
      pos.push(sg * p[0], p[1] - com, z);
      let g = 0, cr = 1, cg = 1, cb = 1;
      if (cs > 0.5 && (j === 9 || j === 10) && sideOK) g = 1;
      if (screen && j >= 9) g = 1;
      if (j <= 2) { cr = cg = cb = 0.04; }                                    // sills and underside
      else if (police && (j === 4 || j === 5) && Math.abs(z) < hl - 0.5) { if ((Math.floor((z + 10) / 0.62) + 0) % 2) { cr = 0.02; cg = 0.1; cb = 0.55; } else { cr = 0.85; cg = 0.8; cb = 0.02; } }
      else if (police && j >= 11 && cs < 0.3 && z > 0.6 && z < hl - 0.4 && Math.abs(p[0]) < 0.5) { cr = 0.85; cg = 0.8; cb = 0.02; }
      col.push(cr, cg, cb); gl.push(g);
    }
    if (r > 0) for (let k = 0; k < RING; k++) { const a = (r - 1) * RING + k, b = (r - 1) * RING + (k + 1) % RING, c2 = r * RING + k, d = r * RING + (k + 1) % RING; idx.push(a, b, c2, b, d, c2); }
  });
  // nose and tail caps
  for (const [r, flip] of [[0, false], [rings, true]]) {
    const base = r * RING, [, , yb, belt] = sample(st, zs[r]), ci = pos.length / 3;
    pos.push(0, (yb + belt) / 2 - com, zs[r]); col.push(0.05, 0.05, 0.05); gl.push(0);
    for (let k = 0; k < RING; k++) { const a = base + k, b = base + (k + 1) % RING; if (flip) idx.push(ci, a, b); else idx.push(ci, b, a); }
  }
  // wheel arch liners: dark half discs that sit just proud of the body side
  for (const sg of [1, -1]) for (const wz of [spec.wz, -spec.wz]) {
    const w = sample(st, wz)[1] + 0.008, R = spec.R + 0.06, ci = pos.length / 3, cy = spec.R - com;
    pos.push(sg * w, cy, wz); col.push(0.012, 0.012, 0.012); gl.push(0);
    for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI; pos.push(sg * w, cy + Math.sin(a) * R, wz + Math.cos(a) * R); col.push(0.012, 0.012, 0.012); gl.push(0); }
    for (let k = 0; k < 10; k++) { if (sg > 0) idx.push(ci, ci + 1 + k, ci + 2 + k); else idx.push(ci, ci + 2 + k, ci + 1 + k); }
  }
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }   // outward-facing winding
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aGl', new THREE.Float32BufferAttribute(gl, 1));
  g.setAttribute('aDmg', new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

let DMG = null;
function paintMat(color) {
  if (!DMG) DMG = damageTex();
  const m = new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.5, metalness: 0.1, clearcoat: 0.5, clearcoatRoughness: 0.14, envMapIntensity: 0.7 });
  m.onBeforeCompile = sh => {
    sh.uniforms.tDmg = { value: DMG };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGl; attribute float aDmg; varying float vGl; varying float vDmg; varying vec3 vOP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGl = aGl; vDmg = aDmg; vOP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tDmg; varying float vGl; varying float vDmg; varying vec3 vOP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float gls = smoothstep(0.4, 0.6, vGl);
        vec3 dtx = texture2D(tDmg, vOP.zy * 0.45 + vOP.x * 0.2).rgb;
        float dm = smoothstep(0.18, 0.7, vDmg + (dtx.g - 0.3) * 0.7 * step(0.02, vDmg));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.035, 0.045), gls);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(dtx * 0.55, vec3(0.55, 0.6, 0.62) * (0.4 + dtx.r), gls), dm);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.06, gls), 0.8, dm);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= 1.0 - dm;\n#endif')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = min(gl_FragColor.rgb, vec3(24.0));');
  };
  return m;
}

const tyreMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.92 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xb9bdc4, roughness: 0.3, metalness: 0.9 });
const darkMat = new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.6, metalness: 0.2 });
const plateF = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: 0.6 }), plateR = new THREE.MeshStandardMaterial({ color: 0xd9b310, roughness: 0.6 });
export const busGlass = new THREE.MeshStandardMaterial({ color: 0x0a1016, roughness: 0.1, metalness: 0.4, emissive: 0xffe2b0, emissiveIntensity: 0 });
const amber = new THREE.MeshBasicMaterial({ color: 0x302000 });
const beamMat = coneMaterial(new THREE.Color(0.85, 0.9, 1.0), 0, 1.6);
const wheelGeos = {};
function wheelGeo(R) {
  if (wheelGeos[R]) return wheelGeos[R];
  const w = R * 0.37, tyre = new THREE.LatheGeometry([[R * .62, -w], [R * .93, -w * 1.03], [R, -w * .62], [R, w * .62], [R * .93, w * 1.03], [R * .62, w]].map(p => new THREE.Vector2(p[0], p[1])), 22).rotateZ(Math.PI / 2);
  const rim = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R * .63, R * .63, w * 1.5, 18).rotateZ(Math.PI / 2), darkMat); rim.add(disc);
  for (const sg of [1, -1]) {
    for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(w * 0.25, R * 0.58, R * 0.13), rimMat); s.position.set(sg * w * 0.82, Math.cos(k * 1.2566) * R * 0.3, Math.sin(k * 1.2566) * R * 0.3); s.rotation.x = k * 1.2566; rim.add(s); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * .16, R * .16, w * 0.3, 10).rotateZ(Math.PI / 2), rimMat); hub.position.x = sg * w * 0.82; rim.add(hub);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(R * .6, R * .035, 6, 22).rotateY(Math.PI / 2), rimMat); lip.position.x = sg * w * 0.9; rim.add(lip);
  }
  return (wheelGeos[R] = { tyre, rim });
}

export const PAINTS = [0xb8bcc2, 0x0c0d10, 0xe6e6e2, 0x14233f, 0x5a0d12, 0x123524, 0x4a4d52, 0x7a7f86, 0x23323a];

export function buildCar(spec, glow, o = {}) {
  const B = BODIES[spec.body], hl = B.st[0][0], com = spec.com, group = new THREE.Group();
  const geo = bodyGeo(spec, o.police), mat = paintMat(o.color ?? 0xffffff);
  const body = new THREE.Mesh(geo, mat); body.castShadow = true; body.receiveShadow = true; group.add(body);
  const car = { spec, group, body, geo, mat, orig: geo.attributes.position.array.slice(), wheels: [], parts: [], lamps: [], police: !!o.police, hl, flash: 0, dirty: false };
  const { tyre, rim } = wheelGeo(spec.R);
  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group(), spin = new THREE.Group(), t = new THREE.Mesh(tyre, tyreMat); t.castShadow = true;
    spin.add(t); spin.add(rim.clone()); pivot.add(spin); group.add(pivot); car.wheels.push({ pivot, spin });
  }
  const part = (mesh, name, x, y, z) => { mesh.position.set(x, y - com, z); mesh.castShadow = true; group.add(mesh); const p = { mesh, name, home: mesh.position.clone(), on: true }; car.parts.push(p); return p; };
  const wAt = z => sample(B.st, z)[1], beltAt = z => sample(B.st, z)[3];
  // headlights and tail lights
  car.headMat = new THREE.MeshBasicMaterial({ color: 0x555555 }); car.tailMat = new THREE.MeshBasicMaterial({ color: 0x300000 });
  const hz = hl - 0.17, hx = wAt(hz) * 0.74, lampG = new THREE.SphereGeometry(1, 10, 8);
  for (const sg of [1, -1]) {
    const h = new THREE.Mesh(lampG, car.headMat.clone()); h.scale.set(0.19, 0.065, 0.11); h.position.set(sg * hx, B.hy - com, hz + 0.03); group.add(h); car.lamps.push({ mesh: h, on: true, head: true });
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.1), car.tailMat.clone()); t.position.set(sg * wAt(-hl + 0.12) * 0.72, B.ty - com, -hl + 0.09); group.add(t); car.lamps.push({ mesh: t, on: true, head: false });
  }
  if (spec.body !== 'bus') {
    for (const sg of [1, -1]) { const cowl = B.st.find(s => s[4] - s[3] > 0.2) || B.st[3]; part(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.07), mat), 'mirror', sg * (wAt(cowl[0] + 0.25) + 0.07), beltAt(cowl[0]) + 0.1, cowl[0] + 0.25); }
    part(new THREE.Mesh(new THREE.BoxGeometry(wAt(hl - 0.1) * 1.7, 0.13, 0.14), darkMat), 'bumperF', 0, B.st[1][2] + 0.1, hl - 0.07);
    part(new THREE.Mesh(new THREE.BoxGeometry(wAt(-hl + 0.1) * 1.7, 0.13, 0.14), darkMat), 'bumperR', 0, B.st[B.st.length - 2][2] + 0.12, -hl + 0.07);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.06), darkMat); grille.position.set(0, B.hy - com - 0.02, hl - 0.07); group.add(grille);
  } else {
    // double decker: window bands on both decks, lit from inside at night
    for (const sg of [1, -1]) for (const [y0, y1] of [[1.25, 2.05], [2.8, 3.6]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, y1 - y0, 9.6), busGlass); m.position.set(sg * 1.275, (y0 + y1) / 2 - com, -0.1); group.add(m); }
    for (const [y0, y1, z] of [[1.2, 2.15, 5.3], [2.8, 3.65, 5.3], [2.8, 3.6, -5.3]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(2.1, y1 - y0, 0.03), busGlass); m.position.set(0, (y0 + y1) / 2 - com, z); group.add(m); }
    const blind = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 0.04), amber); blind.position.set(0, 2.47 - com, 5.31); group.add(blind);
  }
  const pf = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.02), plateF); pf.position.set(0, B.st[1][2] + 0.24 - com, hl - (spec.body === 'bus' ? -0.01 : 0.0)); group.add(pf);
  const pr = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.02), plateR); pr.position.set(0, B.ty - 0.2 - com, -hl - 0.005); group.add(pr);
  if (spec.body === 'cab') { const s = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.12), amber); s.position.set(0, 1.83 - com, 0.5); group.add(s); }
  // light thrown on the road, and visible beams for the fast cars
  car.pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  car.pool.scale.set(7, 1, 12); car.pool.position.set(0, -com + 0.04, hl + 5.5); car.pool.layers.set(1); car.pool.renderOrder = 2; group.add(car.pool);
  car.tailPool = new THREE.Mesh(car.pool.geometry, new THREE.MeshBasicMaterial({ map: glow, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  car.tailPool.scale.set(4.5, 1, 4); car.tailPool.position.set(0, -com + 0.04, -hl - 1.2); car.tailPool.layers.set(1); car.tailPool.renderOrder = 2; group.add(car.tailPool);
  if (o.beams) {
    car.beamMat = beamMat.clone(); car.beams = [];
    for (const sg of [1, -1]) { const b = new THREE.Mesh(coneGeo(), car.beamMat); b.scale.set(2.6, 15, 1.5); b.rotation.x = -Math.PI / 2 + 0.035; b.position.set(sg * hx, B.hy - com, hz + 0.1); b.layers.set(1); b.renderOrder = 4; b.frustumCulled = false; group.add(b); car.beams.push(b); }
  }
  if (o.police) {
    const bar = new THREE.Group(), base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.3), darkMat); bar.add(base);
    car.barMats = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: 0x000820 }));
    for (const sg of [1, -1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.11, 0.26), car.barMats[sg > 0 ? 0 : 1]); l.position.set(sg * 0.28, 0.08, 0); bar.add(l); }
    const roof = Math.max(...B.st.map(s => s[4])), rz = B.st.find(s => s[4] === roof)[0];
    part(bar, 'bar', 0, roof + 0.05, rz); bar.traverse(m => { m.castShadow = false; });
  }
  group.traverse(m => { if (m.isMesh && m.layers.mask === 1) m.frustumCulled = false; });
  return car;
}

const q = new THREE.Quaternion(), v = new THREE.Vector3(), d = new THREE.Vector3();
// Dent the body around a world-space hit. Returns the parts that broke off.
export function deformCar(car, veh, wx, wy, wz, nx, nz, dv) {
  const amt = clamp((dv - 2) * 0.045, 0, 0.45), lost = [];
  if (amt <= 0) return lost;
  q.copy(veh.quat).invert();
  v.set(wx, wy, wz).sub(veh.pos).applyQuaternion(q); d.set(nx, 0, nz).applyQuaternion(q).normalize();
  v.y = clamp(v.y, -0.2, 0.5);
  const P = car.geo.attributes.position, D = car.geo.attributes.aDmg, pa = P.array, da = D.array, og = car.orig, r = 0.7 + amt * 2.2, n = da.length;
  for (let i = 0; i < n; i++) {
    const x = pa[i * 3] - v.x, y = (pa[i * 3 + 1] - v.y) * 0.7, z = pa[i * 3 + 2] - v.z, dist = Math.sqrt(x * x + y * y + z * z);
    if (dist > r) continue;
    const f = (1 - dist / r) ** 1.5, h = 0.6 + 0.8 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1), k = amt * f * h, j = amt * f * 0.3;
    let px = pa[i * 3] + d.x * k + Math.sin(i * 7.7) * j, py = pa[i * 3 + 1] + (Math.sin(i * 3.1) * 0.3 - 0.1) * k, pz = pa[i * 3 + 2] + d.z * k + Math.sin(i * 5.3) * j;
    const ox = px - og[i * 3], oy = py - og[i * 3 + 1], oz = pz - og[i * 3 + 2], ol = Math.sqrt(ox * ox + oy * oy + oz * oz), lim = 0.6;
    if (ol > lim) { px = og[i * 3] + ox * lim / ol; py = og[i * 3 + 1] + oy * lim / ol; pz = og[i * 3 + 2] + oz * lim / ol; }
    pa[i * 3] = px; pa[i * 3 + 1] = py; pa[i * 3 + 2] = pz;
    da[i] = Math.min(1, da[i] + f * amt * 7);
  }
  P.needsUpdate = true; D.needsUpdate = true; car.dirty = true;
  for (const p of car.parts) if (p.on && dv > 5.5 && p.home.distanceTo(v) < (p.name === 'bar' ? 0.9 : 1.15) + amt * 2) { p.on = false; p.mesh.visible = false; lost.push(p); }
  for (const l of car.lamps) if (l.on && dv > 5 && l.mesh.position.distanceTo(v) < 0.6 + amt) l.on = false;
  return lost;
}
// Soot the whole car (after it has burned).
export function charCar(car) { const D = car.geo.attributes.aDmg; for (let i = 0; i < D.array.length; i++) D.array[i] = Math.max(D.array[i], 0.75); D.needsUpdate = true; for (const l of car.lamps) l.on = false; }
export function repairCar(car) {
  car.geo.attributes.position.array.set(car.orig); car.geo.attributes.position.needsUpdate = true;
  car.geo.attributes.aDmg.array.fill(0); car.geo.attributes.aDmg.needsUpdate = true; car.geo.computeVertexNormals();
  for (const p of car.parts) { p.on = true; p.mesh.visible = true; }
  for (const l of car.lamps) l.on = true;
  for (const w of car.wheels) w.pivot.visible = true;
  car.dirty = false;
}

export function syncCar(car, veh, time, night, siren) {
  if (car.dirty) { car.geo.computeVertexNormals(); car.dirty = false; }
  car.group.position.copy(veh.pos); car.group.quaternion.copy(veh.quat);
  const att = veh.att;
  for (let i = 0; i < 4; i++) {
    const w = veh.wheels[i], m = car.wheels[i];
    m.pivot.visible = !w.off;
    m.pivot.position.set(w.lx, att - L0 + w.comp, w.lz);
    m.pivot.rotation.y = w.front ? veh.steer : 0; m.spin.rotation.x = w.spin;
  }
  const alive = veh.health > 0, on = alive && !veh.parked ? clamp(night * 1.6, 0, 1) : 0;
  let heads = 0, tails = 0;
  for (const l of car.lamps) {
    if (l.head) { const k = l.on ? on : 0; heads += k; l.mesh.material.color.setRGB(0.2 + k * 4.8, 0.23 + k * 5, 0.28 + k * 5.6); }
    else { const k = l.on && alive ? Math.max(on * 0.35, veh.braking && !veh.parked ? 1 : 0) : 0; tails += k; l.mesh.material.color.setRGB(0.22 + k * 6, 0.01 + k * 0.25, 0.01 + k * 0.15); }
  }
  car.pool.material.color.setRGB(heads * 0.12 * night, heads * 0.12 * night, heads * 0.14 * night);
  car.tailPool.material.color.setRGB(tails * 0.2 * (0.3 + night * 0.7), 0, 0);
  if (car.beams) { car.beamMat.uniforms.uInt.value = night * 0.05 * (alive ? 1 : 0); car.beams[0].visible = car.lamps[0].on; car.beams[1].visible = car.lamps[2].on; }
  if (car.police) {
    const bar = car.parts.find(p => p.name === 'bar'), act = siren && alive && bar.on, ph = (time * 3.2 + car.flash) % 1;
    const a = act && (ph < 0.12 || (ph > 0.2 && ph < 0.32)) ? 1 : 0, b = act && ((ph > 0.5 && ph < 0.62) || (ph > 0.7 && ph < 0.82)) ? 1 : 0;
    car.barMats[0].color.setRGB(a * 0.6, 0.03 + a * 2.2, 0.12 + a * 12); car.barMats[1].color.setRGB(b * 0.6, 0.03 + b * 2.2, 0.12 + b * 12);
    car.flashNow = Math.max(a, b);
  }
}
