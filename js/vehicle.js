// Rigid-body vehicle with per-wheel raycast suspension and a slip-angle tyre model.
// Local axes: +Z forward, +Y up, +X left. No rendering code in this file.
import * as THREE from 'three';

export const G = 12;            // gravity, slightly above real for a tighter feel
const R = 0.34;                 // wheel radius
const L0 = 0.45;                // suspension rest length
const MAXC = 0.32;              // maximum compression before the bump stop
const ATT = 0.12;               // suspension mount height above the centre of mass
const STATIC = 0.12;            // compression at rest

export const SPECS = {
  player:      { mass: 1350, maxF: 11500, power: 250e3, drag: 0.78, grip: 1.16, brake: 15000, dmg: 1.25, sx: 1, sy: 1, sz: 1 },
  cruiser:     { mass: 1500, maxF: 11000, power: 235e3, drag: 0.80, grip: 1.08, brake: 15000, dmg: 1.7, sx: 1, sy: 1, sz: 1 },
  interceptor: { mass: 1300, maxF: 12500, power: 290e3, drag: 0.74, grip: 1.17, brake: 15000, dmg: 2.0, sx: 0.98, sy: 0.94, sz: 1 },
  suv:         { mass: 2300, maxF: 16500, power: 330e3, drag: 1.05, grip: 1.02, brake: 22000, dmg: 1.1, sx: 1.07, sy: 1.22, sz: 1.04 },
  civ:         { mass: 1300, maxF: 6000,  power: 80e3,  drag: 0.85, grip: 1.0,  brake: 12000, dmg: 2.0, sx: 1, sy: 1.04, sz: 0.97 },
};

const fwd = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3();
const F = new THREE.Vector3(), T = new THREE.Vector3();
const A = new THREE.Vector3(), rv = new THREE.Vector3(), pv = new THREE.Vector3();
const wf = new THREE.Vector3(), ws = new THREE.Vector3(), fv = new THREE.Vector3(), ap = new THREE.Vector3();
const qi = new THREE.Quaternion(), dq = new THREE.Quaternion();
const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3(), t4 = new THREE.Vector3();
const J = new THREE.Vector3(), nrm = new THREE.Vector3(), cp = new THREE.Vector3();
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class Vehicle {
  constructor(spec) {
    this.spec = spec;
    this.m = spec.mass;
    this.hw = 0.925 * spec.sx;
    this.hl = 2.25 * spec.sz;
    const w = this.hw * 2, l = this.hl * 2, h = 1.25;
    this.I = new THREE.Vector3((this.m / 12) * (h * h + l * l), (this.m / 12) * (w * w + l * l), (this.m / 12) * (w * w + h * h) * 1.6);
    this.K = (this.m * G) / 4 / STATIC;
    const crit = 2 * Math.sqrt(this.K * this.m / 4);
    this.CB = crit * 0.28; this.CR = crit * 0.46;
    this.KARB = this.K * 0.45;
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3(); this.ang = new THREE.Vector3();
    this.steer = 0;
    this.wheels = [0, 1, 2, 3].map(i => ({
      lx: (i % 2 ? -1 : 1) * 0.86 * spec.sx, lz: (i < 2 ? 1 : -1) * 1.35 * spec.sz, front: i < 2,
      comp: STATIC, load: 0, contact: false, spin: 0, skid: 0, cp: new THREE.Vector3(), vl: 0,
    }));
    this.input = { throttle: 0, brake: 0, steer: 0, hand: false };
    this.health = 100; this.boost = 1; this.wallDmg = 1;
    this.speed = 0; this.fwdSpeed = 0; this.grounded = 0; this.braking = false;
    this.events = []; this.scrape = 0; this.flipT = 0;
  }

  place(x, y, z, yaw) {
    this.pos.set(x, y, z); this.quat.setFromAxisAngle(t1.set(0, 1, 0), yaw);
    this.vel.set(0, 0, 0); this.ang.set(0, 0, 0); this.steer = 0; this.flipT = 0;
    for (const w of this.wheels) { w.comp = STATIC; w.skid = 0; }
  }
  get yaw() { fwd.set(0, 0, 1).applyQuaternion(this.quat); return Math.atan2(fwd.x, fwd.z); }
  forward(out) { return out.set(0, 0, 1).applyQuaternion(this.quat); }

  step(dt, gh) {
    const { pos, quat, vel, ang, m } = this, s = this.spec, inp = this.input;
    fwd.set(0, 0, 1).applyQuaternion(quat); up.set(0, 1, 0).applyQuaternion(quat); side.set(1, 0, 0).applyQuaternion(quat);
    F.set(0, -m * G, 0); T.set(0, 0, 0);
    const vf = vel.dot(fwd), spd = vel.length();
    this.fwdSpeed = vf; this.speed = spd;

    // Pedals: the brake key reverses once the car has stopped.
    let drive = 0, brake = 0;
    if (inp.throttle > 0) { if (vf < -1.5) brake = inp.throttle; else drive = inp.throttle; }
    if (inp.brake > 0) { if (vf > 1.5 || inp.throttle > 0) brake = Math.max(brake, inp.brake); else drive = -inp.brake; }
    this.braking = brake > 0.05 || inp.hand;
    let driveF = 0;
    if (drive > 0) driveF = drive * Math.min(s.maxF, s.power / Math.max(Math.abs(vf), 4)) * this.boost;
    else if (drive < 0) driveF = vf > -13 ? drive * s.maxF * 0.55 : 0;

    const maxSt = 0.62 / (1 + Math.pow(spd / 15, 1.25));
    const target = clamp(inp.steer, -1, 1) * maxSt, rate = 2.4 * dt;
    this.steer += clamp(target - this.steer, -rate, rate);

    // Suspension: one ray per wheel, spring plus two-way damper plus bump stop.
    let grounded = 0;
    for (const w of this.wheels) {
      A.copy(pos).addScaledVector(side, w.lx).addScaledVector(up, ATT).addScaledVector(fwd, w.lz);
      w.contact = false; w.load = 0;
      if (up.y > 0.25) {
        const ground = gh(A.x, A.z), t = (A.y - ground) / up.y;
        if (t < L0 + R) {
          let comp = L0 + R - t, bump = 0;
          if (comp > MAXC) { bump = (comp - MAXC) * this.K * 7; comp = MAXC; }
          rv.subVectors(A, pos); pv.crossVectors(ang, rv).add(vel);
          const rateC = -pv.dot(up);
          const Fs = clamp(this.K * comp + (rateC > 0 ? this.CB : this.CR) * rateC + bump, 0, m * G * 3.5);
          w.comp = comp; w.load = Fs; w.contact = true; grounded++;
          w.cp.copy(A).addScaledVector(up, -t);
        }
      }
      if (!w.contact) w.comp = Math.max(0, w.comp - 2.5 * dt);
    }
    this.grounded = grounded;
    // Anti-roll bars couple the two wheels of each axle.
    for (let a = 0; a < 4; a += 2) {
      const l = this.wheels[a], r = this.wheels[a + 1], d = (l.comp - r.comp) * this.KARB;
      if (l.contact) l.load = Math.max(0, l.load + d);
      if (r.contact) r.load = Math.max(0, r.load - d);
    }

    // Tyres: lateral force from slip angle, longitudinal from engine and brakes, limited by a friction circle.
    const cs = Math.cos(this.steer), sn = Math.sin(this.steer);
    for (const w of this.wheels) {
      if (!w.contact) { w.skid = Math.max(0, w.skid - 4 * dt); w.spin += (w.vl / R) * dt; continue; }
      rv.subVectors(w.cp, pos);
      F.y += w.load; T.x += -rv.z * w.load; T.z += rv.x * w.load;   // r x (0,load,0)
      if (w.front) wf.copy(fwd).multiplyScalar(cs).addScaledVector(side, sn); else wf.copy(fwd);
      wf.y = 0; const fl = wf.length(); if (fl < 0.1) continue; wf.multiplyScalar(1 / fl);
      ws.set(wf.z, 0, -wf.x);
      pv.crossVectors(ang, rv).add(vel);
      const vl = pv.dot(wf), vs = pv.dot(ws), N = w.load, mu = s.grip * (w.front ? 1 : 1.1);
      const locked = inp.hand && !w.front;
      const alpha = Math.atan2(vs, Math.max(Math.abs(vl), 3));
      let fy = -mu * N * Math.sin(1.5 * Math.atan(9 * alpha)) * (locked ? 0.5 : 1);
      const cap = Math.abs(vl) * (m / 4) / dt;
      let fx = 0;
      if (locked) fx = -Math.sign(vl) * Math.min(mu * N * 0.9, cap);
      else {
        if (!w.front) fx += driveF / 2;
        if (brake > 0) fx -= Math.sign(vl) * Math.min(brake * s.brake * (w.front ? 0.32 : 0.18), cap);
        else if (drive === 0 && Math.abs(vl) < 0.6) fx -= vl * (m / 4) / dt * 0.15;
      }
      const lim = mu * N;
      // Traction control: drive force only uses the grip that cornering leaves over.
      if (!locked && fx > 0) fx = Math.min(fx, Math.sqrt(Math.max(lim * lim - fy * fy * 0.9, lim * lim * 0.08)));
      const mag = Math.hypot(fx, fy);
      if (mag > lim && mag > 0) { const k = lim / mag; fx *= k; fy *= k; }
      const sliding = (Math.abs(alpha) > 0.27 && pv.length() > 5) || (locked && Math.abs(vl) > 2) || (mag > lim * 1.02 && pv.length() > 3 && Math.abs(fx) > lim * 0.6);
      w.skid = clamp(w.skid + (sliding ? 8 : -5) * dt, 0, 1);
      w.vl = locked ? 0 : vl + (sliding && drive > 0 && !w.front ? 6 : 0);
      w.spin += (w.vl / R) * dt;
      fv.copy(wf).multiplyScalar(fx).addScaledVector(ws, fy);
      // Apply tyre force part way up toward the centre of mass to keep body roll believable.
      ap.copy(w.cp); ap.y += (pos.y - w.cp.y) * 0.55;
      rv.subVectors(ap, pos);
      F.add(fv); T.add(t1.crossVectors(rv, fv));
    }

    // Body corners against the ground (bottoming out, landing on the roof).
    this.scrape = 0;
    for (let i = 0; i < 8; i++) {
      const lx = (i & 1 ? -1 : 1) * this.hw, lz = (i & 2 ? -1 : 1) * this.hl, ly = i & 4 ? 0.8 * s.sy : -0.33;
      A.copy(pos).addScaledVector(side, lx).addScaledVector(up, ly).addScaledVector(fwd, lz);
      const pen = gh(A.x, A.z) - A.y;
      if (pen <= 0) continue;
      rv.subVectors(A, pos); pv.crossVectors(ang, rv).add(vel);
      const fn = Math.max(0, m * 110 * pen - m * 5 * pv.y);
      fv.set(0, fn, 0);
      const vh = Math.hypot(pv.x, pv.z);
      if (vh > 0.05) { const ff = Math.min(0.55 * fn, vh * (m / 8) / dt) / vh; fv.x = -pv.x * ff; fv.z = -pv.z * ff; }
      if (vh > 4) { this.scrape = vh; cp.copy(A); }
      F.add(fv); T.add(t1.crossVectors(rv, fv));
    }
    if (this.scrape > 0) this.events.push({ x: cp.x, y: cp.y + 0.05, z: cp.z, dv: 0, scrape: this.scrape });

    // Aerodynamic drag, rolling resistance and a little downforce.
    F.addScaledVector(vel, -(s.drag * spd + 35));
    if (grounded > 1) F.addScaledVector(up, -0.7 * spd * spd);

    vel.addScaledVector(F, dt / m);
    qi.copy(quat).invert();
    T.applyQuaternion(qi); T.x /= this.I.x; T.y /= this.I.y; T.z /= this.I.z; T.applyQuaternion(quat);
    ang.addScaledVector(T, dt);
    ang.multiplyScalar(1 - 0.5 * dt);
    const al = ang.length(); if (al > 10) ang.multiplyScalar(10 / al);
    const vlim = vel.length(); if (vlim > 110) vel.multiplyScalar(110 / vlim);
    pos.addScaledVector(vel, dt);
    dq.set(ang.x * dt * 0.5, ang.y * dt * 0.5, ang.z * dt * 0.5, 0).multiply(quat);
    quat.x += dq.x; quat.y += dq.y; quat.z += dq.z; quat.w += dq.w; quat.normalize();
    if (!(pos.x === pos.x) || !(quat.w === quat.w)) this.place(0, 2, 0, 0);

    // Put the car back on its wheels if it has been upside down for a while.
    if (up.y < 0.3 && spd < 6) { this.flipT += dt; if (this.flipT > 2.2) { const y = this.yaw; this.place(pos.x, pos.y + 1.0, pos.z, y); } }
    else this.flipT = 0;
  }

  invI(v) { qi.copy(this.quat).invert(); v.applyQuaternion(qi); v.x /= this.I.x; v.y /= this.I.y; v.z /= this.I.z; return v.applyQuaternion(this.quat); }
  pointVel(p, out) { return out.subVectors(p, this.pos).cross(t4.copy(this.ang).negate()).add(this.vel); }   // ang x r

  // Impulse response against immovable geometry. Returns the speed change.
  hitStatic(p, n, depth, e = 0.18, mu = 0.3) {
    this.pos.addScaledVector(n, depth);
    const r = t1.subVectors(p, this.pos);
    const vp = t2.crossVectors(this.ang, r).add(this.vel), vn = vp.dot(n);
    if (vn >= 0) return 0;
    const k = 1 / this.m + n.dot(t3.crossVectors(this.invI(t3.crossVectors(r, n)), r));
    const j = -(1 + e) * vn / k;
    J.copy(n).multiplyScalar(j);
    const vt = t3.copy(vp).addScaledVector(n, -vn), tl = vt.length();
    if (tl > 1e-3) {
      vt.multiplyScalar(1 / tl);
      const td = vt.clone();
      const kt = 1 / this.m + td.dot(t4.crossVectors(this.invI(t4.crossVectors(r, td)), r));
      J.addScaledVector(td, -Math.min(mu * j, tl / kt));
    }
    r.subVectors(p, this.pos);
    this.vel.addScaledVector(J, 1 / this.m);
    this.ang.add(this.invI(t3.crossVectors(r, J)));
    const dv = j / this.m;
    this.damage(dv * this.wallDmg);
    if (dv > 0.6) this.events.push({ x: p.x, y: p.y, z: p.z, dv });
    return dv;
  }
  damage(dv) { if (dv > 2.5) this.health = Math.max(0, this.health - (dv - 2.5) * this.spec.dmg); }

  // Buildings, the outer wall and street lamps.
  collideWorld(world) {
    const { pos } = this;
    fwd.set(0, 0, 1).applyQuaternion(this.quat); fwd.y = 0; fwd.normalize();
    side.set(fwd.z, 0, -fwd.x);
    const fx = fwd.x, fz = fwd.z, sx = side.x, sz = side.z, hw = this.hw, hl = this.hl, LIM = world.LIM;
    for (let i = 0; i < 6; i++) {
      const cx = i < 4 ? (i & 1 ? -hw : hw) : 0, cz = i < 4 ? (i & 2 ? -hl : hl) : (i === 4 ? hl : -hl);
      cp.set(pos.x + sx * cx + fx * cz, pos.y - 0.1, pos.z + sz * cx + fz * cz);
      if (cp.x > LIM) this.hitStatic(cp, nrm.set(-1, 0, 0), cp.x - LIM);
      else if (cp.x < -LIM) this.hitStatic(cp, nrm.set(1, 0, 0), -LIM - cp.x);
      if (cp.z > LIM) this.hitStatic(cp, nrm.set(0, 0, -1), cp.z - LIM);
      else if (cp.z < -LIM) this.hitStatic(cp, nrm.set(0, 0, 1), -LIM - cp.z);
      const b = world.blockAt(cp.x, cp.z), c = b && b.col;
      if (c && cp.x > c.x0 && cp.x < c.x1 && cp.z > c.z0 && cp.z < c.z1) {
        const dl = cp.x - c.x0, dr = c.x1 - cp.x, dn = cp.z - c.z0, df = c.z1 - cp.z, mn = Math.min(dl, dr, dn, df);
        if (mn === dl) nrm.set(-1, 0, 0); else if (mn === dr) nrm.set(1, 0, 0); else if (mn === dn) nrm.set(0, 0, -1); else nrm.set(0, 0, 1);
        this.hitStatic(cp, nrm, mn);
      }
    }
    const b = world.blockAt(pos.x, pos.z);
    if (!b) return;
    if (b.col) {
      const c = b.col;
      for (let i = 0; i < 4; i++) {
        const X = i & 1 ? c.x1 : c.x0, Z = i & 2 ? c.z1 : c.z0, dx = X - pos.x, dz = Z - pos.z;
        const lx = dx * sx + dz * sz, lz = dx * fx + dz * fz;
        if (Math.abs(lx) < hw && Math.abs(lz) < hl) {
          const px = hw - Math.abs(lx), pz = hl - Math.abs(lz);
          if (px < pz) nrm.set(sx, 0, sz).multiplyScalar(-Math.sign(lx)); else nrm.set(fx, 0, fz).multiplyScalar(-Math.sign(lz));
          this.hitStatic(cp.set(X, pos.y - 0.1, Z), nrm, Math.min(px, pz));
        }
      }
    }
    for (const lamp of b.lamps) {
      if (!lamp.alive) continue;
      const dx = lamp.x - pos.x, dz = lamp.z - pos.z;
      const lx = dx * sx + dz * sz, lz = dx * fx + dz * fz;
      if (Math.abs(lx) < hw + 0.15 && Math.abs(lz) < hl + 0.15) {
        const sp = Math.hypot(this.vel.x, this.vel.z);
        if (sp > 5) {
          world.knockLamp(lamp, this.vel.x / sp, this.vel.z / sp);
          this.vel.multiplyScalar(0.93); this.damage(3.5);
          this.events.push({ x: lamp.x, y: 0.8, z: lamp.z, dv: 5, lamp: true });
        } else {
          const px = hw + 0.15 - Math.abs(lx), pz = hl + 0.15 - Math.abs(lz);
          if (px < pz) nrm.set(sx, 0, sz).multiplyScalar(-Math.sign(lx)); else nrm.set(fx, 0, fz).multiplyScalar(-Math.sign(lz));
          this.hitStatic(cp.set(lamp.x, pos.y - 0.1, lamp.z), nrm, Math.min(px, pz));
        }
      }
    }
  }
}

// Car against car: each car is three circles along its length. Returns the closing speed change, or 0.
const ca = new THREE.Vector3(), cb = new THREE.Vector3(), fa = new THREE.Vector3(), fb = new THREE.Vector3();
const ra = new THREE.Vector3(), rb = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3(), n2 = new THREE.Vector3(), pc = new THREE.Vector3();
export function collideCars(a, b) {
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
  if (dx * dx + dz * dz > 42 || Math.abs(b.pos.y - a.pos.y) > 1.8) return 0;
  fa.set(0, 0, 1).applyQuaternion(a.quat); fb.set(0, 0, 1).applyQuaternion(b.quat);
  const rad = 0.93;
  let best = 0, bi = 0, bj = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const x = (b.pos.x + fb.x * j * 1.35 * b.spec.sz) - (a.pos.x + fa.x * i * 1.35 * a.spec.sz);
    const z = (b.pos.z + fb.z * j * 1.35 * b.spec.sz) - (a.pos.z + fa.z * i * 1.35 * a.spec.sz);
    const d = 2 * rad - Math.hypot(x, z);
    if (d > best) { best = d; bi = i; bj = j; }
  }
  if (best <= 0) return 0;
  ca.copy(a.pos).addScaledVector(fa, bi * 1.35 * a.spec.sz); cb.copy(b.pos).addScaledVector(fb, bj * 1.35 * b.spec.sz);
  n2.set(cb.x - ca.x, 0, cb.z - ca.z); const d = n2.length(); if (d < 1e-4) n2.set(1, 0, 0); else n2.multiplyScalar(1 / d);
  pc.copy(ca).addScaledVector(n2, rad - best / 2); pc.y = (a.pos.y + b.pos.y) / 2 - 0.05;
  const wa = b.m / (a.m + b.m);
  a.pos.addScaledVector(n2, -best * wa); b.pos.addScaledVector(n2, best * (1 - wa));
  ra.subVectors(pc, a.pos); rb.subVectors(pc, b.pos);
  va.crossVectors(a.ang, ra).add(a.vel); vb.crossVectors(b.ang, rb).add(b.vel);
  const rel = vb.sub(va), vn = rel.dot(n2);
  if (vn >= 0) return 0;
  const k = 1 / a.m + 1 / b.m
    + n2.dot(t1.crossVectors(a.invI(t1.crossVectors(ra, n2)), ra))
    + n2.dot(t2.crossVectors(b.invI(t2.crossVectors(rb, n2)), rb));
  const j = -(1 + 0.25) * vn / k;
  J.copy(n2).multiplyScalar(j);
  const vt = t3.copy(rel).addScaledVector(n2, -vn), tl = vt.length();
  if (tl > 1e-3) J.addScaledVector(vt, -Math.min(0.25 * j, tl / k) / tl);
  a.vel.addScaledVector(J, -1 / a.m); b.vel.addScaledVector(J, 1 / b.m);
  a.ang.sub(a.invI(t1.crossVectors(ra, J))); b.ang.add(b.invI(t2.crossVectors(rb, J)));
  const dva = j / a.m, dvb = j / b.m;
  a.damage(dva); b.damage(dvb);
  if (dva > 0.6 || dvb > 0.6) a.events.push({ x: pc.x, y: pc.y, z: pc.z, dv: Math.max(dva, dvb), car: true });
  return Math.max(dva, dvb);
}
