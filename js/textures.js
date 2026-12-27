// Every texture in the game is painted here on a canvas at load time. No image files.
import * as THREE from 'three';

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function toTex(c, { repeat = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const speckle = (g, r, x, y, w, h, n, a) => { for (let k = 0; k < n; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * a})`; g.fillRect(x + r() * w, y + r() * h, 1 + r() * 3, 1 + r() * 3); } };

// Tileable value noise, 0..1.
export function noiseData(size, seed, cells) {
  const r = rng(seed), out = new Float32Array(size * size);
  let amp = 1, tot = 0;
  for (let o = 0; o < 4; o++) {
    const n = cells << o, g = new Float32Array(n * n);
    for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * n, fy = y / size * n, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
      const a = g[y0 * n + x0], b = g[y0 * n + x1], c = g[y1 * n + x0], d = g[y1 * n + x1];
      out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
export function noiseTexture() {
  const S = 256, n = noiseData(S, 77, 4), c = mk(S, S), g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { const v = n[i] * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  return toTex(c, { srgb: false });
}

// Fine asphalt grain as a normal map.
export function grainNormal() {
  const S = 256, n = noiseData(S, 11, 8), r = rng(5), hgt = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) hgt[i] = n[i] * 0.4 + r() * 0.6;
  const nc = mk(S, S), ng = nc.getContext('2d'), nimg = ng.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, l = hgt[y * S + (x + S - 1) % S], rr = hgt[y * S + (x + 1) % S], u = hgt[((y + S - 1) % S) * S + x], d = hgt[((y + 1) % S) * S + x];
    const nx = (l - rr) * 1.4, ny = (u - d) * 1.4, len = Math.hypot(nx, ny, 1);
    nimg.data[i * 4] = (nx / len * 0.5 + 0.5) * 255; nimg.data[i * 4 + 1] = (ny / len * 0.5 + 0.5) * 255; nimg.data[i * 4 + 2] = (1 / len * 0.5 + 0.5) * 255; nimg.data[i * 4 + 3] = 255;
  }
  ng.putImageData(nimg, 0, 0);
  return toTex(nc, { srgb: false });
}

// London carriageway, 15 m wide by 12 m long per tile: lane lines, double yellows, patches and seams.
export function road() {
  const S = 1024, n = noiseData(256, 21, 6), r = rng(8), c = mk(S, S), g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, v = (0.2 + 0.07 * n[(y >> 2) * 256 + (x >> 2)] + 0.07 * r() * r()) * 255;
    img.data[i * 4] = v * 0.98; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v * 1.04; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const X = d => (d + 7.5) / 15 * S, M = m => m / 12 * S;
  for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.14})`; g.fillRect(r() * S, r() * S, 60 + r() * 200, 40 + r() * 160); }   // patch repairs
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 2;
  for (let k = 0; k < 8; k++) { let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); for (let s = 0; s < 7; s++) { x += (r() - 0.5) * 90; y += (r() - 0.5) * 90; g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,0.16)'; for (const d of [-5.4, -1.85, 1.85, 5.4]) { g.fillRect(X(d - 0.9), 0, M(0.75) * 0.4, S); g.fillRect(X(d + 0.55), 0, M(0.75) * 0.4, S); }   // tyre wear
  const paint = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < w * h / 60; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.5})`; g.fillRect(x + r() * w, y + r() * h, 1 + r() * 4, 1 + r() * 4); } g.globalCompositeOperation = 'source-over'; };
  const base = g.getImageData(0, 0, S, S);   // keep asphalt to refill worn holes
  paint(X(-0.08), 0, X(0.08) - X(-0.08), M(6), '#b4b4aa');                      // centre line: 6 m mark, 6 m gap
  for (const d of [-3.65, 3.65]) for (const m of [0, 6]) paint(X(d - 0.06), M(m), X(0.12) - X(0), M(1.6), '#adada3');
  for (const d of [-7.2, -6.98, 6.98, 7.2]) paint(X(d - 0.05), 0, X(0.1) - X(0), S, '#b08f18');    // double yellow lines
  const worn = g.getImageData(0, 0, S, S);
  for (let i = 3; i < worn.data.length; i += 4) if (worn.data[i] < 255) { const a = worn.data[i] / 255; for (let k = 1; k <= 3; k++) worn.data[i - k] = worn.data[i - k] * a + base.data[i - k] * (1 - a); worn.data[i] = 255; }
  g.putImageData(worn, 0, 0);
  g.fillStyle = '#26282b'; g.beginPath(); g.arc(X(3.2), M(9), M(0.33), 0, 7); g.fill(); g.strokeStyle = '#151617'; g.lineWidth = 3; g.stroke();   // manhole
  return toTex(c);
}

export function paving() {
  const S = 256, r = rng(3), c = mk(S, S), g = c.getContext('2d');
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const v = 118 + r() * 36; g.fillStyle = `rgb(${v | 0},${v * 0.98 | 0},${v * 0.93 | 0})`;
    g.fillRect(x * 64 + (y % 2 ? 32 : 0) - 64, y * 64, 64, 64); g.fillRect(x * 64 + (y % 2 ? 32 : 0), y * 64, 64, 64);
  }
  speckle(g, r, 0, 0, S, S, 6000, 0.08);
  g.strokeStyle = 'rgba(30,28,24,0.7)'; g.lineWidth = 2;
  for (let y = 0; y <= 4; y++) { g.beginPath(); g.moveTo(0, y * 64); g.lineTo(S, y * 64); g.stroke(); for (let x = 0; x <= 5; x++) { const xx = x * 64 + (y % 2 ? 32 : 0) - 64; g.beginPath(); g.moveTo(xx, y * 64); g.lineTo(xx, y * 64 + 64); g.stroke(); } }
  return toTex(c);
}

export function hazard() {
  const S = 256, c = mk(S, S), g = c.getContext('2d');
  g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#e0a814';
  for (let k = -4; k < 8; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64 + 32, 0); g.lineTo(k * 64 + 32 + S, S); g.lineTo(k * 64 + S, S); g.fill(); }
  const r = rng(9); speckle(g, r, 0, 0, S, S, 900, 0.2);
  return toTex(c);
}

export function stone(seed = 4) {
  const S = 256, r = rng(seed), c = mk(S, S), g = c.getContext('2d');
  for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { const v = 150 + r() * 40; g.fillStyle = `rgb(${v | 0},${v * 0.96 | 0},${v * 0.86 | 0})`; g.fillRect(x * 64 + (y % 2 ? 32 : 0), y * 32, 64, 32); }
  speckle(g, r, 0, 0, S, S, 5000, 0.09);
  g.strokeStyle = 'rgba(40,36,28,0.55)'; g.lineWidth = 1.5;
  for (let y = 0; y <= 8; y++) { g.beginPath(); g.moveTo(0, y * 32); g.lineTo(S, y * 32); g.stroke(); for (let x = -1; x < 5; x++) { const xx = x * 64 + (y % 2 ? 32 : 0); g.beginPath(); g.moveTo(xx, y * 32); g.lineTo(xx, y * 32 + 32); g.stroke(); } }
  return toTex(c);
}

export function leaves() {
  const S = 128, r = rng(31), c = mk(S, S), g = c.getContext('2d');
  g.fillStyle = '#27401f'; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 900; k++) { const v = 40 + r() * 70; g.fillStyle = `rgba(${v * 0.6 | 0},${v + 30 | 0},${v * 0.35 | 0},0.8)`; g.beginPath(); g.ellipse(r() * S, r() * S, 2 + r() * 4, 1 + r() * 2.5, r() * 3, 0, 7); g.fill(); }
  return toTex(c);
}

// Scratched, sooty bare metal that shows through where a car has been hit.
export function damageTex() {
  const S = 256, r = rng(66), n = noiseData(S, 5, 6), c = mk(S, S), g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { const soot = n[i] > 0.52 ? 0.25 : 1, v = (60 + r() * 70) * soot; img.data[i * 4] = v * (n[i] < 0.4 ? 1.25 : 1); img.data[i * 4 + 1] = v * 0.95; img.data[i * 4 + 2] = v * 0.9; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  for (let k = 0; k < 160; k++) { g.strokeStyle = `rgba(${r() < 0.6 ? '215,215,220' : '10,10,10'},${0.3 + r() * 0.6})`; g.lineWidth = 0.5 + r() * 1.5; const x = r() * S, y = r() * S, a = (r() - 0.5) * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * (10 + r() * 60), y + Math.sin(a) * (10 + r() * 60)); g.stroke(); }
  return toTex(c);
}

export function glowTex() {
  const S = 128, c = mk(S, S), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return toTex(c, { repeat: false });
}

export function zebra() {
  const c = mk(256, 64), g = c.getContext('2d'); g.clearRect(0, 0, 256, 64);
  const r = rng(12);
  for (let k = 0; k < 12; k++) { g.fillStyle = 'rgba(222,222,214,0.92)'; g.fillRect(8 + k * 20.4, 4, 11, 56); }
  g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.6})`; g.fillRect(r() * 256, r() * 64, 1 + r() * 5, 1 + r() * 3); }
  return toTex(c, { repeat: false });
}

// ---- building fronts -------------------------------------------------------------------------
// Each texture is 512 square. The left 384 px is the street facade; the right column holds the
// side-wall material (top), roof slates (middle), white stucco and awning cloth (bottom).
function bricks(g, r, x, y, w, h, base) {
  g.fillStyle = `rgb(${base[0] * 0.55 | 0},${base[1] * 0.55 | 0},${base[2] * 0.55 | 0})`; g.fillRect(x, y, w, h);
  const bh = 6, bw = 17;
  for (let yy = y; yy < y + h; yy += bh) {
    const off = (((yy - y) / bh) | 0) % 2 ? bw / 2 : 0;
    for (let xx = x - off; xx < x + w; xx += bw) {
      const j = 0.8 + r() * 0.4, x0 = Math.max(x, xx) + 0.6, x1 = Math.min(x + w, xx + bw) - 0.6;
      if (x1 <= x0) continue;
      g.fillStyle = `rgb(${base[0] * j | 0},${base[1] * j * (0.94 + r() * 0.12) | 0},${base[2] * j | 0})`; g.fillRect(x0, yy + 0.6, x1 - x0, Math.min(bh, y + h - yy) - 1.2);
    }
  }
}
const WARM = ['#ffd49a', '#ffc070', '#ffe9c4', '#ffb35c', '#fff3dc'], COOL = ['#d6ecff', '#bfe6ff', '#eef6ff'];
function win(g, e, r, x, y, w, h, lit, o = {}) {
  const frame = o.frame || '#e6e1d6';
  g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x - 4, y - 3, w + 8, h + 9);
  g.fillStyle = frame; g.fillRect(x - 3, y - 3, w + 6, h + 6);
  const gr = g.createLinearGradient(x, y, x + w * 0.4, y + h); gr.addColorStop(0, '#41566b'); gr.addColorStop(0.45, '#17222d'); gr.addColorStop(1, '#2b3b4a');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  if (r() < lit) {
    const col = (o.cool ? COOL : WARM)[Math.floor(r() * (o.cool ? 3 : 5))], br = 0.5 + r() * 0.5;
    e.globalAlpha = br; e.fillStyle = col; e.fillRect(x, y, w, h);
    e.globalAlpha = br * 0.6; e.fillStyle = '#000';
    if (r() < 0.6) { const cw = w * (0.12 + r() * 0.2); e.fillRect(x, y, cw, h); e.fillRect(x + w - cw, y, cw, h); } else e.fillRect(x, y, w, h * (0.2 + r() * 0.4));
    e.globalAlpha = 1;
  }
  for (const ctx of [g, e]) {
    ctx.fillStyle = ctx === g ? frame : '#000';
    if (o.bars !== false) { ctx.fillRect(x, y + h / 2 - 1.5, w, 3); ctx.fillRect(x + w / 2 - 1, y, 2, h); if (o.fine) { ctx.fillRect(x + w / 4 - 0.5, y, 1.5, h); ctx.fillRect(x + w * 0.75 - 0.5, y, 1.5, h); ctx.fillRect(x, y + h / 4, w, 1.5); ctx.fillRect(x, y + h * 0.75, w, 1.5); } }
  }
  g.fillStyle = '#d9d4c8'; g.fillRect(x - 6, y + h + 3, w + 12, 5); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x - 6, y + h + 8, w + 12, 3);
}
function stucco(g, r, x, y, w, h, col = '#d6d1c4') {
  g.fillStyle = col; g.fillRect(x, y, w, h); speckle(g, r, x, y, w, h, w * h / 40, 0.05);
  g.fillStyle = 'rgba(0,0,0,0.13)'; for (let yy = y + 22; yy < y + h; yy += 22) g.fillRect(x, yy, w, 2);
}
function door(g, e, r, x, y, w, h, col) {
  g.fillStyle = '#e6e1d6'; g.fillRect(x - 10, y - 34, w + 20, h + 34);
  g.fillStyle = '#17222d'; g.beginPath(); g.arc(x + w / 2, y - 4, w / 2, Math.PI, 0); g.fill();
  if (r() < 0.6) { e.globalAlpha = 0.7; e.fillStyle = WARM[1]; e.beginPath(); e.arc(x + w / 2, y - 4, w / 2, Math.PI, 0); e.fill(); e.globalAlpha = 1; }
  g.strokeStyle = '#e6e1d6'; g.lineWidth = 2; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + w / 2, y - 4); g.lineTo(x + w / 2 + Math.cos(Math.PI * k / 4) * w / 2, y - 4 - Math.sin(Math.PI * k / 4) * w / 2); g.stroke(); }
  g.fillStyle = col; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.strokeRect(x + 8, y + 8, w - 16, h * 0.4); g.strokeRect(x + 8, y + h * 0.5, w - 16, h * 0.42);
  g.fillStyle = '#c9a53a'; g.beginPath(); g.arc(x + w - 9, y + h * 0.52, 3, 0, 7); g.fill();
  g.fillStyle = '#bdb8ab'; g.fillRect(x - 14, y + h, w + 28, 8);
}
function railings(g, x0, x1, y) { g.fillStyle = '#0c0c0d'; g.fillRect(x0, y, x1 - x0, 3); g.fillRect(x0, y + 44, x1 - x0, 3); for (let x = x0; x < x1; x += 7) g.fillRect(x, y - 6, 2, 56); }
function column(g, r, side, slate = '#3a3d44', awning = '#1d5c3a') {
  // right-hand material column
  if (Array.isArray(side)) bricks(g, r, 384, 0, 128, 256, side); else { g.fillStyle = side; g.fillRect(384, 0, 128, 256); speckle(g, r, 384, 0, 128, 256, 1500, 0.06); }
  g.fillStyle = slate; g.fillRect(384, 256, 128, 192);
  for (let y = 256; y < 448; y += 12) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(384, y, 128, 2); for (let x = 384 + ((y / 12) % 2 ? 9 : 0); x < 512; x += 18) { g.fillStyle = `rgba(255,255,255,${r() * 0.06})`; g.fillRect(x, y + 2, 17, 10); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y, 1, 12); } }
  g.fillStyle = '#d6d1c4'; g.fillRect(384, 448, 64, 64);
  for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#e9e4d6' : awning; g.fillRect(448 + k * 16, 448, 16, 64); }
}
const SHOPS = [['HARGREAVE & SON', '#16382b', '#e8d9a8'], ['CORNER CAFE', '#7a1f1f', '#f3ead8'], ['BRIXWELL BOOKS', '#1c2f52', '#e9dfc0'], ['FISH & CHIPS', '#0f4a5c', '#fff4d2'], ['OFF LICENCE', '#3a2a16', '#f0c040'], ['LAUNDERETTE', '#255e8a', '#ffffff']];
export function facade(style, seed) {
  const r = rng(seed * 131 + 7), c = mk(512, 512), g = c.getContext('2d'), ec = mk(512, 512), e = ec.getContext('2d');
  e.fillStyle = '#000'; e.fillRect(0, 0, 512, 512);
  const W = 384, doors = ['#101113', '#7c1717', '#14283f', '#173a25', '#3d2a52'];
  if (style === 'terrace' || style === 'georgian') {
    const geo = style === 'georgian', brick = geo ? [112, 86, 62] : [156, 128, 88], floors = geo ? 4 : 3, gh = geo ? 140 : 178, top = 22;
    bricks(g, r, 0, 0, W, 512 - gh, brick); stucco(g, r, 0, 512 - gh, W, gh);
    stucco(g, r, 0, 0, W, top, '#dcd7ca'); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, top, W, 4);
    g.fillStyle = '#dcd7ca'; g.fillRect(0, 512 - gh - 8, W, 10);
    const fh = (512 - gh - top) / (floors - 1), cols = geo ? 3 : 2;
    for (let f = 0; f < floors - 1; f++) for (let k = 0; k < cols; k++) {
      const ww = geo ? 62 : 84, hh = fh * (f === floors - 2 ? 0.66 : 0.56), x = (W / cols) * (k + 0.5) - ww / 2, y = top + f * fh + fh * 0.2;
      win(g, e, r, x, y, ww, hh, 0.5, { fine: geo });
      if (geo && f === floors - 2) railings(g, x - 10, x + ww + 10, y + hh - 34);
    }
    const dx = geo ? W / 2 - 34 : (seed % 2 ? 40 : W - 110), dw = 68, dh = gh - 52;
    door(g, e, r, dx, 512 - dh - 10, dw, dh, doors[seed % doors.length]);
    const wx = geo ? null : (seed % 2 ? 190 : 40);
    if (wx !== null) win(g, e, r, wx, 512 - gh + 34, 130, gh - 86, 0.55);
    else { win(g, e, r, 26, 512 - gh + 30, 70, gh - 78, 0.5, { fine: true }); win(g, e, r, W - 96, 512 - gh + 30, 70, gh - 78, 0.5, { fine: true }); }
    railings(g, 0, dx - 14, 512 - 52); railings(g, dx + dw + 14, W, 512 - 52);
    column(g, r, brick);
  } else if (style === 'shop') {
    const [name, col, ink] = SHOPS[seed % SHOPS.length], brick = seed % 2 ? [138, 62, 44] : [150, 124, 86], sy = 330;
    bricks(g, r, 0, 0, W, sy, brick); stucco(g, r, 0, 0, W, 20, '#dcd7ca');
    for (let f = 0; f < 2; f++) for (let k = 0; k < 2; k++) win(g, e, r, 54 + k * 190, 44 + f * 150, 86, 98, 0.5);
    g.fillStyle = col; g.fillRect(0, sy, W, 182);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, sy + 44, W, 4);
    g.fillStyle = ink; g.font = 'bold 27px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, W / 2, sy + 24);
    e.globalAlpha = 0.35; e.fillStyle = ink; e.font = g.font; e.textAlign = 'center'; e.textBaseline = 'middle'; e.fillText(name, W / 2, sy + 24); e.globalAlpha = 1;
    const pane = (x, w) => {
      const gr = g.createLinearGradient(x, sy + 56, x + w, 500); gr.addColorStop(0, '#4b6075'); gr.addColorStop(0.5, '#1b2732'); gr.addColorStop(1, '#33475a');
      g.fillStyle = gr; g.fillRect(x, sy + 56, w, 112);
      for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(${200 + r() * 55 | 0},${140 + r() * 80 | 0},${60 + r() * 90 | 0},0.5)`; g.fillRect(x + 6 + r() * (w - 26), sy + 120 + r() * 30, 10 + r() * 14, 12 + r() * 16); }
      e.fillStyle = WARM[Math.floor(r() * 5)]; e.globalAlpha = 0.6; e.fillRect(x, sy + 56, w, 112); e.globalAlpha = 0.35; e.fillStyle = '#000'; for (let k = 0; k < 6; k++) e.fillRect(x + r() * w * 0.8, sy + 110 + r() * 30, 12 + r() * 20, 30); e.globalAlpha = 1;
    };
    pane(14, 236); pane(274, 96);
    g.fillStyle = col; g.fillRect(264, sy + 56, 8, 126); g.fillRect(274, sy + 96, 96, 4);
    column(g, r, brick, '#3a3d44', col);
  } else if (style === 'mansion') {
    const brick = [128, 52, 38];
    bricks(g, r, 0, 0, W, 512, brick); stucco(g, r, 0, 0, W, 16, '#dcd7ca');
    for (let f = 0; f < 5; f++) {
      g.fillStyle = '#d6d0c2'; g.fillRect(0, 16 + f * 99 + 92, W, 7);
      for (let k = 0; k < 3; k++) { const x = 34 + k * 124, y = 16 + f * 99 + 20; g.fillStyle = '#d6d0c2'; g.beginPath(); g.arc(x + 34, y, 38, Math.PI, 0); g.fill(); win(g, e, r, x, y, 68, 60, 0.5); }
    }
    door(g, e, r, W / 2 - 30, 512 - 80, 60, 72, '#101113');
    column(g, r, brick);
  } else {
    // office and the plain backdrop tower: a regular grid of glazing
    const office = style === 'office', cols = office ? 8 : 6, rows = office ? 10 : 12;
    g.fillStyle = office ? '#2a3138' : '#6f6c66'; g.fillRect(0, 0, W, 512); speckle(g, r, 0, 0, W, 512, 3000, 0.05);
    const cw = W / cols, ch = 512 / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const px = x * cw + (office ? 2 : 9), py = y * ch + (office ? 3 : 10), w = cw - (office ? 4 : 18), h = ch - (office ? 12 : 22);
      const gr = g.createLinearGradient(px, py, px + w, py + h); gr.addColorStop(0, office ? '#5d7890' : '#3c4a58'); gr.addColorStop(1, office ? '#22303d' : '#141c24');
      g.fillStyle = gr; g.fillRect(px, py, w, h);
      if (r() < (office ? 0.38 : 0.3)) { e.globalAlpha = 0.4 + r() * 0.6; e.fillStyle = (office ? COOL : WARM)[Math.floor(r() * 3)]; e.fillRect(px, py, w, h); e.globalAlpha = 1; }
    }
    column(g, r, office ? '#2a3138' : '#6f6c66', '#2b2d31');
  }
  return { map: toTex(c, { repeat: false }), emissiveMap: toTex(ec, { repeat: false }) };
}

// Clock face for the tower landmark.
export function clockFace() {
  const S = 256, c = mk(S, S), g = c.getContext('2d');
  g.fillStyle = '#b9a56a'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#f4efdc'; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.fill(); g.strokeStyle = '#1b1b1b'; g.lineWidth = 8; g.stroke();
  g.lineWidth = 5; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.beginPath(); g.moveTo(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82); g.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100); g.stroke(); }
  g.lineWidth = 7; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + 46, 128 - 30); g.stroke(); g.lineWidth = 5; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 - 12, 128 - 84); g.stroke();
  return toTex(c, { repeat: false });
}
