// Rigid-body vehicle with per-wheel raycast suspension and a slip-angle tyre model.
// Local axes: +Z forward, +Y up, +X left. No rendering code in this file.
import * as THREE from 'three';

export const G = 12;            // gravity, slightly above real for a tighter feel
const L0 = 0.45;                // suspension rest length
const MAXC = 0.32;              // maximum compression before the bump stop
const STATIC = 0.12;            // compression at rest

const car = { R: 0.34, com: 0.55, hw: 0.925, hl: 2.25, wx: 0.86, wz: 1.35, height: 1.42, circ: [-1.35, 0, 1.35], cr: 0.93 };
export const SPECS = {
  player:  { ...car, body: 'sport',  mass: 1350, maxF: 11500, power: 250e3, drag: 0.78, grip: 1.22, brake: 15000, dmg: 1.0, height: 1.27 },
  cruiser: { ...car, body: 'saloon', mass: 1500, maxF: 11000, power: 235e3, drag: 0.80, grip: 1.10, brake: 15000, dmg: 1.6 },
  suv:     { ...car, body: 'suv',    mass: 2200, maxF: 16000, power: 320e3, drag: 1.00, grip: 1.04, brake: 22000, dmg: 1.1, height: 1.7, com: 0.62, hw: 0.97, wx: 0.9 },
  civ:     { ...car, body: 'saloon', mass: 1300, maxF: 6000,  power: 80e3,  drag: 0.85, grip: 1.0,  brake: 12000, dmg: 2.2 },
  hatch:   { ...car, body: 'hatch',  mass: 1150, maxF: 5500,  power: 70e3,  drag: 0.85, grip: 1.0,  brake: 12000, dmg: 2.4, hl: 2.0, wz: 1.25, circ: [-1.1, 0, 1.1] },
  cab:     { ...car, body: 'cab',    mass: 1900, maxF: 7000,  power: 90e3,  drag: 1.0,  grip: 1.0,  brake: 15000, dmg: 1.8, height: 1.8, com: 0.6 },
  van:     { ...car, body: 'van',    mass: 2300, maxF: 8000,  power: 100e3, drag: 1.3,  grip: 0.98, brake: 18000, dmg: 1.5, hw: 1.0, hl: 2.6, wx: 0.93, wz: 1.65, height: 2.25, com: 0.7, circ: [-1.7, 0, 1.7], cr: 1.0 },
  bus:     { body: 'bus', R: 0.5, com: 1.0, hw: 1.27, hl: 5.3, wx: 1.08, wz: 3.1, height: 4.35, circ: [-4.1, -2.05, 0, 2.05, 4.1], cr: 1.27, mass: 11000, maxF: 30000, power: 200e3, drag: 3, grip: 0.95, brake: 90000, dmg: 0.3 },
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
    this.m = spec.mass; this.hw = spec.hw; this.hl = spec.hl; this.R = spec.R;
    this.att = spec.R + (L0 - STATIC) - spec.com;
    const w = this.hw * 2, l = this.hl * 2, h = Math.min(spec.height, 2.2);
    this.I = new THREE.Vector3((this.m / 12) * (h * h + l * l), (this.m / 12) * (w * w + l * l), (this.m / 12) * (w * w + h * h) * 1.6);
    this.K = (this.m * G) / 4 / STATIC;
    const crit = 2 * Math.sqrt(this.K * this.m / 4);
    this.CB = crit * 0.28; this.CR = crit * 0.46; this.KARB = this.K * 0.45;
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion();
    this.vel = new THREE.Vector3(); this.ang = new THREE.Vector3();
    this.steer = 0;
    this.wheels = [0, 1, 2, 3].map(i => ({
      lx: (i % 2 ? -1 : 1) * spec.wx, lz: (i < 2 ? 1 : -1) * spec.wz, front: i < 2,
      comp: STATIC, load: 0, contact: false, spin: 0, skid: 0, cp: new THREE.Vector3(), vl: 0, off: false,
    }));
    this.input = { throttle: 0, brake: 0, steer: 0, hand: false };
    this.health = 100; this.boost = 1; this.wallDmg = 1; this.gripK = 1;
    this.speed = 0; this.fwdSpeed = 0; this.grounded = 0; this.braking = false;
    this.events = []; this.scrape = 0; this.flipT = 0;
    this.parked = false; this.asleep = false; this.sleepT = 0;
  }

  place(x, y, z, yaw) {
    this.pos.set(x, y, z); this.quat.setFromAxisAngle(t1.set(0, 1, 0), yaw);
    this.vel.set(0, 0, 0); this.ang.set(0, 0, 0); this.steer = 0; this.flipT = 0; this.asleep = false; this.sleepT = 0;
    for (const w of this.wheels) { w.comp = STATIC; w.skid = 0; w.off = false; }
    this.events.length = 0;
  }
  get yaw() { fwd.set(0, 0, 1).applyQuaternion(this.quat); return Math.atan2(fwd.x, fwd.z); }
  forward(out) { return out.set(0, 0, 1).applyQuaternion(this.quat); }
  wake() { this.asleep = false; this.sleepT = 0; }

  step(dt, gh) {
    if (this.asleep) return;
    const { pos, quat, vel, ang, m, R } = this, s = this.spec, inp = this.input;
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
      A.copy(pos).addScaledVector(side, w.lx).addScaledVector(up, this.att).addScaledVector(fwd, w.lz);
      w.contact = false; w.load = 0;
      if (!w.off && up.y > 0.25) {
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
      const vl = pv.dot(wf), vs = pv.dot(ws), N = w.load, mu = s.grip * (w.front ? 1 : 1.1) * this.gripK;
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

    // Body corners against the ground (bottoming out, a lost wheel, landing on the roof).
    this.scrape = 0;
    const yLo = -(s.com - 0.22), yHi = s.height - s.com;
    for (let i = 0; i < 8; i++) {
      const lx = (i & 1 ? -1 : 1) * this.hw, lz = (i & 2 ? -1 : 1) * this.hl, ly = i & 4 ? yHi : yLo;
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
    if (up.y < 0.3 && spd < 6 && this.health > 0) {
      this.flipT += dt;
      if (this.flipT > 2.2) { const off = this.wheels.map(w => w.off); this.place(pos.x, pos.y + 1.0, pos.z, this.yaw); this.wheels.forEach((w, i) => { w.off = off[i]; }); }
    } else this.flipT = 0;
    // Parked cars go to sleep once they have settled.
    if (this.parked && spd < 0.15 && al < 0.1) { this.sleepT += dt; if (this.sleepT > 0.8) this.asleep = true; } else this.sleepT = 0;
  }

  invI(v) { qi.copy(this.quat).invert(); v.applyQuaternion(qi); v.x /= this.I.x; v.y /= this.I.y; v.z /= this.I.z; return v.applyQuaternion(this.quat); }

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
    if (dv > 0.6) this.events.push({ x: p.x, y: p.y, z: p.z, dv, nx: n.x, nz: n.z });
    return dv;
  }
  damage(dv) { if (dv > 2.5) this.health = Math.max(0, this.health - (dv - 2.5) * this.spec.dmg); }

  // Building line on both sides of the road, plus solid street furniture.
  collideWorld(world) {
    if (this.asleep) return;
    const { pos } = this;
    fwd.set(0, 0, 1).applyQuaternion(this.quat); fwd.y = 0; fwd.normalize();
    side.set(fwd.z, 0, -fwd.x);
    const fx = fwd.x, fz = fwd.z, sx = side.x, sz = side.z, hw = this.hw, hl = this.hl, WALL = world.WALL;
    for (let i = 0; i < 6; i++) {
      const cx = i < 4 ? (i & 1 ? -hw : hw) : 0, cz = i < 4 ? (i & 2 ? -hl : hl) : (i === 4 ? hl : -hl);
      cp.set(pos.x + sx * cx + fx * cz, pos.y - 0.1, pos.z + sz * cx + fz * cz);
      const d = cp.x - world.cx(cp.z);
      if (Math.abs(d) > WALL) {
        const s = world.slope(cp.z), sg = Math.sign(d), il = 1 / Math.hypot(1, s);
        this.hitStatic(cp, nrm.set(-sg * il, 0, sg * s * il), (Math.abs(d) - WALL) * il);
      }
    }
    const obbs = world.obbsNear(pos.z);
    for (let k = 0; k < obbs.length; k++) {
      const o = obbs[k], ox = o.x - pos.x, oz = o.z - pos.z, rr = o.r + hl + 0.5;
      if (ox * ox + oz * oz > rr * rr || pos.y - 0.45 > o.h) continue;
      // car corners inside the box
      for (let i = 0; i < 6; i++) {
        const cx = i < 4 ? (i & 1 ? -hw : hw) : 0, cz = i < 4 ? (i & 2 ? -hl : hl) : (i === 4 ? hl : -hl);
        const px = pos.x + sx * cx + fx * cz, pz = pos.z + sz * cx + fz * cz, dx = px - o.x, dz = pz - o.z;
        const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
        if (Math.abs(lx) < o.hx && Math.abs(lz) < o.hz) {
          const ex = o.hx - Math.abs(lx), ez = o.hz - Math.abs(lz);
          if (ex < ez) nrm.set(o.c, 0, -o.s).multiplyScalar(Math.sign(lx)); else nrm.set(o.s, 0, o.c).multiplyScalar(Math.sign(lz));
          this.hitStatic(cp.set(px, pos.y - 0.1, pz), nrm, Math.min(ex, ez));
        }
      }
      // box corners inside the car
      for (let i = 0; i < 4; i++) {
        const bx = (i & 1 ? -o.hx : o.hx), bz = (i & 2 ? -o.hz : o.hz);
        const X = o.x + bx * o.c + bz * o.s, Z = o.z - bx * o.s + bz * o.c, dx = X - pos.x, dz = Z - pos.z;
        const lx = dx * sx + dz * sz, lz = dx * fx + dz * fz;
        if (Math.abs(lx) < hw && Math.abs(lz) < hl) {
          const ex = hw - Math.abs(lx), ez = hl - Math.abs(lz);
          if (ex < ez) nrm.set(sx, 0, sz).multiplyScalar(-Math.sign(lx)); else nrm.set(fx, 0, fz).multiplyScalar(-Math.sign(lz));
          this.hitStatic(cp.set(X, pos.y - 0.1, Z), nrm, Math.min(ex, ez));
        }
      }
    }
  }
}

// Vehicle against vehicle: each one is a row of circles along its length. Returns the speed change, or 0.
const ca = new THREE.Vector3(), cb = new THREE.Vector3(), fa = new THREE.Vector3(), fb = new THREE.Vector3();
const ra = new THREE.Vector3(), rb = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3(), n2 = new THREE.Vector3(), pc = new THREE.Vector3();
export function collideCars(a, b) {
  if (a.asleep && b.asleep) return 0;
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, reach = a.hl + b.hl + 1.5;
  if (dx * dx + dz * dz > reach * reach || Math.abs(b.pos.y - a.pos.y) > 2.2) return 0;
  fa.set(0, 0, 1).applyQuaternion(a.quat); fb.set(0, 0, 1).applyQuaternion(b.quat);
  const CA = a.spec.circ, CB = b.spec.circ, rsum = a.spec.cr + b.spec.cr;
  let best = 0, bi = 0, bj = 0;
  for (let i = 0; i < CA.length; i++) for (let j = 0; j < CB.length; j++) {
    const x = (b.pos.x + fb.x * CB[j]) - (a.pos.x + fa.x * CA[i]), z = (b.pos.z + fb.z * CB[j]) - (a.pos.z + fa.z * CA[i]);
    const d = rsum - Math.hypot(x, z);
    if (d > best) { best = d; bi = CA[i]; bj = CB[j]; }
  }
  if (best <= 0) return 0;
  a.wake(); b.wake();
  ca.copy(a.pos).addScaledVector(fa, bi); cb.copy(b.pos).addScaledVector(fb, bj);
  n2.set(cb.x - ca.x, 0, cb.z - ca.z); const d = n2.length(); if (d < 1e-4) n2.set(1, 0, 0); else n2.multiplyScalar(1 / d);
  pc.copy(ca).addScaledVector(n2, a.spec.cr - best / 2); pc.y = Math.min(a.pos.y, b.pos.y) - 0.05;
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
  if (dva > 0.6 || dvb > 0.6) {
    a.events.push({ x: pc.x, y: pc.y, z: pc.z, dv: dva, nx: -n2.x, nz: -n2.z, car: true, loud: Math.max(dva, dvb) });
    b.events.push({ x: pc.x, y: pc.y, z: pc.z, dv: dvb, nx: n2.x, nz: n2.z, car: true, quiet: true });
  }
  return Math.max(dva, dvb);
}
