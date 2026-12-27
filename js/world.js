// London: one endless, gently curving road built from recycled 40 m chunks.
// Houses, shops, street furniture, roadworks, a Thames bridge and skyline landmarks.
import * as THREE from 'three';
import * as TX from './textures.js';
import { coneMaterial, capHDR } from './fx.js';

export const RH = 7.5, WALL = 12, KERB = 0.13, CL = 40, AHEAD = 13, BEHIND = 3, NCH = AHEAD + BEHIND + 1;
export const LANES = [5.4, 1.85, -1.85, -5.4];   // offsets from the centre line; +X is the left of travel (UK: we drive on it)
const A1 = 30, L1 = 260, A2 = 12, L2 = 113, P2 = 1.3, A3 = 5, L3 = 47, P3 = 2.0, C0 = A2 * Math.sin(P2) + A3 * Math.sin(P3);
export const cx = z => A1 * Math.sin(z / L1) + A2 * Math.sin(z / L2 + P2) + A3 * Math.sin(z / L3 + P3) - C0;
export const slope = z => A1 / L1 * Math.cos(z / L1) + A2 / L2 * Math.cos(z / L2 + P2) + A3 / L3 * Math.cos(z / L3 + P3);
export const isBridge = idx => { const m = ((idx % 30) + 30) % 30; return m >= 18 && m <= 23; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---- small geometry builder
class MB {
  constructor() { this.p = []; this.u = []; this.c = []; this.i = []; this.k = 0; }
  quad(a, b, c, d, uv, col) {
    this.p.push(...a, ...b, ...c, ...d); this.u.push(...(uv || [0, 0, 1, 0, 1, 1, 0, 1]));
    if (col) for (let q = 0; q < 4; q++) this.c.push(...col);
    const k = this.k; this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); this.k += 4;
  }
  // box without a bottom; r is a uv rectangle [u0,v0,u1,v1] used on every face
  box(x0, x1, y0, y1, z0, z1, r, col, bottom) {
    const uv = r ? [r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]] : null;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], uv, col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], uv, col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], uv, col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], uv, col);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], uv, col);
    if (bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], uv, col);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeVertexNormals();
    return g;
  }
}
const UV = { front: [0, 0, 0.75, 1], brick: [0.76, 0.51, 0.99, 0.99], slate: [0.76, 0.135, 0.99, 0.49], white: [0.76, 0.01, 0.865, 0.115], awn: [0.885, 0.01, 0.99, 0.115] };
const LW = 8.3;
function houseGeo({ H, D = 10, pitch, chimney, cornice, portico, awning }) {
  const m = new MB(), w = LW / 2, q = r => [r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]];
  m.quad([-w, 0, 0], [w, 0, 0], [w, H, 0], [-w, H, 0], q(UV.front));
  m.quad([w, 0, 0], [w, 0, -D], [w, H, -D], [w, H, 0], q(UV.brick)); m.quad([-w, 0, -D], [-w, 0, 0], [-w, H, 0], [-w, H, -D], q(UV.brick));
  m.quad([w, 0, -D], [-w, 0, -D], [-w, H, -D], [w, H, -D], q(UV.brick));
  if (pitch) {
    const R = H + 2.3;
    m.quad([-w, H, 0], [w, H, 0], [w, R, -D / 2], [-w, R, -D / 2], q(UV.slate)); m.quad([w, H, -D], [-w, H, -D], [-w, R, -D / 2], [w, R, -D / 2], q(UV.slate));
    m.quad([-w, H, -D], [-w, H, 0], [-w, R, -D / 2], [-w, R, -D / 2], q(UV.brick)); m.quad([w, H, 0], [w, H, -D], [w, R, -D / 2], [w, R, -D / 2], q(UV.brick));
  } else { m.quad([-w, H, 0], [w, H, 0], [w, H, -D], [-w, H, -D], q(UV.slate)); m.box(-w, w, H, H + 0.7, -0.35, 0, UV.brick); }
  if (chimney) { m.box(w - 1.5, w - 0.4, H + 0.8, H + 3.8, -D / 2 - 0.6, -D / 2 + 0.6, UV.brick); m.box(w - 1.3, w - 1.0, H + 3.8, H + 4.3, -D / 2 - 0.15, -D / 2 + 0.15, UV.awn); }
  if (cornice) m.box(-w, w, H - 0.3, H, 0, 0.28, UV.white, null, true);
  if (portico) { m.box(-1.25, -0.95, 0, 2.9, 0.5, 0.8, UV.white); m.box(0.95, 1.25, 0, 2.9, 0.5, 0.8, UV.white); m.box(-1.4, 1.4, 2.9, 3.25, 0, 0.9, UV.white, null, true); m.box(-1.4, 1.4, 0, 0.18, 0, 0.9, UV.white); }
  if (awning) { const a = q(UV.awn); m.quad([-w + 0.25, 2.45, 1.35], [w - 0.25, 2.45, 1.35], [w - 0.25, 3.05, 0.02], [-w + 0.25, 3.05, 0.02], a); m.quad([w - 0.25, 2.45, 1.35], [-w + 0.25, 2.45, 1.35], [-w + 0.25, 3.05, 0.02], [w - 0.25, 3.05, 0.02], a); }
  return m.build();
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), WHITE = new THREE.Color(1, 1, 1);
class Pool {
  constructor(scene, geo, mat, cap, o = {}) {
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.free = []; for (let i = cap - 1; i >= 0; i--) { this.free.push(i); m.setMatrixAt(i, ZERO); if (o.color) m.setColorAt(i, WHITE); }
    m.frustumCulled = false; m.castShadow = !!o.cast; m.receiveShadow = o.recv !== false; if (o.layer) m.layers.set(o.layer); if (o.order) m.renderOrder = o.order;
    this.dirty = true; scene.add(m);
  }
  add(mat, col) { const i = this.free.pop(); if (i === undefined) return -1; this.mesh.setMatrixAt(i, mat); if (col) this.mesh.setColorAt(i, col); this.dirty = true; return i; }
  set(i, mat) { if (i >= 0) { this.mesh.setMatrixAt(i, mat); this.dirty = true; } }
  remove(i) { if (i >= 0) { this.mesh.setMatrixAt(i, ZERO); this.free.push(i); this.dirty = true; } }
  flush() { if (!this.dirty) return; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; this.dirty = false; }
}

export function buildWorld(scene, U, glow) {
  const std = o => new THREE.MeshStandardMaterial(o);
  const nightMats = [];   // materials whose emissive follows the time of day
  const pools = {};
  const P = (name, geo, mat, cap, o) => (pools[name] = new Pool(scene, geo, mat, cap, o));

  // ---- buildings
  const fmat = (style, seed) => { const t = TX.facade(style, seed), m = std({ map: t.map, emissiveMap: t.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.88, metalness: 0 }); nightMats.push(m); return m; };
  const TYPES = [
    ['terrace0', houseGeo({ H: 10.5, pitch: true, chimney: true, cornice: true }), fmat('terrace', 1)],
    ['terrace1', houseGeo({ H: 10.5, pitch: true, chimney: true, cornice: true }), fmat('terrace', 2)],
    ['georgian', houseGeo({ H: 14, cornice: true, portico: true }), fmat('georgian', 3)],
    ['shop0', houseGeo({ H: 10.5, cornice: true, awning: true }), fmat('shop', 0)],
    ['shop1', houseGeo({ H: 10.5, cornice: true, awning: true }), fmat('shop', 1)],
    ['shop2', houseGeo({ H: 10.5, cornice: true }), fmat('shop', 3)],
    ['shop3', houseGeo({ H: 10.5, cornice: true, awning: true }), fmat('shop', 4)],
    ['mansion', houseGeo({ H: 18, D: 12, cornice: true }), fmat('mansion', 5)],
    ['office', houseGeo({ H: 32, D: 14 }), fmat('office', 6)],
  ];
  TYPES.forEach(([n, g, m]) => P(n, g, m, 64, { cast: true, color: true }));
  const RESID = ['terrace0', 'terrace1', 'terrace0', 'terrace1', 'georgian', 'georgian', 'mansion'], HIGH = ['shop0', 'shop1', 'shop2', 'shop3', 'shop0', 'mansion', 'office', 'terrace1'];
  { // backdrop towers: unit box, facade on all four sides
    const m = new MB(), f = [0, 0, 0.75, 1];
    m.box(-0.5, 0.5, 0, 1, -0.5, 0.5, f); const g = m.build();
    P('tower', g, fmat('tower', 9), 80, { cast: false, color: true });
  }

  // ---- ground: road and pavement strips per chunk, water under the bridge
  const roadTex = TX.road(), grain = TX.grainNormal(); grain.repeat.set(7, 6);
  const roadMat = std({ map: roadTex, normalMap: grain, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.82 });
  roadMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tReflect: U.tReflect, tNoise: U.tNoise, uRes: U.uRes, uWet: U.uWet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tReflect;uniform sampler2D tNoise;uniform vec2 uRes;uniform float uWet;varying vec3 vWPos;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat pud = smoothstep(0.47, 0.6, texture2D(tNoise, vWPos.xz * 0.013).r) * uWet;\nroughnessFactor = mix(roughnessFactor, 0.25, uWet * 0.6 + pud * 0.4);\ndiffuseColor.rgb *= mix(1.0, 0.62, uWet * 0.7);')
      .replace('#include <opaque_fragment>', `if (uWet > 0.01) {
        vec2 suv = gl_FragCoord.xy / uRes; suv.y = 1.0 - suv.y;
        vec2 dist = (normal.xy - normalize(vNormal).xy) * mix(0.06, 0.006, pud);
        float ndv = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        float fres = 0.05 + 0.95 * pow(1.0 - ndv, 3.0);
        vec3 rf = vec3(0.0);
        for (int k = 0; k < 4; k++) rf += texture2D(tReflect, suv + dist + vec2(0.0, float(k) * 0.012 * (1.0 - pud)), mix(2.5, 0.0, pud)).rgb;
        outgoingLight += rf * 0.25 * uWet * mix(0.3, 1.0, pud) * (0.12 + fres);
      }\n#include <opaque_fragment>\ngl_FragColor.rgb = min(gl_FragColor.rgb, vec3(24.0));`);
  };
  const paveMat = std({ map: TX.paving(), roughness: 0.9 });
  const ROWS = 11, STEP = CL / (ROWS - 1);
  const roadIdx = [], paveIdx = [];
  for (let r = 0; r < ROWS - 1; r++) {
    const a = r * 2, b = a + 2; roadIdx.push(a, a + 1, b + 1, a, b + 1, b);
    for (let s = 0; s < 2; s++) for (let k = 0; k < 3; k++) { const p = r * 8 + s * 4 + k, q = p + 8; if (s === 0) paveIdx.push(p, q, q + 1, p, q + 1, p + 1); else paveIdx.push(p, p + 1, q + 1, p, q + 1, q); }
  }
  const water = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { tNoise: U.tNoise, uTime: { value: 0 }, uSky: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uFog: { value: 0.003 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D tNoise; uniform float uTime, uFog; uniform vec3 uSky, uHor, uSun, uSunCol; varying vec3 vW;
      void main(){ vec3 v = normalize(cameraPosition - vW); float d = length(cameraPosition - vW);
        vec2 p = vW.xz * 0.02; float a = texture2D(tNoise, p + uTime * 0.012).r, b = texture2D(tNoise, p * 2.3 - uTime * 0.02).r;
        vec3 n = normalize(vec3((a - 0.5) * 0.5, 1.0, (b - 0.5) * 0.5));
        float f = 0.03 + 0.97 * pow(1.0 - max(dot(v, n), 0.0), 4.0);
        vec3 r = reflect(-v, n); vec3 sky = mix(uHor, uSky, clamp(r.y * 2.0, 0.0, 1.0));
        vec3 col = mix(vec3(0.02, 0.035, 0.03) * (0.3 + uSky * 3.0), sky, f) + uSunCol * pow(max(dot(r, uSun), 0.0), 120.0) * 2.5;
        float fog = 1.0 - exp(-uFog * uFog * d * d); gl_FragColor = vec4(mix(col, uHor, fog), 1.0); }`,
  }));
  water.position.y = -9; water.frustumCulled = false; water.layers.set(1); scene.add(water);

  // ---- street furniture and obstacles
  const metal = capHDR(std({ color: 0x101113, roughness: 0.45, metalness: 0.7 }));
  { // Victorian lamp standard
    const m = new MB(), c = [1, 1, 1];
    m.box(-0.16, 0.16, 0, 0.7, -0.16, 0.16, null, c); m.box(-0.07, 0.07, 0.7, 5.1, -0.07, 0.07, null, c); m.box(-0.32, 0.32, 5.1, 5.16, -0.32, 0.32, null, c);
    for (const [x, z] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) m.box(x - 0.02, x + 0.02, 5.16, 5.72, z - 0.02, z + 0.02, null, c);
    m.box(-0.34, 0.34, 5.72, 5.8, -0.34, 0.34, null, c); m.box(-0.12, 0.12, 5.8, 6.0, -0.12, 0.12, null, c);
    P('lampPole', m.build(), metal, 40, { cast: true });
  }
  const lampGlass = new THREE.MeshBasicMaterial({ color: 0x222222 });
  P('lampGlass', new THREE.BoxGeometry(0.44, 0.54, 0.44), lampGlass, 40, { recv: false });
  const lampCone = coneMaterial(new THREE.Color(1.0, 0.72, 0.4), 0, 1.3);
  P('lampCone', new THREE.ConeGeometry(1, 1, 20, 1, true).translate(0, -0.5, 0), lampCone, 40, { layer: 1, recv: false, order: 4 });
  const poolMat = new THREE.MeshBasicMaterial({ map: glow, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  P('lampPool', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, 40, { layer: 1, recv: false, order: 2 });
  P('trunk', new THREE.CylinderGeometry(0.22, 0.3, 4.2, 8).translate(0, 2.1, 0), std({ color: 0x4a4034, roughness: 1 }), 36, { cast: true });
  { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, r = TX.rng(4); for (let i = 0; i < p.count; i++) { const k = 0.82 + r() * 0.36; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.85, p.getZ(i) * k); } g.computeVertexNormals();
    P('canopy', g, std({ map: TX.leaves(), roughness: 1 }), 36, { cast: true, color: true }); }
  { // red phone box, pillar box, skip, barrier, cone, bollard, beacon, bus stop: painted with vertex colours
    const red = [0.62, 0.04, 0.04], dark = [0.03, 0.03, 0.03], glass = [0.1, 0.14, 0.18], wht = [0.85, 0.85, 0.82], yel = [0.8, 0.55, 0.04], org = [0.9, 0.3, 0.03];
    const vc = () => std({ vertexColors: true, roughness: 0.55, metalness: 0.1 });
    let m = new MB();
    m.box(-0.48, 0.48, 0, 0.18, -0.48, 0.48, null, red); m.box(-0.45, 0.45, 2.1, 2.42, -0.45, 0.45, null, red); m.box(-0.38, 0.38, 2.42, 2.52, -0.38, 0.38, null, red);
    for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) m.box(x - 0.05, x + 0.05, 0.18, 2.1, z - 0.05, z + 0.05, null, red);
    m.box(-0.37, 0.37, 0.18, 2.1, -0.37, 0.37, null, glass);
    for (let y = 0.5; y < 2.1; y += 0.32) m.box(-0.44, 0.44, y, y + 0.035, -0.44, 0.44, null, red);
    m.box(-0.3, 0.3, 2.16, 2.34, -0.46, 0.46, null, wht); m.box(-0.46, 0.46, 2.16, 2.34, -0.3, 0.3, null, wht);
    P('phone', m.build(), vc(), 10, { cast: true });
    m = new MB(); m.box(-0.27, 0.27, 0, 0.2, -0.27, 0.27, null, dark); m.box(-0.22, 0.22, 0.2, 1.35, -0.22, 0.22, null, red); m.box(-0.26, 0.26, 1.35, 1.5, -0.26, 0.26, null, red); m.box(-0.12, 0.12, 1.0, 1.06, -0.235, 0.235, null, dark);
    P('pillar', m.build(), vc(), 10, { cast: true });
    m = new MB(); { const q = (a, b, c, d) => m.quad(a, b, c, d, null, yel), a = 0.75, b = 0.95, l0 = 1.35, l1 = 1.8, h = 1.35;
      q([-a, 0, l0], [a, 0, l0], [b, h, l1], [-b, h, l1]); q([a, 0, -l0], [-a, 0, -l0], [-b, h, -l1], [b, h, -l1]); q([a, 0, l0], [a, 0, -l0], [b, h, -l1], [b, h, l1]); q([-a, 0, -l0], [-a, 0, l0], [-b, h, l1], [-b, h, -l1]);
      m.quad([-b, h * 0.75, l1 * 0.95], [b, h * 0.75, l1 * 0.95], [b, h * 0.75, -l1 * 0.95], [-b, h * 0.75, -l1 * 0.95], null, [0.2, 0.17, 0.13]); }
    P('skip', m.build(), vc(), 8, { cast: true });
    m = new MB(); for (let k = 0; k < 4; k++) m.box(-1 + k * 0.5, -0.5 + k * 0.5, 0.12, 1.0, -0.07, 0.07, null, k % 2 ? wht : red); m.box(-1, 1, 0, 0.12, -0.25, 0.25, null, dark);
    P('barrier', m.build(), vc(), 60, { cast: true });
    m = new MB(); m.box(-0.2, 0.2, 0, 0.04, -0.2, 0.2, null, dark);
    { const seg = (r0, r1, y0, y1, c) => { for (let k = 0; k < 8; k++) { const a0 = k / 8 * 6.2832, a1 = (k + 1) / 8 * 6.2832; m.quad([Math.sin(a0) * r0, y0, Math.cos(a0) * r0], [Math.sin(a1) * r0, y0, Math.cos(a1) * r0], [Math.sin(a1) * r1, y1, Math.cos(a1) * r1], [Math.sin(a0) * r1, y1, Math.cos(a0) * r1], null, c); } };
      seg(0.15, 0.1, 0.04, 0.32, org); seg(0.1, 0.075, 0.32, 0.5, wht); seg(0.075, 0.03, 0.5, 0.72, org);
      P('cone', m.build(), vc(), 90, { cast: true });
      m = new MB(); seg(0.11, 0.11, 0, 0.95, dark); seg(0.11, 0.02, 0.95, 1.05, dark); seg(0.115, 0.115, 0.72, 0.8, wht);
      P('bollard', m.build(), vc(), 40, { cast: true });
      m = new MB(); for (let k = 0; k < 6; k++) seg(0.05, 0.05, k * 0.45, k * 0.45 + 0.45, k % 2 ? wht : dark);
      P('beaconPole', m.build(), vc(), 12, { cast: true });
      m = new MB(); seg(0.04, 0.04, 0, 2.7, dark); m.box(-0.02, 0.02, 2.2, 2.7, 0.04, 0.6, null, red); m.box(-0.025, 0.025, 2.32, 2.44, 0.1, 0.54, null, wht);
      P('busStop', m.build(), vc(), 10, { cast: true });
    }
  }
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
  P('beaconGlobe', new THREE.SphereGeometry(0.2, 10, 8), beaconMat, 12, { recv: false });
  P('zebra', new THREE.PlaneGeometry(15, 4).rotateX(-Math.PI / 2), std({ map: TX.zebra(), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 6, { layer: 1 });
  { const g = new THREE.PlaneGeometry(15, 3.7, 1, 12).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 0.1 * 0.5 * (1 + Math.cos(Math.PI * clamp(p.getZ(i) / 1.85, -1, 1))) + 0.004); g.computeVertexNormals();
    P('hump', g, std({ color: 0x3b3d40, roughness: 0.8, normalMap: grain }), 6, { layer: 1 }); }
  const hazMat = std({ map: TX.hazard(), roughness: 0.6 });
  { const m = new MB(), w = 1.45, L = 7, H = 1.3;
    m.quad([-w, 0, 0], [w, 0, 0], [w, H, L], [-w, H, L], [0, 0, 1, 0, 1, 2, 0, 2]); m.quad([w, 0, L], [-w, 0, L], [-w, H, L], [w, H, L]);
    m.quad([w, 0, 0], [w, 0, L], [w, H, L], [w, H, L]); m.quad([-w, 0, L], [-w, 0, 0], [-w, H, L], [-w, H, L]);
    P('ramp', m.build(), hazMat, 6, { cast: true }); }
  const stoneTex = TX.stone(); const stoneMat = std({ map: stoneTex, roughness: 0.9, emissive: 0xffc890, emissiveMap: stoneTex, emissiveIntensity: 0 });
  { const m = new MB(), L = 8.25;
    m.box(-0.3, 0.3, KERB, 1.15, -L / 2, L / 2, [0, 0, 2, 0.3]); m.box(-0.42, 0.42, 1.15, 1.3, -L / 2, L / 2, [0, 0, 2, 0.1]);
    m.box(-0.6, 0.6, -10, KERB, -L / 2, L / 2, [0, 0, 2, 2.5]); m.box(-0.5, 0.5, KERB, 1.6, -0.5, 0.5, [0, 0, 0.3, 0.4]);
    P('parapet', m.build(), stoneMat, 64, { cast: true }); }

  // ---- the two bridge gate towers and the high walkways between them
  const towerGeo = (() => {
    const m = new MB(), s = (w, h) => [0, 0, w / 6, h / 6];
    for (const sg of [-1, 1]) m.box(sg > 0 ? 12.8 : -18.5, sg > 0 ? 18.5 : -12.8, -10, 11, -4.5, 4.5, s(6, 21));
    m.box(-18.5, 18.5, 11, 17, -4.5, 4.5, s(37, 6), null, true); m.box(-9, 9, 17, 50, -5, 5, s(18, 33));
    const tri = (a, b, apex) => m.quad(a, b, apex, apex, [0, 0, 2, 0, 1, 2, 1, 2]);
    const pyr = (x0, x1, z0, z1, y, top) => { const ax = [(x0 + x1) / 2, top, (z0 + z1) / 2]; tri([x0, y, z1], [x1, y, z1], ax); tri([x1, y, z0], [x0, y, z0], ax); tri([x1, y, z1], [x1, y, z0], ax); tri([x0, y, z0], [x0, y, z1], ax); };
    pyr(-9, 9, -5, 5, 50, 63);
    for (const [x, z] of [[-8.2, -4.2], [8.2, -4.2], [-8.2, 4.2], [8.2, 4.2]]) { m.box(x - 1.5, x + 1.5, 44, 55, z - 1.5, z + 1.5, s(3, 11)); pyr(x - 1.5, x + 1.5, z - 1.5, z + 1.5, 55, 61); }
    return m.build();
  })();
  const gate = [0, 1].map(() => { const g = new THREE.Mesh(towerGeo, stoneMat); g.castShadow = g.receiveShadow = true; g.visible = false; scene.add(g); return g; });
  const walkMat = std({ color: 0x4d7fa8, roughness: 0.5, metalness: 0.3, emissive: 0x9fd0ff, emissiveIntensity: 0 });
  const walks = [-6, 6].map(x => { const w = new THREE.Mesh(new THREE.BoxGeometry(3, 3.2, 1).translate(x, 39, 0.5), walkMat); w.visible = false; scene.add(w); return w; });

  // ---- skyline landmarks: a clock tower, a big wheel and a glass spire
  const marks = [];
  { const g = new THREE.Group(), face = TX.clockFace(), faceMat = std({ map: face, emissive: 0xffe9b0, emissiveMap: face, emissiveIntensity: 0, roughness: 0.6 });
    const m = new MB(), s = (w, h) => [0, 0, w / 6, h / 6]; m.box(-5.5, 5.5, 0, 62, -5.5, 5.5, s(11, 62)); m.box(-6.4, 6.4, 62, 75, -6.4, 6.4, s(13, 13));
    const ax = [0, 100, 0]; for (const [a, b] of [[[-6.4, 75, 6.4], [6.4, 75, 6.4]], [[6.4, 75, -6.4], [-6.4, 75, -6.4]], [[6.4, 75, 6.4], [6.4, 75, -6.4]], [[-6.4, 75, -6.4], [-6.4, 75, 6.4]]]) m.quad(a, b, ax, ax, [0, 0, 2, 0, 1, 3, 1, 3]);
    g.add(new THREE.Mesh(m.build(), stoneMat));
    for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 9.5), faceMat); f.position.set(Math.sin(k * Math.PI / 2) * 6.45, 68.5, Math.cos(k * Math.PI / 2) * 6.45); f.rotation.y = k * Math.PI / 2; g.add(f); }
    nightMats.push({ set emissiveIntensity(v) { faceMat.emissiveIntensity = v * 1.6; } }); marks.push(g); }
  const wheelRim = new THREE.Group();
  { const g = new THREE.Group(), white = std({ color: 0xd8dde2, roughness: 0.5, metalness: 0.4 }), podMat = new THREE.MeshBasicMaterial({ color: 0x8899aa });
    wheelRim.add(new THREE.Mesh(new THREE.TorusGeometry(55, 0.9, 8, 64), white));
    for (let k = 0; k < 16; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.35, 110, 0.35), white); s.rotation.z = k / 16 * Math.PI; wheelRim.add(s); }
    for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2, p = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 2.2), podMat); p.position.set(Math.cos(a) * 57.5, Math.sin(a) * 57.5, 0); wheelRim.add(p); }
    wheelRim.position.y = 62; g.add(wheelRim);
    for (const sg of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1.6, 68, 1.6), white); leg.position.set(sg * 14, 31, -6); leg.rotation.z = sg * 0.22; leg.rotation.x = -0.1; g.add(leg); }
    nightMats.push({ set emissiveIntensity(v) { podMat.color.setRGB(0.5 + v * 3, 0.6 + v * 2.2, 0.7 + v * 5); } }); marks.push(g); }
  { const g = new THREE.Group(), glassMat = std({ color: 0x5d7d95, roughness: 0.18, metalness: 0.7, emissive: 0x8fb8ff, emissiveIntensity: 0 });
    const s = new THREE.Mesh(new THREE.ConeGeometry(30, 235, 4, 1), glassMat); s.position.y = 117; s.rotation.y = 0.5; g.add(s); nightMats.push({ set emissiveIntensity(v) { glassMat.emissiveIntensity = v * 0.12; } }); marks.push(g); }
  marks.forEach(g => { g.traverse(o => { o.frustumCulled = false; }); scene.add(g); });
  const SLOT = 440, slotZ = k => k * SLOT + 320, slotD = k => (k % 2 ? -1 : 1) * (135 + (k % 3) * 40);

  // ---- chunks
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  const mat4 = (x, y, z, yaw, sx = 1, sy = 1, sz = 1) => M.compose(V.set(x, y, z), Q.setFromAxisAngle(Y, yaw), S.set(sx, sy, sz));
  const chunks = [];
  for (let k = 0; k < NCH; k++) {
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3)); rg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ROWS * 4), 2));
    const nr = new Float32Array(ROWS * 6); for (let i = 1; i < nr.length; i += 3) nr[i] = 1; rg.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); rg.setIndex(roadIdx);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROWS * 24), 3)); pg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ROWS * 16), 2));
    const np = new Float32Array(ROWS * 24); for (let i = 1; i < np.length; i += 3) np[i] = 1; pg.setAttribute('normal', new THREE.BufferAttribute(np, 3)); pg.setIndex(paveIdx);
    const road = new THREE.Mesh(rg, roadMat), pave = new THREE.Mesh(pg, paveMat);
    for (const m of [road, pave]) { m.receiveShadow = true; m.frustumCulled = false; m.layers.set(1); scene.add(m); }
    chunks.push({ idx: null, road, pave, inst: [], obbs: [], knocks: [], humps: [], ramps: [], bridge: false });
  }
  const byIdx = new Map();
  const flying = [];

  function gen(ch, idx) {
    for (const [pool, i] of ch.inst) pool.remove(i);
    ch.inst.length = 0; ch.obbs.length = 0; ch.knocks.length = 0; ch.humps.length = 0; ch.ramps.length = 0;
    if (ch.idx !== null) byIdx.delete(ch.idx);
    ch.idx = idx; byIdx.set(idx, ch);
    const z0 = idx * CL, r = TX.rng(idx * 7919 + 13), bridge = ch.bridge = isBridge(idx), diff = clamp(idx / 70, 0, 1);
    const put = (name, mat, col) => { const p = pools[name], i = p.add(mat, col); if (i >= 0) ch.inst.push([p, i]); return i; };
    // road and pavement strips follow the curve
    const rp = ch.road.geometry.attributes.position.array, ru = ch.road.geometry.attributes.uv.array, pp = ch.pave.geometry.attributes.position.array, pu = ch.pave.geometry.attributes.uv.array;
    const far = bridge ? WALL + 0.3 : 600;
    for (let k = 0; k < ROWS; k++) {
      const z = z0 + k * STEP, c = cx(z);
      rp.set([c + RH, 0, z, c - RH, 0, z], k * 6); ru.set([0, z / 12, 1, z / 12], k * 4);
      const ds = [RH, RH, WALL + 0.3, far], ys = [0, KERB, KERB, bridge ? KERB : KERB - 0.05], us = [0, 0.08, 2.4, bridge ? 2.4 : 300];
      for (let s = 0; s < 2; s++) for (let q = 0; q < 4; q++) { const o = k * 24 + s * 12 + q * 3; pp[o] = c + (s ? -1 : 1) * ds[q]; pp[o + 1] = ys[q]; pp[o + 2] = z; pu[k * 16 + s * 8 + q * 2] = us[q]; pu[k * 16 + s * 8 + q * 2 + 1] = z / 2; }
    }
    for (const g of [ch.road.geometry, ch.pave.geometry]) { g.attributes.position.needsUpdate = true; g.attributes.uv.needsUpdate = true; }

    const high = (Math.floor(idx / 4) % 2) === 1;
    for (let k = 0; k < 5; k++) for (const sg of [1, -1]) {
      const z = z0 + 4 + k * 8, phi = Math.atan(slope(z)), x = cx(z) + sg * WALL, psi = sg > 0 ? Math.atan2(-Math.cos(phi), Math.sin(phi)) : Math.atan2(Math.cos(phi), -Math.sin(phi));
      if (bridge) { put('parapet', mat4(cx(z) + sg * (WALL + 0.1), 0, z, phi)); continue; }
      const list = high ? HIGH : RESID, t = 0.82 + r() * 0.3;
      let name = list[Math.floor(r() * list.length)]; if (!pools[name].free.length) name = 'terrace0';
      put(name, mat4(x, 0, z, psi), C.setRGB(t, t * (0.96 + r() * 0.06), t * (0.92 + r() * 0.1)));
    }
    if (!bridge) for (const sg of [1, -1]) for (let k = 0; k < 2; k++) {
      const z = z0 + r() * CL, w = 14 + r() * 14, t = 0.6 + r() * 0.5;
      put('tower', mat4(cx(z) + sg * (34 + r() * 90), 0, z, r() * 0.6, w, 22 + r() * 46, w), C.setRGB(t, t, t * 1.05));
    }
    const knock = (type, x, z, yaw, o) => {
      const k = { type, x, z, yaw, r: o.r, slow: o.slow, dmg: o.dmg, state: 0, pool: pools[type], i: -1, extra: [], sy: o.sy || 1, lamp: !!o.lamp };
      k.i = k.pool.add(mat4(x, o.y || 0, z, yaw, 1, k.sy, 1)); if (k.i < 0) return null; ch.inst.push([k.pool, k.i]); k.y = o.y || 0; ch.knocks.push(k); return k;
    };
    const solid = (name, x, z, yaw, hx, hz, h, y = 0, col) => { if (put(name, mat4(x, y, z, yaw), col) < 0) return; ch.obbs.push({ x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), r: Math.hypot(hx, hz), h: y + h }); };
    // lamps, one each side, staggered
    for (const [dz, sg] of [[10, 1], [30, -1]]) {
      const z = z0 + dz, x = cx(z) + sg * 8.35, k = knock('lampPole', x, z, 0, { r: 0.25, slow: 0.1, dmg: 5, y: KERB, lamp: true });
      if (!k) continue;
      const extra = (n, mm) => { const p = pools[n], i = p.add(mm); if (i >= 0) { ch.inst.push([p, i]); k.extra.push([p, i]); } };   // mat4 reuses one matrix, so add each before making the next
      extra('lampGlass', mat4(x, KERB + 5.44, z, 0)); extra('lampCone', mat4(x, KERB + 5.5, z, 0, 6.5, 5.6, 6.5)); extra('lampPool', mat4(x - sg * 1.2, 0.03, z, 0, 19, 1, 19));
    }
    if (!bridge) {
      for (const sg of [1, -1]) {
        if (!high && r() < 0.75) { const z = z0 + 6 + r() * 28, x = cx(z) + sg * 9.7, s = 2.6 + r() * 1.3, t = 0.75 + r() * 0.4; solid('trunk', x, z, 0, 0.3, 0.3, 4, KERB); put('canopy', mat4(x, KERB + 4.6 + s * 0.3, z, r() * 6, s, s, s), C.setRGB(t, t, t)); }
        const p = r(), z = z0 + 18 + r() * 8, yaw = Math.atan(slope(z));
        if (p < 0.13) solid('phone', cx(z) + sg * 10.9, z, yaw, 0.5, 0.5, 2.5, KERB);
        else if (p < 0.26) solid('pillar', cx(z) + sg * 8.5, z, yaw, 0.28, 0.28, 1.5, KERB);
        else if (p < 0.4) knock('busStop', cx(z) + sg * 8.2, z, sg > 0 ? yaw : yaw + Math.PI, { r: 0.15, slow: 0.04, dmg: 1, y: KERB });
        else if (p < 0.62) for (let k = 0; k < 4; k++) { const zz = z0 + 3 + k * 3.2; knock('bollard', cx(zz) + sg * 7.95, zz, 0, { r: 0.16, slow: 0.05, dmg: 2, y: KERB }); }
      }
    }
    // things in the carriageway
    if (idx >= 3) {
      const p = r(), zc = z0 + 20, yaw = Math.atan(slope(zc)), c = cx(zc);
      if (p < 0.14) { if (put('hump', mat4(c, 0, zc, yaw)) >= 0) ch.humps.push(zc); }
      else if (p < 0.27) {
        put('zebra', mat4(c, 0.012, zc, yaw));
        for (const sg of [1, -1]) { const k = knock('beaconPole', c + sg * 8.0, zc - 2.3, 0, { r: 0.12, slow: 0.04, dmg: 1, y: KERB }); if (k) { const pg = pools.beaconGlobe, i = pg.add(mat4(c + sg * 8.0, KERB + 2.85, zc - 2.3, 0)); if (i >= 0) { ch.inst.push([pg, i]); k.extra.push([pg, i]); } } }
      } else if (p < 0.27 + 0.2 + 0.28 * diff) {
        // roadworks: a coned-off lane with barriers, and either a skip or a ramp
        const lane = LANES[Math.floor(r() * 4)], za = z0 + 9, jump = r() < 0.3;
        for (let k = 0; k < 4; k++) { const z = za - 9 + k * 2.6, t = k / 4; knock('cone', cx(z) + lane + (k % 2 ? 1.6 : -1.6) * (0.3 + 0.7 * t), z, 0, { r: 0.22, slow: 0.006, dmg: 0 }); }
        if (jump) { const yr = Math.atan(slope(za)); if (put('ramp', mat4(cx(za) + lane, 0, za, yr)) >= 0) ch.ramps.push({ d: lane, z0: za, len: 7, H: 1.3, hw: 1.45 }); solid('skip', cx(za + 15) + lane, za + 15, Math.atan(slope(za + 15)), 0.9, 1.75, 1.35); }
        else {
          for (const off of [-1.3, 1.3]) knock('barrier', cx(za) + lane + off * 0.55, za, Math.atan(slope(za)), { r: 0.75, slow: 0.05, dmg: 1.5 });
          for (let k = 0; k < 6; k++) for (const off of [-1.72, 1.72]) { const z = za + 1.6 + k * 2.3; if ((k + (off > 0 ? 1 : 0)) % 2) knock('barrier', cx(z) + lane + off, z, Math.atan(slope(z)) + Math.PI / 2, { r: 0.75, slow: 0.05, dmg: 1.5 }); else knock('cone', cx(z) + lane + off, z, 0, { r: 0.22, slow: 0.006, dmg: 0 }); }
          if (r() < 0.7) solid('skip', cx(za + 8) + lane, za + 8, Math.atan(slope(za + 8)), 0.9, 1.75, 1.35);
        }
      } else if (p < 0.9 && !bridge) { for (const dz of [-1.2, 1.2]) knock('bollard', c, zc + dz, 0, { r: 0.16, slow: 0.05, dmg: 2 }); }
    }
    // bridge towers ride on particular chunks
    const m = ((idx % 30) + 30) % 30;
    if (m === 19 || m === 22) { const g = gate[m === 19 ? 0 : 1], z = z0 + CL; g.position.set(cx(z), 0, z); g.rotation.y = Math.atan(slope(z)); g.visible = true; g.userData.idx = idx; }
    if (m === 19) for (const w of walks) { const z = z0 + CL, z1 = z + 3 * CL; w.position.set(cx(z), 0, z); w.rotation.y = Math.atan2(cx(z1) - cx(z), z1 - z); w.scale.z = Math.hypot(cx(z1) - cx(z), z1 - z); w.visible = true; }
  }

  let baseIdx = null;
  const near = [];
  const world = {
    WALL, cx, slope, chunks, pools, water, lampCone, flying, baseIdx: 0,
    height(x, z) {
      const d = x - cx(z), a = Math.abs(d) - RH;
      let h = a > 0 ? KERB * Math.min(1, a / 0.4) : 0;
      const ch = byIdx.get(Math.floor(z / CL));
      if (ch) {
        for (let k = 0; k < ch.humps.length; k++) { const t = Math.abs(z - ch.humps[k]) / 1.85; if (t < 1 && a < 0) h += 0.05 * (1 + Math.cos(Math.PI * t)); }
        for (let k = 0; k < ch.ramps.length; k++) { const q = ch.ramps[k], u = (z - q.z0) / q.len; if (u > 0 && u < 1) { const e = clamp((q.hw - Math.abs(d - q.d)) / 0.4, 0, 1); h += q.H * u * e; } }
      }
      return h;
    },
    obbsNear(z) { near.length = 0; const i = Math.floor(z / CL); for (let k = i - 1; k <= i + 1; k++) { const ch = byIdx.get(k); if (ch) for (const o of ch.obbs) near.push(o); } return near; },
    chunkAt(z) { return byIdx.get(Math.floor(z / CL)); },
    // Send a piece of street furniture flying.
    knock(k, vx, vz, speed) {
      if (k.state) return; k.state = 1;
      k.pos = new THREE.Vector3(k.x, k.y + 0.05, k.z); k.q = new THREE.Quaternion().setFromAxisAngle(Y, k.yaw);
      const heavy = k.slow > 0.03 ? 0.45 : 1;
      k.vel = new THREE.Vector3(vx * speed * 0.8 * heavy + (Math.random() - 0.5) * 3, 2 + Math.random() * 3 + speed * 0.08 * heavy, vz * speed * 0.8 * heavy + (Math.random() - 0.5) * 3);
      k.ang = new THREE.Vector3(vz, 0, -vx).multiplyScalar(4 + Math.random() * 5).add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(4));
      for (const [p, i] of k.extra) p.set(i, ZERO);
      k.gen = k.pool; k.life = 6; flying.push(k);
    },
    update(dt, pz, time) {
      const want = Math.floor(pz / CL) - BEHIND;
      if (baseIdx === null || want > baseIdx) {
        const from = baseIdx === null ? want : baseIdx + 1; baseIdx = Math.max(want, baseIdx === null ? want : baseIdx);
        const lo = baseIdx, hi = baseIdx + NCH - 1;
        // drop flying objects that belong to recycled chunks
        for (let k = flying.length - 1; k >= 0; k--) if (flying[k].z < lo * CL) flying.splice(k, 1);
        for (let i = Math.max(from, lo); i <= hi; i++) { if (byIdx.has(i)) continue; const ch = chunks.find(c => c.idx === null || c.idx < lo); gen(ch, i); }
        for (const g of gate) if (g.visible && g.userData.idx < lo - 2) g.visible = false;
        world.baseIdx = baseIdx;
      }
      for (let k = flying.length - 1; k >= 0; k--) {
        const f = flying[k]; f.life -= dt;
        f.vel.y -= 16 * dt; f.pos.addScaledVector(f.vel, dt);
        const a = f.ang.length(); if (a > 0.01) { Q.setFromAxisAngle(V.copy(f.ang).multiplyScalar(1 / a), a * dt); f.q.premultiply(Q); }
        if (f.pos.y < 0.12 && f.vel.y < 0) { f.pos.y = 0.12; f.vel.y *= -0.35; f.vel.x *= 0.7; f.vel.z *= 0.7; f.ang.multiplyScalar(0.6); if (Math.abs(f.vel.y) < 0.8) { f.vel.y = 0; f.ang.multiplyScalar(0.5); } }
        f.pool.set(f.i, M.compose(f.pos, f.q, S.set(1, f.sy, 1)));
        if (f.life <= 0 || (f.vel.lengthSq() < 0.3 && f.pos.y < 0.2)) flying.splice(k, 1);
      }
      for (const n in pools) pools[n].flush();
      water.position.x = cx(pz); water.position.z = pz; water.material.uniforms.uTime.value = time;
      wheelRim.rotation.z = time * 0.03;
      marks.forEach((g, j) => { let k = Math.ceil((pz - 260 - 320) / SLOT); while (((k % 3) + 3) % 3 !== j) k++; const z = slotZ(k); g.position.set(cx(z) + slotD(k), isBridge(Math.floor(z / CL)) ? -9 : 0, z); g.rotation.y = j === 1 ? 0.5 : 0.3; });
      beaconMat.color.setRGB(...((time * 1.3) % 1 < 0.5 ? [9, 4.2, 0.2] : [0.5, 0.25, 0.02]));
    },
    // Time of day: night is 0 by day and 1 in full darkness.
    setEnv(night, env) {
      for (const m of nightMats) m.emissiveIntensity = night * 0.95;
      lampGlass.color.setRGB(0.15 + night * 4.4, 0.15 + night * 3.0, 0.13 + night * 1.5);
      lampCone.uniforms.uInt.value = night * 0.04; lampCone.uniforms.uFog.value = env.fog;
      poolMat.color.setRGB(night * 0.22, night * 0.15, night * 0.08);
      stoneMat.emissiveIntensity = night * 0.16; walkMat.emissiveIntensity = night * 0.5;
      const u = water.material.uniforms; u.uSky.value.copy(env.zen); u.uHor.value.copy(env.hor); u.uSun.value.copy(env.sunDir); u.uSunCol.value.copy(env.sunCol); u.uFog.value = env.fog;
    },
    reset() {
      for (const ch of chunks) { for (const [p, i] of ch.inst) p.remove(i); ch.inst.length = 0; ch.obbs.length = 0; ch.knocks.length = 0; ch.humps.length = 0; ch.ramps.length = 0; ch.idx = null; }
      byIdx.clear(); flying.length = 0; baseIdx = null; for (const g of gate) g.visible = false; for (const w of walks) w.visible = false;
    },
  };
  return world;
}
