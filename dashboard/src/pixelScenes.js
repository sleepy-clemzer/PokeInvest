// Paysages de région en pixel art façon Game Boy Advance, dessinés pixel par pixel dans un tampon 480 × 64
// puis agrandis sans lissage (image-rendering: pixelated). Dessins originaux, version jour et nuit.

export const SW = 480;
export const SH = 64;

/* ---------- Outils de dessin ---------- */

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

function makeCanvas() {
  const buf = new Array(SW * SH).fill(null); // [r,g,b,keep]
  const set = (x, y, c, keep = false) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= SW || y >= SH || !c) return;
    buf[y * SW + x] = [...hex(c), keep];
  };
  const rect = (x, y, w, h, c, keep) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c, keep); };
  const dither = (x, y, w, h, a, b) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, (x + i + y + j) % 2 ? a : b); };
  const disc = (cx, cy, r, c) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) set(cx + x, cy + y, c); };
  return { buf, set, rect, dither, disc };
}

/** Ciel en bandes tramées (dégradé à la manière des jeux 16 bits). */
function sky(d, colors, bottom, keep = false) {
  const n = colors.length;
  const band = bottom / n;
  for (let y = 0; y < bottom; y++) {
    const k = Math.min(n - 1, Math.floor(y / band));
    const edge = y - k * band > band - 2 && k < n - 1;
    for (let x = 0; x < SW; x++) d.set(x, y, edge && (x + y) % 2 ? colors[k + 1] : colors[k], keep);
  }
}

function cloud(d, x, y, w = 14) {
  const r = Math.max(3, Math.round(w / 4));
  for (const [dx, dy, rr] of [[0, 0, r], [r + 1, -2, r + 1], [2 * r + 2, 0, r], [r, 1, r]]) d.disc(x + dx, y + dy, rr + 1, '#cfe6f7');
  for (const [dx, dy, rr] of [[0, 0, r], [r + 1, -2, r + 1], [2 * r + 2, 0, r], [r, 1, r]]) d.disc(x + dx, y + dy - 1, rr, '#ffffff');
}

/** Couche de relief : hauteur h(x), contour foncé, liseré clair, corps tramé vers le bas. */
function ridge(d, h, { outline, light, body, shade }) {
  for (let x = 0; x < SW; x++) {
    const top = Math.round(h(x));
    d.set(x, top, outline);
    d.set(x, top + 1, light);
    for (let y = top + 2; y < SH; y++) d.set(x, y, shade && y > top + 6 && (x + y) % 2 ? shade : body);
  }
}

function tree(d, x, base, { trunk = '#7a4a2a', dark = '#1f5a2a', mid = '#3c8a3c', light = '#78c45a', outline = '#163a1c' } = {}, r = 6) {
  d.rect(x - 1, base - 5, 3, 6, outline); d.rect(x, base - 5, 1, 5, trunk);
  const cy = base - 5 - r + 1;
  d.disc(x, cy, r + 1, outline);
  d.disc(x, cy, r, dark);
  d.disc(x - 1, cy - 1, r - 1, mid);
  d.disc(x - 2, cy - 3, Math.max(1, r - 4), light);
}

function pine(d, x, base, { dark = '#1d4a3a', mid = '#2f6e52', snow = '#ffffff', outline = '#10261e', trunk = '#5a3a24' } = {}, s = 1) {
  d.rect(x, base - 3, 1, 3, trunk);
  const h = Math.round(16 * s);
  for (let i = 0; i < h; i++) {
    const w = Math.round((i / h) * 6 * s) + 1;
    const y = base - 3 - h + i;
    d.rect(x - w - 1, y, 2 * w + 3, 1, outline);
    d.rect(x - w, y, 2 * w + 1, 1, i % 5 < 2 ? mid : dark);
    if (snow && i % 5 === 0) d.rect(x - w + 1, y, w, 1, snow);
  }
}

function palm(d, x, base, flip = 1) {
  for (let i = 0; i < 18; i++) { const px = x + Math.round(Math.sin(i / 7) * 3) * flip; d.set(px - 1, base - i, '#4a2e1a'); d.set(px, base - i, i % 3 ? '#9a6a3e' : '#7a4f2c'); }
  const tx = x + Math.round(Math.sin(18 / 7) * 3) * flip; const ty = base - 18;
  for (const [dx, dy] of [[-9, 3], [-6, -3], [0, -5], [7, -3], [9, 3]]) {
    for (let k = 0; k <= 8; k++) {
      const px = tx + Math.round((dx * k) / 8); const py = ty + Math.round((dy * k) / 8 + (k * k) / 20);
      d.set(px, py - 1, '#1f5a2a'); d.set(px, py, '#3c9a44'); d.set(px, py + 1, '#1f5a2a');
    }
  }
  d.rect(tx - 1, ty, 3, 2, '#6a4422');
}

/** Rangée d'herbes hautes (les fameuses touffes où se cachent les Pokémon sauvages). */
function tallGrass(d, y, { base = '#58b048', dark = '#2f7a2f', light = '#9ad86a' } = {}) {
  d.rect(0, y, SW, SH - y, base);
  for (let x = 0; x < SW; x += 8) {
    for (let row = y + 1; row < SH; row += 6) {
      const o = (row / 6) % 2 ? 4 : 0;
      const gx = x + o;
      d.set(gx, row + 2, dark); d.set(gx + 1, row + 1, dark); d.set(gx + 2, row + 2, dark); d.set(gx + 3, row + 1, dark); d.set(gx + 4, row + 2, dark);
      d.set(gx + 1, row + 2, light); d.set(gx + 3, row + 2, light);
    }
  }
  for (let x = 0; x < SW; x++) d.set(x, y, x % 4 === 0 ? light : dark);
}

function sea(d, y0, { deep = '#2f7fc8', mid = '#4aa0e0', light = '#9fd6f6', foam = '#ffffff' } = {}, seed = 1) {
  const r = rng(seed);
  for (let y = y0; y < SH; y++) for (let x = 0; x < SW; x++) d.set(x, y, y - y0 < 3 ? mid : (x + y) % 2 && y - y0 < 6 ? mid : deep);
  for (let i = 0; i < 60; i++) {
    const x = Math.floor(r() * SW); const y = y0 + 1 + Math.floor(r() * (SH - y0 - 2));
    d.rect(x, y, 3 + Math.floor(r() * 4), 1, y - y0 < 4 ? foam : light);
  }
}

function sand(d, y0, { base = '#f0d898', dark = '#d8b870', light = '#fff0c0' } = {}) {
  for (let y = y0; y < SH; y++) for (let x = 0; x < SW; x++) d.set(x, y, (x * 7 + y * 13) % 11 === 0 ? dark : (x * 5 + y * 3) % 17 === 0 ? light : base);
  for (let x = 0; x < SW; x++) d.set(x, y0, light);
}

function building(d, x, w, top, { wall, dark, window: win, lit }, night, seed) {
  const r = rng(seed);
  d.rect(x - 1, top - 1, w + 2, SH - top + 1, dark);
  d.rect(x, top, w, SH - top, wall);
  d.rect(x + w - 2, top, 2, SH - top, dark);
  for (let y = top + 3; y < SH - 4; y += 4) for (let i = x + 2; i < x + w - 3; i += 3) {
    const on = night && r() < 0.45;
    d.set(i, y, on ? lit : win, on); d.set(i, y + 1, on ? lit : win, on);
  }
}

function stars(d, bottom, seed) {
  const r = rng(seed);
  for (let i = 0; i < 70; i++) { const x = Math.floor(r() * SW); const y = Math.floor(r() * bottom); d.set(x, y, r() < 0.2 ? '#fff6c0' : '#ffffff', true); }
  // lune
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y <= 38) d.set(410 + x, 12 + y, x + y > 4 ? '#e8d8a0' : '#fff4cc', true);
}

/* ---------- Les régions ---------- */

const DAY_SKY = ['#78c0f0', '#90d0f8', '#b0e0fc', '#d0f0ff'];
const NIGHT_SKY = ['#0c1430', '#141e44', '#1c2a58', '#26386c'];

const SCENES = {
  kanto(d) {
    ridge(d, (x) => 26 + Math.sin(x / 38) * 5 + Math.sin(x / 13) * 1.5, { outline: '#3a7a4a', light: '#a6dc8a', body: '#78bc6a', shade: '#6aae5e' });
    for (let x = 12; x < SW; x += 46) tree(d, x + ((x * 7) % 11), 46, {}, 6 + ((x / 46) % 2));
    d.rect(318, 38, 2, 9, '#5a3a24'); d.rect(308, 31, 22, 9, '#3a2a1a'); d.rect(309, 32, 20, 7, '#e8d2a0'); d.rect(312, 34, 14, 1, '#9a7a4a'); d.rect(312, 36, 10, 1, '#9a7a4a');
    tallGrass(d, 46);
  },
  johto(d) {
    ridge(d, (x) => 20 + Math.abs(((x % 120) - 60) / 4) + Math.sin(x / 9), { outline: '#5a4a6a', light: '#b8a8c8', body: '#8a7aa0', shade: '#7a6a90' });
    // tour de cuivre façon pagode
    const px = 360;
    for (let i = 0; i < 6; i++) {
      const y = 46 - i * 6; const w = 26 - i * 3;
      d.rect(px - w / 2 - 1, y - 3, w + 2, 2, '#4a1e18'); d.rect(px - w / 2, y - 3, w, 1, '#c8503a');
      d.rect(px - w / 2 + 3, y - 1, w - 6, 4, '#8a3a2a'); d.rect(px - w / 2 + 4, y - 1, 2, 4, '#e8c070');
    }
    d.rect(px, 6, 1, 6, '#e8c070');
    ridge(d, (x) => 48 + Math.sin(x / 30) * 2, { outline: '#6a5a2a', light: '#d8c070', body: '#b89a50', shade: '#a88a44' });
    const autumn = [{ dark: '#a8401e', mid: '#e07030', light: '#ffb050', outline: '#5a200e' }, { dark: '#9a5a10', mid: '#e0a030', light: '#ffe070', outline: '#4a2a08' }];
    for (let x = 14; x < SW; x += 38) if (Math.abs(x - px) > 22) tree(d, x, 52, autumn[(x / 38) % 2 | 0], 6);
  },
  hoenn(d, night) {
    if (!night) { d.disc(400, 14, 7, '#ffe890'); d.disc(400, 14, 5, '#fff8c8'); }
    sea(d, 32, {}, 3);
    sand(d, 50);
    for (const [x, f] of [[40, 1], [70, -1], [300, 1], [440, -1]]) palm(d, x, 56, f);
  },
  sinnoh(d) {
    ridge(d, (x) => 8 + Math.abs(((x % 160) - 80) / 2.6), { outline: '#4a5a7a', light: '#e8f0ff', body: '#8a9ab8', shade: '#7a8aa8' });
    for (let x = 0; x < SW; x++) { const top = Math.round(8 + Math.abs(((x % 160) - 80) / 2.6)); for (let y = top + 1; y < top + 7 && y < 22; y++) d.set(x, y, (x + y) % 3 ? '#ffffff' : '#d8e4f8'); }
    ridge(d, (x) => 46 + Math.sin(x / 25) * 1.5, { outline: '#9ab0c8', light: '#ffffff', body: '#e8f0fa', shade: '#d4e0f0' });
    for (let x = 10; x < SW; x += 34) pine(d, x + ((x * 3) % 9), 52, {}, 1 + ((x / 34) % 2) * 0.3);
  },
  unova(d, night) {
    const pal = { wall: '#8890b0', dark: '#4a5070', window: '#b8c8e0', lit: '#ffd860' };
    const r = rng(5);
    for (let x = 0; x < SW; x += 22) { const w = 14 + Math.floor(r() * 8); building(d, x, w, 14 + Math.floor(r() * 24), pal, night, x + 1); }
    // pont suspendu
    for (let x = 120; x <= 360; x++) { const y = 30 + Math.round(((x - 240) / 120) ** 2 * 14); d.set(x, y, '#d84a3a'); d.set(x, y + 1, '#8a2a20'); }
    for (const x of [120, 360]) d.rect(x - 2, 22, 5, 24, '#b83a2c');
    for (let x = 130; x < 352; x += 10) { const y = 30 + Math.round(((x - 240) / 120) ** 2 * 14); d.rect(x, y, 1, 46 - y, '#c8c8d8'); }
    d.rect(100, 45, 280, 3, '#4a4a5a'); d.rect(100, 45, 280, 1, '#9a9aaa');
    sea(d, 50, { deep: '#2a5a90', mid: '#3a78b0', light: '#7ab0e0', foam: '#c8e0f8' }, 9);
  },
  kalos(d) {
    const r = rng(7);
    for (let x = 0; x < SW; x += 30) {
      const top = 26 + Math.floor(r() * 10);
      d.rect(x, top, 28, SH - top, '#e8dcc8'); d.rect(x + 27, top, 1, SH - top, '#a89878');
      for (let i = 0; i < 6; i++) d.rect(x - 1 + i, top - 1 - i, 30 - 2 * i, 1, i === 5 ? '#3a4a6a' : '#5a6a8a');
      for (let y = top + 3; y < SH - 6; y += 6) for (let i = x + 3; i < x + 24; i += 6) d.rect(i, y, 2, 3, '#4a6a9a');
    }
    // tour Prisme
    const tx = 240;
    for (let y = 4; y < 50; y++) {
      const w = Math.max(1, Math.round(((y - 4) / 46) ** 1.6 * 16));
      d.rect(tx - w - 1, y, 2 * w + 3, 1, '#2a3050'); d.rect(tx - w, y, 2 * w + 1, 1, y % 4 ? '#8a94c0' : '#c0c8f0');
    }
    d.rect(tx, 1, 1, 4, '#ffe070', true);
    d.rect(tx - 9, 38, 19, 12, '#2a3050'); d.rect(tx - 5, 42, 11, 8, '#e8dcc8');
    tallGrass(d, 54, { base: '#7ac06a', dark: '#4a8a4a', light: '#b0e090' });
    for (let x = 6; x < SW; x += 9) d.set(x, 56, ['#ff7aa0', '#ffd860', '#ffffff'][x % 3]);
  },
  alola(d) {
    // volcan
    for (let y = 14; y < 40; y++) { const w = Math.round((y - 14) * 2.4); d.rect(370 - w - 1, y, 2 * w + 3, 1, '#3a2a2a'); d.rect(370 - w, y, 2 * w + 1, 1, (y % 3) ? '#8a6a5a' : '#7a5a4a'); }
    d.rect(366, 13, 9, 2, '#ff8a40', true); d.rect(368, 12, 5, 1, '#ffd060', true);
    for (let i = 0; i < 4; i++) d.disc(372 + i * 4, 8 - i * 3, 2 + i, '#c8c8c8');
    sea(d, 36, { deep: '#1a8ab8', mid: '#30b0d8', light: '#90e0f0', foam: '#ffffff' }, 4);
    sand(d, 52, { base: '#fae4a8', dark: '#e0c480', light: '#fff4d0' });
    for (const [x, f] of [[30, 1], [64, -1], [200, 1], [450, -1]]) palm(d, x, 58, f);
    for (let x = 90; x < 180; x += 11) { d.set(x, 55, '#ff5a8a'); d.set(x + 1, 55, '#ff5a8a'); d.set(x, 54, '#ffb0c8'); }
  },
  galar(d) {
    ridge(d, (x) => 24 + Math.sin(x / 50) * 6 + Math.sin(x / 17) * 2, { outline: '#3a6a3a', light: '#b8e090', body: '#8ac470', shade: '#7ab462' });
    // château
    const cx = 120;
    d.rect(cx - 18, 18, 36, 16, '#5a5a6a'); d.rect(cx - 17, 19, 34, 15, '#a8a8b8');
    for (const tx of [cx - 22, cx + 14]) { d.rect(tx, 10, 9, 24, '#5a5a6a'); d.rect(tx + 1, 11, 7, 23, '#c0c0d0'); for (let i = 0; i < 9; i += 2) d.rect(tx + i, 8, 1, 2, '#5a5a6a'); d.rect(tx + 3, 4, 3, 5, '#c84040'); }
    d.rect(cx - 3, 26, 6, 8, '#3a3a4a');
    ridge(d, (x) => 42 + Math.sin(x / 40) * 2, { outline: '#3a7a3a', light: '#a8dc80', body: '#70b85a', shade: '#62a84e' });
    for (let x = 0; x < SW; x += 2) { d.set(x, 48 + ((x >> 1) % 2), '#9a9488'); d.set(x, 47 + ((x >> 1) % 2), '#c8c2b4'); }
    for (const [x, y] of [[250, 54], [270, 56], [292, 53], [400, 55]]) { d.disc(x, y, 4, '#6a6a6a'); d.disc(x, y, 3, '#ffffff'); d.set(x - 3, y, '#3a3a3a'); }
  },
  paldea(d) {
    ridge(d, (x) => (x % 140 < 70 ? 24 : 32) + Math.sin(x / 6) * 0.6, { outline: '#7a4a2a', light: '#f0c090', body: '#d89a60', shade: '#c88a52' });
    for (let x = 300; x < 440; x++) { const y = 16 + Math.round(((x - 370) / 70) ** 2 * 14); d.set(x, y, '#5a3a2a'); for (let k = y + 1; k < 32; k++) d.set(x, k, (x + k) % 2 ? '#8a6a4a' : '#9a7a5a'); }
    d.rect(340, 15, 60, 2, '#3a2a1e');
    ridge(d, (x) => 44, { outline: '#8a7a2a', light: '#f8e070', body: '#e0c050', shade: '#d0b040' });
    for (let x = 0; x < SW; x += 3) d.rect(x, 45 + (x % 2), 1, 3, '#b89a30');
    // moulin
    const mx = 150;
    d.rect(mx - 4, 24, 9, 22, '#4a3a2a'); d.rect(mx - 3, 25, 7, 21, '#f0e8d8'); d.rect(mx - 5, 22, 11, 3, '#c84a3a');
    for (const [dx, dy] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) for (let k = 1; k < 11; k++) d.set(mx + dx * k, 26 + dy * k, '#6a4a2a');
  },
};

/** Version nuit : couleurs assombries et bleutées (sauf lumières), ciel étoilé. */
const NIGHT = hex('#101838');

export function renderScene(region, night = false) {
  const draw = SCENES[region];
  const seed = [...region].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 11);
  if (!draw || typeof document === 'undefined') return null;
  const d = makeCanvas();
  sky(d, night ? NIGHT_SKY : DAY_SKY, 40, night);
  if (night) stars(d, 34, seed);
  else { const r = rng(seed); for (let i = 0; i < 6; i++) cloud(d, Math.floor(r() * (SW - 30)), 6 + Math.floor(r() * 12), 10 + Math.floor(r() * 10)); }
  draw(d, night);
  const c = document.createElement('canvas');
  c.width = SW; c.height = SH;
  const g = c.getContext('2d');
  const img = g.createImageData(SW, SH);
  d.buf.forEach((p, i) => {
    if (!p) return;
    const [r, gg, b, keep] = p;
    const [R, G, B] = night && !keep ? mix([r, gg, b], NIGHT, 0.55) : [r, gg, b];
    img.data.set([R, G, B, 255], i * 4);
  });
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}

const cache = new Map();
export function sceneUrl(region, night) {
  const k = `${region}|${night}`;
  if (!cache.has(k)) cache.set(k, renderScene(region, night));
  return cache.get(k);
}
