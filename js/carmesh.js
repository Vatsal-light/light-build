// Car visuals: an extruded body with a painted livery, four sprung wheels, lights and beams.
import * as THREE from 'three';
import { coneMaterial, coneGeo, capHDR } from './fx.js';
import { carAtlas, wheelTex } from './textures.js';

const LIVERY = {
  player: { paint: '#e8451a', stripe: '#101012' },
  cruiser: { paint: '#e9ecf0', police: true, num: '27' },
  interceptor: { paint: '#e9ecf0', police: true, num: '09' },
  suv: { paint: '#141c2e', police: true, num: '51' },
  civ0: { paint: '#3d4654' }, civ1: { paint: '#6b1f2a' }, civ2: { paint: '#1f4a3d' }, civ3: { paint: '#8a8d91' }, civ4: { paint: '#c9a227', taxi: true },
};
const cache = {};
let S = null;
function shared(glow) {
  if (S) return S;
  const rim = capHDR(new THREE.MeshStandardMaterial({ map: wheelTex(), roughness: 0.45, metalness: 0.5 }));
  S = {
    wheelGeo: new THREE.CylinderGeometry(0.34, 0.34, 0.26, 20).rotateZ(Math.PI / 2),
    wheelMat: [new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.9 }), rim, rim],
    head: new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7, 6) }),
    off: new THREE.MeshBasicMaterial({ color: 0x050505 }),
    box: new THREE.BoxGeometry(1, 1, 1),
    cone: coneGeo(),
    beam: coneMaterial(new THREE.Color(0.75, 0.85, 1.0), 0.16, 1.6),
    poolGeo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    pool: new THREE.MeshBasicMaterial({ map: glow, color: new THREE.Color(0.26, 0.3, 0.38), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    dark: new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.5 }),
  };
  return S;
}

function bodyGeometry(sx, sy, sz) {
  const pts = [[-2.2, 0.2], [2.2, 0.2], [2.28, 0.45], [2.15, 0.72], [0.95, 0.86], [0.25, 1.36], [-0.95, 1.36], [-1.65, 0.95], [-2.2, 0.9], [-2.27, 0.5]];
  const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y - 0.55) : s.moveTo(x, y - 0.55)); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.69, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelOffset: -0.07, bevelSegments: 2, steps: 1 });
  g.translate(0, 0, -0.845); g.rotateY(-Math.PI / 2);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), u = (z + 2.3) / 4.6;
    if (Math.abs(n.getX(i)) > 0.7) uv.setXY(i, u, 0.5 + Math.min(0.999, Math.max(0.001, (y + 0.55) / 1.5)) * 0.5);
    else uv.setXY(i, u, Math.min(0.999, Math.max(0.001, (x + 0.925) / 1.85)) * 0.5);
    p.setXYZ(i, x * sx, (y + 0.35) * sy - 0.35, z * sz);
  }
  return g;
}

export function buildCar(kind, spec, glow, variant = 0) {
  const sh = shared(glow), key = kind === 'civ' ? 'civ' + (variant % 5) : kind;
  if (!cache[key]) cache[key] = {
    geo: bodyGeometry(spec.sx, spec.sy, spec.sz),
    mat: capHDR(new THREE.MeshPhysicalMaterial({ map: carAtlas(LIVERY[key]), roughness: 0.4, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.18 })),
  };
  const g = new THREE.Group(), c = cache[key], police = !!LIVERY[key].police;
  const body = new THREE.Mesh(c.geo, c.mat); body.castShadow = true; body.receiveShadow = true; g.add(body);
  const wheels = [];
  for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(sh.wheelGeo, sh.wheelMat); w.rotation.order = 'YXZ'; w.castShadow = true; g.add(w); wheels.push(w); }
  const Y = y => (y + 0.35) * spec.sy - 0.35;
  const box = (mat, x, y, z, w, h, d) => { const m = new THREE.Mesh(sh.box, mat); m.position.set(x * spec.sx, Y(y), z * spec.sz); m.scale.set(w, h, d); g.add(m); return m; };
  const tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.08, 0.06) });
  for (const sx of [-1, 1]) { box(sh.head, sx * 0.6, 0.06, 2.19, 0.44, 0.13, 0.1); box(tail, sx * 0.62, 0.2, -2.22, 0.5, 0.11, 0.1); }
  box(tail, 0, 0.2, -2.23, 0.7, 0.04, 0.08);
  const fxn = [];
  // Ground glow in front of the car.
  const pool = new THREE.Mesh(sh.poolGeo, sh.pool); pool.position.set(0, -0.5, 9.5 * spec.sz); pool.scale.set(8, 1, 17); pool.renderOrder = 3; g.add(pool); fxn.push(pool);
  let beams = [];
  if (kind !== 'civ') for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(sh.cone, sh.beam); b.position.set(sx * 0.6 * spec.sx, Y(0.06), 2.25 * spec.sz); b.rotation.x = -Math.PI / 2 + 0.035; b.rotation.z = sx * 0.02; b.scale.set(2.3, 20, 2.3); b.frustumCulled = false; b.renderOrder = 4;
    g.add(b); fxn.push(b); beams.push(b);
  }
  let bar = null;
  if (police) {
    box(sh.dark, 0, 0.84, -0.3, 1.1, 0.05, 0.3);
    bar = [new THREE.MeshBasicMaterial({ color: 0xff0000 }), new THREE.MeshBasicMaterial({ color: 0x0000ff })];
    box(bar[0], 0.3, 0.9, -0.3, 0.46, 0.1, 0.22); box(bar[1], -0.3, 0.9, -0.3, 0.46, 0.1, 0.22);
  }
  for (const o of fxn) o.layers.set(1);
  return { group: g, wheels, tail, bar, pool, beams, police, phase: Math.random() * 10 };
}

// Copy physics state to the meshes. lights=false switches everything off (wrecked car).
export function syncCar(car, time, lights = true) {
  const v = car.veh, m = car.mesh;
  m.group.position.copy(v.pos); m.group.quaternion.copy(v.quat);
  for (let i = 0; i < 4; i++) {
    const w = v.wheels[i], o = m.wheels[i];
    o.position.set(w.lx, 0.12 - (0.45 - w.comp), w.lz);
    o.rotation.y = w.front ? v.steer : 0; o.rotation.x = w.spin;
  }
  const br = v.braking ? 9 : 2.2;
  m.tail.color.setRGB(lights ? br : 0.05, lights ? br * 0.04 : 0, lights ? br * 0.03 : 0);
  m.pool.visible = lights; for (const b of m.beams) b.visible = lights;
  if (m.bar) {
    const ph = ((time * 2.6 + m.phase) % 1), a = lights && (ph < 0.12 || (ph > 0.2 && ph < 0.32)), b = lights && ((ph > 0.5 && ph < 0.62) || (ph > 0.7 && ph < 0.82));
    m.bar[0].color.setRGB(a ? 14 : 0.25, 0.02, 0.02); m.bar[1].color.setRGB(0.02, b ? 2.5 : 0.03, b ? 16 : 0.3);
    m.barState = a ? 1 : b ? 2 : 0;
  }
}
