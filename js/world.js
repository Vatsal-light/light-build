// The city: a 10 by 10 grid of blocks with roads between them, kerbs, jump mounds, lamps and neon.
import * as THREE from 'three';
import { rng, SIGNS } from './textures.js';
import { coneMaterial, capHDR } from './fx.js';

export const N = 10, P = 80, RH = 9, HALF = N * P / 2, KERB = 0.14;

class MB {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.k = 0; }
  quad(a, b, c, d, uv, col) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.p.push(...a, ...b, ...c, ...d);
    for (let q = 0; q < 4; q++) { this.n.push(nx, ny, nz); if (col) this.c.push(col[0], col[1], col[2]); }
    this.u.push(...(uv || [0, 0, 1, 0, 1, 1, 0, 1]));
    const k = this.k; this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); this.k += 4;
  }
  // The four walls of a box. uvFn(width, height) returns the uv rectangle for a wall.
  walls(x0, x1, y0, y1, z0, z1, uvFn, col) {
    const w = x1 - x0, d = z1 - z0, h = y1 - y0;
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], uvFn && uvFn(w, h), col);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], uvFn && uvFn(w, h), col);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], uvFn && uvFn(d, h), col);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], uvFn && uvFn(d, h), col);
  }
  top(x0, x1, y, z0, z1, s, col) {
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], s ? [x0 / s, z1 / s, x1 / s, z1 / s, x1 / s, z0 / s, x0 / s, z0 / s] : null, col);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
}

export function buildWorld(scene, tex, U) {
  const r = rng(2077), blocks = [], lamps = [];
  const fac = [new MB(), new MB()], roofs = new MB(), slabs = new MB(), haz = new MB(), signs = new MB(), glow = new MB();
  const pools = [];   // {x,y,z,s,color}
  const NEON = [[1, 0.24, 0.5], [0.2, 0.88, 1], [1, 0.69, 0.18], [0.71, 0.42, 1], [0.24, 1, 0.64]];
  const signCol = SIGNS.map(s => new THREE.Color(s[1]));

  const facUV = (w, h) => {
    const n = Math.max(1, Math.round(w / 3.3)), f = Math.max(1, Math.round(h / 3.5)), u0 = Math.floor(r() * 8) / 8, v0 = Math.floor(r() * 8) / 8;
    return [u0, v0, u0 + n / 8, v0, u0 + n / 8, v0 + f / 8, u0, v0 + f / 8];
  };
  function building(x0, x1, z0, z1, h) {
    const f = fac[r() < 0.6 ? 0 : 1], t = 0.75 + r() * 0.5;
    f.walls(x0, x1, 0, h, z0, z1, facUV, [t, t, t * (0.95 + r() * 0.1)]);
    roofs.top(x0, x1, h, z0, z1);
    if (r() < 0.45) { const c = NEON[Math.floor(r() * NEON.length)].map(v => v * 2.6), e = 0.2; glow.walls(x0 - e, x1 + e, h - 0.5, h - 0.15, z0 - e, z1 + e, null, c); }
    if (h > 46) { const c = [5, 0.25, 0.2]; glow.walls(x0 + 1, x0 + 1.6, h, h + 0.7, z0 + 1, z0 + 1.6, null, c); glow.walls(x1 - 1.6, x1 - 1, h, h + 0.7, z1 - 1.6, z1 - 1, null, c); }
  }

  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const cx0 = i * P - HALF, cz0 = j * P - HALF;
    const b = { i, j, x0: cx0 + RH, x1: cx0 + P - RH, z0: cz0 + RH, z1: cz0 + P - RH, col: null, mounds: [], lamps: [], plaza: false };
    blocks.push(b);
    slabs.walls(b.x0, b.x1, 0, KERB, b.z0, b.z1, (w) => [0, 0, w / 4, 0, w / 4, 0.05, 0, 0.05]);
    slabs.top(b.x0, b.x1, KERB, b.z0, b.z1, 4);
    const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2;
    b.plaza = r() < 0.2;
    if (b.plaza) {
      // Open plaza with two table-top jump mounds, one along each axis.
      b.mounds.push({ cx: mx - 13, cz: mz, hx: 5.5, hz: 13, rx: 1.6, rz: 9, H: 1.5 }, { cx: mx + 13, cz: mz + 6, hx: 13, hz: 5.5, rx: 9, rz: 1.6, H: 1.5 });
      for (const m of b.mounds) {
        const y0 = KERB, y1 = KERB + m.H, ax = m.cx - m.hx, bx = m.cx + m.hx, az = m.cz - m.hz, bz = m.cz + m.hz, tx0 = ax + m.rx, tx1 = bx - m.rx, tz0 = az + m.rz, tz1 = bz - m.rz, s = 5;
        const uv = (p, q) => [p[0] / s, p[2] / s, q[0] / s, q[2] / s];
        const Q = (a, bb, c, d) => haz.quad(a, bb, c, d, [a[0] / s, a[2] / s, bb[0] / s, bb[2] / s, c[0] / s, c[2] / s, d[0] / s, d[2] / s]);
        Q([tx0, y1, tz1], [tx1, y1, tz1], [tx1, y1, tz0], [tx0, y1, tz0]);
        Q([ax, y0, bz], [bx, y0, bz], [tx1, y1, tz1], [tx0, y1, tz1]);
        Q([bx, y0, az], [ax, y0, az], [tx0, y1, tz0], [tx1, y1, tz0]);
        Q([bx, y0, bz], [bx, y0, az], [tx1, y1, tz0], [tx1, y1, tz1]);
        Q([ax, y0, az], [ax, y0, bz], [tx0, y1, tz1], [tx0, y1, tz0]);
      }
    } else {
      const c = b.col = { x0: b.x0 + 4.5, x1: b.x1 - 4.5, z0: b.z0 + 4.5, z1: b.z1 - 4.5 };
      const centre = Math.max(0, 1 - Math.hypot(mx, mz) / 520), hgt = () => 11 + r() * 26 + centre * r() * 70;
      const pat = r();
      if (pat < 0.25) building(c.x0, c.x1, c.z0, c.z1, hgt());
      else if (pat < 0.55) { const s = c.x0 + (c.x1 - c.x0) * (0.35 + r() * 0.3); building(c.x0, s, c.z0, c.z1, hgt()); building(s, c.x1, c.z0, c.z1, hgt()); }
      else { const s = c.x0 + (c.x1 - c.x0) * (0.4 + r() * 0.2), q = c.z0 + (c.z1 - c.z0) * (0.4 + r() * 0.2); building(c.x0, s, c.z0, q, hgt()); building(s, c.x1, c.z0, q, hgt()); building(c.x0, s, q, c.z1, hgt()); building(s, c.x1, q, c.z1, hgt()); }
      // Neon signs on the street faces.
      for (let sd = 0; sd < 4; sd++) {
        if (r() > 0.62) continue;
        const k = Math.floor(r() * 8), y = 4.5 + r() * 7, w = 9, h = 2.25, o = (r() - 0.5) * 30, e = 0.3;
        const uv = [0, 1 - (k + 1) / 8, 1, 1 - (k + 1) / 8, 1, 1 - k / 8, 0, 1 - k / 8], col = signCol[k];
        let px, pz;
        if (sd === 0) { signs.quad([mx + o - w / 2, y, c.z1 + e], [mx + o + w / 2, y, c.z1 + e], [mx + o + w / 2, y + h, c.z1 + e], [mx + o - w / 2, y + h, c.z1 + e], uv); px = mx + o; pz = c.z1 + 6; }
        else if (sd === 1) { signs.quad([mx + o + w / 2, y, c.z0 - e], [mx + o - w / 2, y, c.z0 - e], [mx + o - w / 2, y + h, c.z0 - e], [mx + o + w / 2, y + h, c.z0 - e], uv); px = mx + o; pz = c.z0 - 6; }
        else if (sd === 2) { signs.quad([c.x1 + e, y, mz + o + w / 2], [c.x1 + e, y, mz + o - w / 2], [c.x1 + e, y + h, mz + o - w / 2], [c.x1 + e, y + h, mz + o + w / 2], uv); px = c.x1 + 6; pz = mz + o; }
        else { signs.quad([c.x0 - e, y, mz + o - w / 2], [c.x0 - e, y, mz + o + w / 2], [c.x0 - e, y + h, mz + o + w / 2], [c.x0 - e, y + h, mz + o - w / 2], uv); px = c.x0 - 6; pz = mz + o; }
        pools.push({ x: px, y: 0.2, z: pz, s: 20, c: [col.r * 0.5, col.g * 0.5, col.b * 0.5] });
      }
    }
    // One street lamp per side, reaching out over the road.
    const tt = 0.3 + r() * 0.4;
    const L = [[b.x0 + 0.8, b.z0 + 62 * tt, -1, 0], [b.x1 - 0.8, b.z0 + 62 * (1 - tt), 1, 0], [b.x0 + 62 * (1 - tt), b.z0 + 0.8, 0, -1], [b.x0 + 62 * tt, b.z1 - 0.8, 0, 1]];
    for (const [x, z, dx, dz] of L) { const lamp = { x, z, dx, dz, alive: true, fall: -1, ax: 0, az: 0, idx: lamps.length }; lamps.push(lamp); b.lamps.push(lamp); }
  }

  // Outer wall and a ring of backdrop towers that cannot be reached.
  const LIM = HALF + RH + 0.5, W0 = LIM, W1 = LIM + 1.2;
  const huv = (w, h) => [0, 0, w / 4, 0, w / 4, h / 4, 0, h / 4];
  haz.walls(-W1, W1, 0, 3, W0, W1, huv); haz.walls(-W1, W1, 0, 3, -W1, -W0, huv); haz.walls(W0, W1, 0, 3, -W1, W1, huv); haz.walls(-W1, -W0, 0, 3, -W1, W1, huv);
  for (let k = 0; k < 90; k++) {
    const a = r() * Math.PI * 2, d = LIM + 25 + r() * 150, s = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const x = Math.cos(a) / s * d, z = Math.sin(a) / s * d, w = 18 + r() * 26;
    building(x - w / 2, x + w / 2, z - w / 2, z + w / 2, 35 + r() * 120);
  }

  const std = o => new THREE.MeshStandardMaterial(o);
  const add = (geo, mat, opts = {}) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !!opts.cast; m.receiveShadow = opts.recv !== false; if (opts.layer) m.layers.set(opts.layer); scene.add(m); return m; };
  fac.forEach((f, k) => add(f.build(), std({ map: tex.fac[k].map, emissiveMap: tex.fac[k].emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.25, roughness: 0.7, metalness: 0.15, vertexColors: true }), { cast: true }));
  add(roofs.build(), std({ color: 0x0b0c0f, roughness: 0.9 }));
  add(slabs.build(), std({ map: tex.sidewalk, roughness: 0.85 }), { layer: 1 });
  add(haz.build(), std({ map: tex.hazard, roughness: 0.6 }), { cast: true });
  const signMat = new THREE.MeshBasicMaterial({ map: tex.signs, color: new THREE.Color(2.6, 2.6, 2.6), fog: true });
  add(signs.build(), signMat, { recv: false });
  add(glow.build(), new THREE.MeshBasicMaterial({ vertexColors: true }), { recv: false });

  // Wet asphalt: a standard material with a planar reflection mixed in, stronger in the puddles.
  const groundMat = std({ map: tex.asphalt.map, normalMap: tex.asphalt.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.55, metalness: 0.0 });
  for (const t of [tex.asphalt.map, tex.asphalt.normalMap]) t.repeat.set(280, 280);
  groundMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tReflect: U.tReflect, tNoise: U.tNoise, uRes: U.uRes, uWet: U.uWet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tReflect;uniform sampler2D tNoise;uniform vec2 uRes;uniform float uWet;varying vec3 vWPos;')
      .replace('#include <opaque_fragment>', `{
        vec2 suv = gl_FragCoord.xy / uRes; suv.y = 1.0 - suv.y;
        float pud = smoothstep(0.47, 0.6, texture2D(tNoise, vWPos.xz * 0.011).r);
        vec2 dist = (normal.xy - normalize(vNormal).xy) * mix(0.07, 0.006, pud);
        float ndv = clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
        float fres = 0.05 + 0.95 * pow(1.0 - ndv, 3.0);
        vec3 rf = vec3(0.0);
        for (int k = 0; k < 4; k++) rf += texture2D(tReflect, suv + dist + vec2(0.0, float(k) * 0.012 * (1.0 - pud)), mix(2.5, 0.0, pud)).rgb;
        outgoingLight = outgoingLight * mix(1.0, 0.6, pud * uWet) + rf * 0.25 * uWet * mix(0.3, 1.0, pud) * (0.12 + fres);
      }\n#include <opaque_fragment>\ngl_FragColor.rgb = min(gl_FragColor.rgb, vec3(24.0));`);
  };
  const ground = add(new THREE.PlaneGeometry(1680, 1680).rotateX(-Math.PI / 2), groundMat, { layer: 1 });

  // Lane dashes.
  const dashes = [];
  for (let k = 0; k <= N; k++) for (let c = 0; c < N; c++) for (let d = 13; d < 68; d += 7) {
    dashes.push([k * P - HALF, c * P - HALF + d, 0], [c * P - HALF + d, k * P - HALF, 1]);
  }
  const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 3).rotateX(-Math.PI / 2), std({ color: 0x9a9a8c, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), dashes.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(1, 1, 1), V = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  dashes.forEach(([x, z, rot], k) => { M.compose(V.set(x, 0.015, z), Q.setFromAxisAngle(Y, rot ? Math.PI / 2 : 0), S); dash.setMatrixAt(k, M); });
  dash.receiveShadow = true; dash.layers.set(1); scene.add(dash);

  // Street lamps: pole, bulb, light cone and a pool of light on the road, all instanced.
  const poleGeo = (() => {
    const mb = new MB();
    mb.walls(-0.09, 0.09, 0, 7, -0.09, 0.09); mb.walls(0, 3.1, 6.9, 7.02, -0.06, 0.06); mb.top(0, 3.1, 7.02, -0.06, 0.06);
    mb.walls(2.5, 3.3, 6.78, 6.9, -0.2, 0.2);
    return mb.build();
  })();
  const nL = lamps.length;
  const pole = new THREE.InstancedMesh(poleGeo, capHDR(std({ color: 0x23262b, roughness: 0.5, metalness: 0.6 })), nL);
  const bulb = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.06, 0.32), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.2, 2.2) }), nL);
  const cone = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 20, 1, true).translate(0, -0.5, 0), coneMaterial(new THREE.Color(1.0, 0.62, 0.28), 0.085, 1.3), nL);
  cone.layers.set(1); cone.frustumCulled = false; pole.castShadow = true;
  const lampCol = [1.0, 0.6, 0.26];
  lamps.forEach(l => pools.push({ x: l.x + l.dx * 2.9, y: 0.05, z: l.z + l.dz * 2.9, s: 21, c: lampCol, lamp: l }));
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex.glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }), pools.length);
  const C = new THREE.Color();
  pools.forEach((p, k) => { M.compose(V.set(p.x, p.y, p.z), Q.identity(), S.set(p.s, 1, p.s)); pool.setMatrixAt(k, M); pool.setColorAt(k, C.setRGB(p.c[0] * 0.55, p.c[1] * 0.55, p.c[2] * 0.55)); if (p.lamp) p.lamp.pool = k; });
  pool.layers.set(1); pool.frustumCulled = false; pool.renderOrder = 2;
  const Mb = new THREE.Matrix4(), Mc = new THREE.Matrix4(), Qf = new THREE.Quaternion(), AX = new THREE.Vector3();
  function setLamp(l, ang) {
    Q.setFromAxisAngle(Y, Math.atan2(-l.dz, l.dx));
    if (ang > 0) { Qf.setFromAxisAngle(AX.set(l.az, 0, -l.ax), ang); Q.premultiply(Qf); }
    M.compose(V.set(l.x, KERB, l.z), Q, S.set(1, 1, 1)); pole.setMatrixAt(l.idx, M);
    Mb.makeTranslation(2.9, 6.75, 0).premultiply(M); bulb.setMatrixAt(l.idx, Mb);
    if (ang > 0) { Mb.makeScale(0, 0, 0); bulb.setMatrixAt(l.idx, Mb); cone.setMatrixAt(l.idx, Mb); pool.setMatrixAt(l.pool, Mb); }
    else { Mc.compose(V.set(l.x + l.dx * 2.9, 6.85, l.z + l.dz * 2.9), Q.identity(), S.set(6.2, 6.85, 6.2)); cone.setMatrixAt(l.idx, Mc); }
  }
  lamps.forEach(l => setLamp(l, 0));
  scene.add(pole, bulb, cone, pool);
  const falling = [];

  const world = {
    LIM, blocks, lamps, groundMat, ground, cone, signMat,
    blockAt(x, z) { const i = Math.floor((x + HALF) / P), j = Math.floor((z + HALF) / P); return i < 0 || j < 0 || i >= N || j >= N ? null : blocks[i * N + j]; },
    height(x, z) {
      const fx = (x + HALF) / P, fz = (z + HALF) / P, i = Math.floor(fx), j = Math.floor(fz);
      if (i < 0 || j < 0 || i >= N || j >= N) return 0;
      const lx = (fx - i) * P, lz = (fz - j) * P, d = Math.min(lx - RH, P - RH - lx, lz - RH, P - RH - lz);
      if (d <= 0) return 0;
      let h = KERB * Math.min(1, d / 0.45);
      const ms = blocks[i * N + j].mounds;
      for (let k = 0; k < ms.length; k++) { const m = ms[k], e = Math.min((m.hx - Math.abs(x - m.cx)) / m.rx, (m.hz - Math.abs(z - m.cz)) / m.rz); if (e > 0) h += m.H * Math.min(1, e); }
      return h;
    },
    blocked(x, z, margin = 2) { const b = world.blockAt(x, z), c = b && b.col; return !!c && x > c.x0 - margin && x < c.x1 + margin && z > c.z0 - margin && z < c.z1 + margin; },
    // Clear line between two points, sampled every few metres.
    clear(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 5); for (let k = 1; k < n; k++) { const t = k / n; if (world.blocked(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 2.5)) return false; } return true; },
    knockLamp(l, ax, az) { if (!l.alive) return; l.alive = false; l.fall = 0; l.ax = ax; l.az = az; falling.push(l); },
    update(dt) {
      if (!falling.length) return;
      for (let k = falling.length - 1; k >= 0; k--) { const l = falling[k]; l.fall += dt; const a = Math.min(1.5, 0.05 + 5 * l.fall * l.fall); setLamp(l, a); if (a >= 1.5) falling.splice(k, 1); }
      pole.instanceMatrix.needsUpdate = bulb.instanceMatrix.needsUpdate = cone.instanceMatrix.needsUpdate = pool.instanceMatrix.needsUpdate = true;
    },
    reset() {
      falling.length = 0;
      for (const l of lamps) if (!l.alive) { l.alive = true; l.fall = -1; setLamp(l, 0); const p = pools[l.pool]; M.compose(V.set(p.x, p.y, p.z), Q.identity(), S.set(p.s, 1, p.s)); pool.setMatrixAt(l.pool, M); }
      pole.instanceMatrix.needsUpdate = bulb.instanceMatrix.needsUpdate = cone.instanceMatrix.needsUpdate = pool.instanceMatrix.needsUpdate = true;
    },
  };
  return world;
}
