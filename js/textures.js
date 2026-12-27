// Every texture in the game is painted here on a canvas at load time. No image files.
import * as THREE from 'three';

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function toTex(c, { repeat = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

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

export function asphalt() {
  const S = 512, n = noiseData(S, 11, 8), r = rng(5);
  const c = mk(S, S), g = c.getContext('2d'), img = g.createImageData(S, S), hgt = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const grain = r(), v = (0.13 + 0.07 * n[i] + 0.07 * grain * grain) * 255;
    hgt[i] = n[i] * 0.5 + grain * 0.5;
    img.data[i * 4] = v * 0.96; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v * 1.07; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.2;
  for (let k = 0; k < 14; k++) {
    let x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 9; s++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  const nc = mk(S, S), ng = nc.getContext('2d'), nimg = ng.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, l = hgt[y * S + (x + S - 1) % S], rr = hgt[y * S + (x + 1) % S], u = hgt[((y + S - 1) % S) * S + x], d = hgt[((y + 1) % S) * S + x];
    let nx = (l - rr) * 1.6, ny = (u - d) * 1.6, nz = 1; const len = Math.hypot(nx, ny, nz);
    nimg.data[i * 4] = (nx / len * 0.5 + 0.5) * 255; nimg.data[i * 4 + 1] = (ny / len * 0.5 + 0.5) * 255; nimg.data[i * 4 + 2] = (nz / len * 0.5 + 0.5) * 255; nimg.data[i * 4 + 3] = 255;
  }
  ng.putImageData(nimg, 0, 0);
  return { map: toTex(c), normalMap: toTex(nc, { srgb: false }) };
}

// Building facade: an 8 by 8 grid of windows, with a matching emissive map for the lit ones.
export function facade(seed, style) {
  const S = 512, r = rng(seed), c = mk(S, S), g = c.getContext('2d'), e = mk(S, S), eg = e.getContext('2d');
  g.fillStyle = style ? '#241d1b' : '#1c1f25'; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.05})`; g.fillRect(r() * S, r() * S, 2 + r() * 5, 1 + r() * 3); }
  eg.fillStyle = '#000'; eg.fillRect(0, 0, S, S);
  const warm = ['#ffd49a', '#ffc070', '#ffe9c4', '#ffb35c'], cool = ['#bfe6ff', '#8fe9ff', '#d9f2ff', '#c9a6ff'];
  for (let row = 0; row < 8; row++) {
    const rowLit = style ? 0.3 : (r() < 0.35 ? 0.75 : 0.12);
    for (let col = 0; col < 8; col++) {
      const x = col * 64 + (style ? 16 : 5), y = row * 64 + 11, w = style ? 32 : 54, h = 40;
      g.fillStyle = '#0a0d11'; g.fillRect(x - 2, y - 2, w + 4, h + 4);
      if (r() < rowLit) {
        const col2 = (r() < 0.7 ? warm : cool)[Math.floor(r() * 4)], br = 0.45 + r() * 0.55;
        for (const ctx of [g, eg]) {
          ctx.globalAlpha = br; ctx.fillStyle = col2; ctx.fillRect(x, y, w, h);
          ctx.globalAlpha = br * 0.55; ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h * (0.15 + r() * 0.5));
          if (r() < 0.4) { ctx.fillRect(x + w * r() * 0.7, y + h * 0.5, w * 0.2, h * 0.5); }
          ctx.globalAlpha = 1;
        }
      } else {
        const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, '#111a26'); gr.addColorStop(1, '#070a0f');
        g.fillStyle = gr; g.fillRect(x, y, w, h);
      }
      if (!style) { g.fillStyle = '#0a0d11'; g.fillRect(x + w / 2 - 1, y, 2, h); }
    }
  }
  return { map: toTex(c), emissiveMap: toTex(e) };
}

export function sidewalk() {
  const S = 256, r = rng(3), c = mk(S, S), g = c.getContext('2d');
  g.fillStyle = '#3d3f44'; g.fillRect(0, 0, S, S);
  for (let k = 0; k < 5000; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${r() * 0.07})`; g.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3); }
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 2;
  for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, S); g.moveTo(0, k * 64); g.lineTo(S, k * 64); g.stroke(); }
  return toTex(c);
}

export function hazard() {
  const S = 256, c = mk(S, S), g = c.getContext('2d');
  g.fillStyle = '#17181a'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#d9a514';
  for (let k = -4; k < 8; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64 + 32, 0); g.lineTo(k * 64 + 32 + S, S); g.lineTo(k * 64 + S, S); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,0.25)'; const r = rng(9); for (let k = 0; k < 900; k++) g.fillRect(r() * S, r() * S, 2 + r() * 8, 1 + r() * 2);
  return toTex(c);
}

// Car livery atlas. Top half is the side view (front on the right), bottom half is the view from above.
export function carAtlas(o) {
  const c = mk(1024, 512), g = c.getContext('2d'), L = 4.6, H = 1.5;
  const X = z => (z + L / 2) / L * 1024, Y = h => 256 - h / H * 256;
  g.fillStyle = o.paint; g.fillRect(0, 0, 1024, 512);
  const sheen = g.createLinearGradient(0, 0, 0, 256); sheen.addColorStop(0, 'rgba(255,255,255,0.10)'); sheen.addColorStop(0.6, 'rgba(0,0,0,0)'); sheen.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = sheen; g.fillRect(0, 0, 1024, 256);
  if (o.police) {
    g.fillStyle = '#0c1424'; g.fillRect(0, 0, X(-1.0), 256); g.fillRect(X(1.0), 0, 1024, 256);
    for (let k = 0; k < 14; k++) { g.fillStyle = k % 2 ? '#e8d21c' : '#1a4fd6'; g.fillRect(X(-2.1) + k * (X(2.1) - X(-2.1)) / 14, Y(0.72), (X(2.1) - X(-2.1)) / 14, Y(0.5) - Y(0.72)); }
  } else if (o.stripe) { g.fillStyle = o.stripe; g.fillRect(0, Y(0.66), 1024, 7); g.fillRect(0, Y(0.60), 1024, 3); }
  if (o.taxi) { for (let k = 0; k < 24; k++) { g.fillStyle = k % 2 ? '#111' : '#eee'; g.fillRect(X(-1.4) + k * 26, Y(0.82) + (k % 2) * 0, 26, 9); } }
  // side glass
  g.fillStyle = '#04070b'; g.beginPath(); g.moveTo(X(0.86), Y(0.9)); g.lineTo(X(0.24), Y(1.31)); g.lineTo(X(-0.92), Y(1.31)); g.lineTo(X(-1.52), Y(0.94)); g.closePath(); g.fill();
  const gl = g.createLinearGradient(0, Y(1.31), 0, Y(0.9)); gl.addColorStop(0, 'rgba(120,170,220,0.22)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gl; g.beginPath(); g.moveTo(X(0.86), Y(0.9)); g.lineTo(X(0.24), Y(1.31)); g.lineTo(X(-0.92), Y(1.31)); g.lineTo(X(-1.52), Y(0.94)); g.closePath(); g.fill();
  g.fillStyle = o.police ? '#0c1424' : o.paint; g.fillRect(X(-0.36), Y(1.32), 14, Y(0.9) - Y(1.32));
  g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2;
  for (const z of [0.92, -0.3, -1.3]) { g.beginPath(); g.moveTo(X(z), Y(0.9)); g.lineTo(X(z), Y(0.3)); g.stroke(); }
  g.fillStyle = '#060606'; g.fillRect(0, Y(0.3), 1024, 60);
  for (const z of [1.35, -1.35]) { g.beginPath(); g.arc(X(z), Y(0.34), 0.43 / L * 1024, 0, 7); g.fill(); }
  // top view
  g.fillStyle = o.police ? '#e9ecf0' : o.paint; g.fillRect(0, 256, 1024, 256);
  if (o.police) { g.fillStyle = '#0c1424'; g.fillRect(0, 256, X(-1.0), 256); g.fillRect(X(1.0), 256, 1024, 256); }
  if (o.stripe && !o.police) { g.fillStyle = o.stripe; g.fillRect(0, 384 - 26, 1024, 16); g.fillRect(0, 384 + 10, 1024, 16); }
  g.fillStyle = '#04070b'; g.fillRect(X(0.2), 256 + 18, X(0.97) - X(0.2), 220); g.fillRect(X(-1.68), 256 + 18, X(-0.93) - X(-1.68), 220);
  g.fillStyle = 'rgba(120,170,220,0.16)'; g.fillRect(X(0.55), 256 + 18, X(0.97) - X(0.55), 220);
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.strokeRect(X(1.0), 256 + 26, X(2.1) - X(1.0), 204);
  if (o.police) { g.fillStyle = '#0c1424'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.save(); g.translate(X(-0.36), 384); g.rotate(-Math.PI / 2); g.fillText(o.num || '27', 0, 18); g.restore(); }
  const t = toTex(c, { repeat: false }); return t;
}

export function wheelTex() {
  const S = 128, c = mk(S, S), g = c.getContext('2d');
  g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#8d9299'; g.beginPath(); g.arc(64, 64, 40, 0, 7); g.fill();
  g.fillStyle = '#0b0b0c';
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; g.beginPath(); g.arc(64 + Math.cos(a) * 24, 64 + Math.sin(a) * 24, 10, 0, 7); g.fill(); }
  g.fillStyle = '#3a3d42'; g.beginPath(); g.arc(64, 64, 8, 0, 7); g.fill();
  return toTex(c, { repeat: false });
}

export const SIGNS = [
  ['NOODLES', '#ff3d81'], ['HOTEL KAIRO', '#35e0ff'], ['OPEN 24H', '#ffb02e'], ['BAR', '#ff3d81'],
  ['ARCADE', '#b56bff'], ['PHARMACY', '#3dffa2'], ['SYNTH CLUB', '#35e0ff'], ['RAMEN', '#ffb02e'],
];
export function signAtlas() {
  const c = mk(512, 1024), g = c.getContext('2d');
  g.fillStyle = '#020203'; g.fillRect(0, 0, 512, 1024);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  SIGNS.forEach(([txt, col], k) => {
    const y = k * 128;
    g.strokeStyle = col; g.lineWidth = 5; g.shadowColor = col; g.shadowBlur = 18; g.strokeRect(12, y + 12, 488, 104);
    g.font = `bold ${txt.length > 8 ? 58 : 76}px "Arial Narrow", Arial, sans-serif`;
    g.fillStyle = col; g.fillText(txt, 256, y + 68); g.shadowBlur = 6; g.fillStyle = '#fff'; g.globalAlpha = 0.55; g.fillText(txt, 256, y + 68); g.globalAlpha = 1; g.shadowBlur = 0;
  });
  return toTex(c, { repeat: false });
}

export function glowTex() {
  const S = 128, c = mk(S, S), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return toTex(c, { repeat: false });
}
