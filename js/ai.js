// Drivers: lane-keeping traffic, pursuit cars, and an autopilot used for the attract screen.
import * as THREE from 'three';
import { cx, slope, CL, RH } from './world.js';

const fwd = new THREE.Vector3();
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// Steer and pedal toward a point at a wanted speed. st holds the stuck timers.
export function driveTo(veh, tx, tz, vDes, st, dt) {
  veh.forward(fwd);
  const dx = tx - veh.pos.x, dz = tz - veh.pos.z;
  const lz = dx * fwd.x + dz * fwd.z, lx = dx * fwd.z - dz * fwd.x;     // local forward and left
  const ang = Math.atan2(lx, lz), inp = veh.input, v = veh.fwdSpeed;
  if (st.rev > 0) { st.rev -= dt; inp.throttle = 0; inp.brake = 0.8; inp.steer = clamp(-ang * 2, -1, 1); inp.hand = false; return; }
  inp.steer = clamp(ang * 2.6, -1, 1); inp.hand = false;
  const dv = vDes - v;
  inp.throttle = clamp(dv * 0.5, 0, 1) * (Math.abs(ang) > 0.9 ? 0.5 : 1);
  inp.brake = dv < -1.5 ? clamp(-dv * 0.25, 0, 1) : 0;
  if (vDes < 0.5 && Math.abs(v) < 1.5) { inp.brake = 0; inp.throttle = 0; inp.hand = true; }
  if (vDes > 3 && veh.speed < 1.2) { st.stuck = (st.stuck || 0) + dt; if (st.stuck > 1.3) { st.stuck = 0; st.rev = 1.1; } } else st.stuck = 0;
}

// Everything solid between two points along the road, as {z, d, hw, len, vz}.
const pool = []; let used = 0;
const item = (z, d, hw, len, vz) => { const o = pool[used] || (pool[used] = {}); used++; o.z = z; o.d = d; o.hw = hw; o.len = len; o.vz = vz; return o; };
export function hazards(env, z0, z1, self, out) {
  out.length = 0; used = 0;
  for (let i = Math.floor(z0 / CL); i <= Math.floor(z1 / CL); i++) {
    const ch = env.world.chunkAt(i * CL + 1); if (!ch) continue;
    for (const o of ch.obbs) if (o.z > z0 && o.z < z1) out.push(item(o.z, o.x - cx(o.z), o.r * 0.6, o.r, 0));
    for (const k of ch.knocks) if (!k.state && k.slow >= 0.04 && k.z > z0 && k.z < z1) { const d = k.x - cx(k.z); if (Math.abs(d) < RH + 0.5) out.push(item(k.z, d, k.r + 0.15, 0.5, 0)); }
  }
  for (const e of env.cars) { const v = e.veh; if (v === self || !e.active || v.pos.z < z0 || v.pos.z > z1) continue; out.push(item(v.pos.z, v.pos.x - cx(v.pos.z), v.hw + 0.1, v.hl, v.vel.z)); }
  return out;
}
export const resetPool = () => { used = 0; };

// Pick the lateral offset closest to wantD that is clear for the next `look` metres. s is +1 travelling up the road, -1 down.
const CAND = [0, -5.9, -4.2, -2.6, -1, 1, 2.6, 4.2, 5.9];
export function chooseD(haz, z, vs, curD, wantD, look, s = 1, margin = 1.25) {
  let best = wantD, bc = 1e9; const T = look / Math.max(vs, 6);
  for (let i = 0; i < CAND.length; i++) {
    const c = i ? CAND[i] : clamp(wantD, -6.2, 6.2);
    let cost = Math.abs(c - wantD) * 0.5 + Math.abs(c - curD) * 0.3;
    for (let k = 0; k < haz.length; k++) {
      const h = haz[k], dz = (h.z - z) * s - h.len; if (dz < -h.len * 2 - 2) continue;
      if (Math.abs(c - h.d) > h.hw + margin) continue;
      const closing = vs - h.vz * s; if (closing < 0.5) continue;
      const t = Math.max(dz, 0) / closing; if (t > T) continue;
      cost += 12 + 40 * (1 - t / T);
    }
    if (cost < bc) { bc = cost; best = c; }
  }
  return best;
}

const hz = [];
export class Traffic {
  constructor(veh, car, kind) { this.veh = veh; this.car = car; this.kind = kind; this.active = false; this.st = {}; this.d = 0; this.s = 1; this.v = 12; this.kin = true; this.t = Math.random(); this.blocked = false; this.wreck = false; this.missT = 0; }
  spawn(z, d, s, v, parked) {
    const veh = this.veh; this.d = d; this.s = s; this.v = v; this.active = true; this.kin = !parked; this.wreck = false; this.blocked = false; this.st = {}; this.missT = 0;
    veh.health = 100; veh.parked = !!parked; veh.place(cx(z) + d, veh.spec.com + 0.02, z, Math.atan(slope(z)) + (s < 0 ? Math.PI : 0));
    if (!parked) veh.vel.set(slope(z) * v * s, 0, v * s);
    veh.input.throttle = veh.input.brake = veh.input.steer = 0; veh.input.hand = !!parked;
  }
  // Far from the action, traffic just glides along its lane without physics.
  glide(dt) {
    const veh = this.veh, z = veh.pos.z + this.s * this.v * dt, sl = slope(z);
    veh.pos.set(cx(z) + this.d, veh.spec.com, z); veh.quat.setFromAxisAngle(fwd.set(0, 1, 0), Math.atan(sl) + (this.s < 0 ? Math.PI : 0));
    veh.vel.set(sl * this.v * this.s, 0, this.v * this.s); veh.ang.set(0, 0, 0);
    for (const w of veh.wheels) { w.spin += this.v / veh.R * dt; w.comp = 0.12; }
    veh.speed = veh.fwdSpeed = this.v; veh.braking = false;
  }
  update(dt, env) {
    const veh = this.veh;
    if (veh.parked || this.wreck) return;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.2; const z = veh.pos.z, s = this.s, reach = 10 + veh.speed * 1.3;
      hazards(env, s > 0 ? z : z - reach, s > 0 ? z + reach : z, veh, hz);
      this.blocked = false;
      for (const h of hz) { const dz = (h.z - z) * s - h.len - veh.hl; if (dz > -1 && dz < reach && Math.abs(h.d - this.d) < h.hw + 1.1 && veh.speed - h.vz * s > 0.3) this.blocked = true; }
    }
    const look = Math.max(8, veh.speed * 0.8), tz = veh.pos.z + this.s * look;
    driveTo(veh, cx(tz) + this.d, tz, this.blocked ? 0 : this.v, this.st, dt);
  }
}

export class Cop {
  constructor(veh, car, slot) { this.veh = veh; this.car = car; this.slot = slot; this.active = false; this.st = {}; this.t = Math.random() * 0.15; this.d = 0; this.respawn = 0; this.dead = false; this.lunge = false; this.lt = 5; veh.wallDmg = 0.35; }
  spawn(z, d) {
    const veh = this.veh; this.active = true; this.dead = false; this.st = {}; this.d = d; this.lunge = false; this.lt = 4 + Math.random() * 3;
    veh.health = 100; veh.place(cx(z) + d, veh.spec.com + 0.02, z, Math.atan(slope(z)));
  }
  update(dt, env, heat) {
    const veh = this.veh, pl = env.player, rel = veh.pos.z - pl.pos.z, ps = Math.max(pl.vel.z, 0), pd = pl.pos.x - cx(pl.pos.z), cur = veh.pos.x - cx(veh.pos.z);
    let want, vDes, direct = false;
    // Shadow the player from a few lengths back, then lunge in to ram. Lunges come more often as the heat rises.
    this.lt -= dt; if (this.lt <= 0) { this.lunge = !this.lunge; this.lt = this.lunge ? 2.6 : Math.max(2.5, 9 - heat * 1.3) * (0.7 + Math.random() * 0.6); }
    if (rel < -7 && !this.lunge && ps > 12) { want = pd + this.slot; vDes = ps + clamp((-13 - rel) * 0.9, -6, 22); }
    else if (rel < -7) { want = pd + (rel < -22 ? this.slot * 0.6 : this.slot * 0.25); vDes = ps + clamp(-rel * 0.45, 5, 24); direct = rel > -16; }
    else if (rel < 5) { want = pd; vDes = ps + 1.5; direct = true; }
    else { want = pd; vDes = Math.max(ps - 5 - rel * 0.35, ps < 6 ? 0 : 7); }
    vDes = Math.min(vDes, 40 + heat * 3.5);
    veh.boost = 1 + clamp(-rel / 45, 0, 1) * (0.9 + heat * 0.12);
    veh.gripK = 1 + clamp(-rel / 60, 0, 0.25);
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.14; const look = 14 + veh.speed * 1.1;
      hazards(env, veh.pos.z - 4, veh.pos.z + look + 6, veh, hz);
      // the player is the target, not something to avoid, once close
      if (direct) for (let k = hz.length - 1; k >= 0; k--) if (Math.abs(hz[k].z - pl.pos.z) < 0.01) hz.splice(k, 1);
      this.d = chooseD(hz, veh.pos.z, Math.max(veh.speed, 8), cur, want, look);
    }
    let tx, tz;
    if (direct && Math.abs(this.d - clamp(want, -6.2, 6.2)) < 0.01) { tx = pl.pos.x + pl.vel.x * 0.3; tz = pl.pos.z + pl.vel.z * 0.3; if (tz < veh.pos.z + 4) { tz = veh.pos.z + 8; tx = cx(tz) + pd; } }
    else { tz = veh.pos.z + Math.max(9, veh.speed * 0.55); tx = cx(tz) + this.d; }
    driveTo(veh, tx, tz, vDes, this.st, dt);
  }
}

// Autopilot for the attract screen and for testing: holds speed and weaves around whatever is ahead.
export class Auto {
  constructor() { this.t = 0; this.d = 3.6; this.st = {}; }
  update(dt, env, veh, vDes) {
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.1; const look = 22 + veh.speed * 1.5;
      hazards(env, veh.pos.z - 3, veh.pos.z + look + 8, veh, hz);
      this.d = chooseD(hz, veh.pos.z, Math.max(veh.speed, 8), veh.pos.x - cx(veh.pos.z), this.d, look, 1, 1.5);
    }
    const tz = veh.pos.z + Math.max(10, veh.speed * 0.6);
    driveTo(veh, cx(tz) + this.d, tz, vDes, this.st, dt);
  }
}
