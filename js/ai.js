// Drivers: pursuit cars that hunt the player through the street grid, and slow civilian traffic.
import * as THREE from 'three';
import { N, P, HALF, RH } from './world.js';

const f = new THREE.Vector3();
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const nodeX = i => i * P - HALF;

// Steer and pedal toward a point. Reverses out when stuck against something.
export function driveTo(veh, tx, tz, vDes, dt, st) {
  veh.forward(f);
  const dx = tx - veh.pos.x, dz = tz - veh.pos.z;
  const ang = Math.atan2(dx * f.z - dz * f.x, dx * f.x + dz * f.z), inp = veh.input, sp = veh.speed;
  inp.hand = false;
  if (st.rev > 0) { st.rev -= dt; inp.throttle = 0; inp.brake = 1; inp.steer = st.revSteer; return ang; }
  inp.steer = clamp(ang * 2.2, -1, 1);
  let v = vDes; if (Math.abs(ang) > 0.55) v = Math.min(v, 13);
  if (sp < v) { inp.throttle = 1; inp.brake = 0; } else if (sp > v + 2) { inp.throttle = 0; inp.brake = sp > v + 7 ? 1 : 0.45; } else { inp.throttle = 0.25; inp.brake = 0; }
  if (Math.abs(ang) > 1.15 && sp > 9 && veh.fwdSpeed > 0) inp.hand = true;
  if (sp < 1.5 && inp.throttle > 0.5) { st.stuck += dt; if (st.stuck > 1.0) { st.stuck = 0; st.rev = 1.25; st.revSteer = ang > 0 ? -1 : 1; } }
  else st.stuck = Math.max(0, st.stuck - dt);
  return ang;
}

// Pick the intersection to head for next when there is no straight line to the goal.
function nextNode(x, z, hx, hz, gi, gj, out) {
  const u = (x + HALF) / P, v = (z + HALF) / P, ri = Math.round(u), rj = Math.round(v);
  const onV = Math.abs(u - ri) * P < RH + 1, onH = Math.abs(v - rj) * P < RH + 1;
  let c;
  if (onV && onH) c = [[ri + 1, rj], [ri - 1, rj], [ri, rj + 1], [ri, rj - 1]];
  else if (onV) c = [[ri, Math.floor(v)], [ri, Math.floor(v) + 1]];
  else if (onH) c = [[Math.floor(u), rj], [Math.floor(u) + 1, rj]];
  else c = [[Math.floor(u), Math.floor(v)], [Math.floor(u) + 1, Math.floor(v)], [Math.floor(u), Math.floor(v) + 1], [Math.floor(u) + 1, Math.floor(v) + 1]];
  let best = 1e9;
  for (const [i, j] of c) {
    if (i < 0 || j < 0 || i > N || j > N) continue;
    const nx = nodeX(i), nz = nodeX(j), dx = nx - x, dz = nz - z;
    const cost = Math.hypot(dx, dz) + (Math.abs(i - gi) + Math.abs(j - gj)) * P + (dx * hx + dz * hz < 0 ? 22 : 0);
    if (cost < best) { best = cost; out.x = nx; out.z = nz; out.i = i; out.j = j; }
  }
  return out;
}

const SLOTS = [-1, 1, 0, -1.7, 1.7, 0.4, -0.4];
const nd = { x: 0, z: 0, i: 0, j: 0 };
export class Cop {
  constructor(car, type, idx) { this.car = car; this.type = type; this.idx = idx; this.st = { stuck: 0, rev: 0, revSteer: 0 }; this.wreck = 0; this.base = 1; this.sees = false; this.dist = 999; car.veh.wallDmg = 0.35; }
  update(dt, p, world) {
    const v = this.car.veh, inp = v.input;
    const dx = p.pos.x - v.pos.x, dz = p.pos.z - v.pos.z, dist = this.dist = Math.hypot(dx, dz);
    if (this.wreck > 0) { inp.throttle = 0; inp.brake = 0; inp.steer = 0; inp.hand = true; return; }
    v.boost = this.base * (1 + clamp((dist - 30) / 90, 0, 0.75));
    const lead = Math.min(1.0, dist / 45);
    let ax = p.pos.x + p.vel.x * lead, az = p.pos.z + p.vel.z * lead, vDes = 90;
    if (dist < 45) { p.forward(f); const s = SLOTS[this.idx % SLOTS.length] * 2.2; ax += f.z * s; az -= f.x * s; }
    let tx, tz;
    this.sees = world.clear(v.pos.x, v.pos.z, p.pos.x, p.pos.z);
    if (world.clear(v.pos.x, v.pos.z, ax, az)) { tx = ax; tz = az; }
    else if (this.sees) { tx = p.pos.x; tz = p.pos.z; }
    else {
      v.forward(f);
      const gi = Math.round((p.pos.x + HALF) / P), gj = Math.round((p.pos.z + HALF) / P);
      nextNode(v.pos.x, v.pos.z, f.x, f.z, gi, gj, nd);
      tx = nd.x; tz = nd.z;
      // Slow for the junction if the route turns there.
      const lx = tx - v.pos.x, lz = tz - v.pos.z, ll = Math.hypot(lx, lz) || 1, ox = nodeX(gi) - tx, oz = nodeX(gj) - tz, ol = Math.hypot(ox, oz);
      if (ol > 1 && (lx * ox + lz * oz) / (ll * ol) < 0.8) vDes = 15 + Math.sqrt(2 * 10 * Math.max(0, ll - 8));
    }
    driveTo(v, tx, tz, vDes, dt, this.st);
  }
}

export class Traffic {
  constructor(car) { this.car = car; this.st = { stuck: 0, rev: 0, revSteer: 0 }; this.ni = 0; this.nj = 0; this.pi = 0; this.pj = 0; this.missT = 0; }
  // Start on the lane between two neighbouring junctions.
  spawn(i, j, r) {
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => i + a >= 0 && i + a <= N && j + b >= 0 && j + b <= N);
    const [a, b] = opts[Math.floor(r() * opts.length)];
    this.pi = i; this.pj = j; this.ni = i + a; this.nj = j + b;
    const t = 0.3 + r() * 0.4;
    this.car.veh.place(nodeX(i) + a * P * t + b * 4.2, 0.8, nodeX(j) + b * P * t - a * 4.2, Math.atan2(a, b));
    this.car.veh.health = 100;
  }
  update(dt, r) {
    const v = this.car.veh, dx = this.ni - this.pi, dz = this.nj - this.pj;
    const tx = nodeX(this.ni) + dz * 4.2 - dx * 6, tz = nodeX(this.nj) - dx * 4.2 - dz * 6;
    if (Math.hypot(tx - v.pos.x, tz - v.pos.z) < 9) {
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => !(a === -dx && b === -dz) && this.ni + a >= 0 && this.ni + a <= N && this.nj + b >= 0 && this.nj + b <= N);
      const [a, b] = opts[Math.floor(r() * opts.length)];
      this.pi = this.ni; this.pj = this.nj; this.ni += a; this.nj += b;
    }
    driveTo(v, tx, tz, 11, dt, this.st);
    this.missT = Math.max(0, this.missT - dt);
  }
}
