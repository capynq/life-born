/* Shared engine: seeded rng, Bayer dither, colours, a tiny framebuffer, 3D value noise, pixel icons, emblems and the mock civilisations. */
const REDUCED = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
function bayer(x, y) { return BAYER[(y & 3) * 4 + (x & 3)]; }

function hsl(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const ch = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [Math.round(ch(h + 1 / 3) * 255), Math.round(ch(h) * 255), Math.round(ch(h - 1 / 3) * 255)];
}
function hexrgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function css(c, a) { return a === undefined ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function scale(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

class Px {
  constructor(canvas, w, h) {
    canvas.width = w;
    canvas.height = h;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = w;
    this.h = h;
    this.img = this.ctx.createImageData(w, h);
    this.d = this.img.data;
  }
  clear(c) {
    const d = this.d;
    for (let i = 0; i < d.length; i += 4) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
  }
  set(x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2]; this.d[i + 3] = 255;
  }
  get(x, y) {
    const i = ((y | 0) * this.w + (x | 0)) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2]];
  }
  blend(x, y, c, a) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 4;
    const d = this.d;
    d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a;
  }
  add(x, y, c, a) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const d = this.d;
    d[i] = Math.min(255, d[i] + c[0] * a); d[i + 1] = Math.min(255, d[i + 1] + c[1] * a); d[i + 2] = Math.min(255, d[i + 2] + c[2] * a);
  }
  dither(x, y, c, a) { if (a > bayer(x, y)) this.set(x, y, c); }
  line(x0, y0, x1, y1, c, dash, a) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, n = 0;
    for (;;) {
      if (!dash || ((n / dash) | 0) % 2 === 0) {
        if (a === undefined) this.set(x0, y0, c); else this.blend(x0, y0, c, a);
      }
      n++;
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  glow(cx, cy, r, c, a) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d < 1) this.add(x, y, c, a * (1 - d) * (1 - d));
      }
    }
  }
  put() { this.ctx.putImageData(this.img, 0, 0); }
}

function hash3(x, y, z, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise3(x, y, z, s) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(ix + dx, iy + dy, iz + dz, s);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), ux), l(c(0, 1, 0), c(1, 1, 0), ux), uy),
    l(l(c(0, 0, 1), c(1, 0, 1), ux), l(c(0, 1, 1), c(1, 1, 1), ux), uy),
    uz
  );
}
function fbm3(x, y, z, s, oct) {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) {
    sum += amp * vnoise3(x * f, y * f, z * f, s + o * 17);
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum / norm;
}

/* Pixel icons: one string per row, one char per pixel; '.' is clear. */
const ICON_PAL = {
  y: '#ffd27a', o: '#ff9f43', r: '#e0553e', R: '#9c3328', b: '#6b4a2e', B: '#3d2a1c', w: '#e8e2cf', W: '#9a958a',
  g: '#6fbf5a', G: '#3f7d3a', l: '#a7e36b', c: '#9fe0e6', C: '#4f8fa3', u: '#6aa8ff', U: '#2f5ea8', n: '#1a2a52',
  k: '#7a8496', K: '#454d5e', p: '#d88cff', P: '#8a4fb8', s: '#f2f6ff', m: '#ff7a6b', t: '#d9c38f', z: '#232a40',
};
const ICONS = {
  rising: ['....y....', '...yoy...', '...yoo...', '..oyroy..', '..orrro..', '...rRr...', '.b.....b.', '..bbBbb..', '.B..B..B.'],
  farms: ['....r....', '...rrr...', '..rrrrr..', '.rrrrrrr.', '..wwwww..', '..wBwww..', '..wBwww..', 'GgGgGgGgG', 'ylylylyly'],
  cities: ['......c..', '..c...c..', '..c..ccc.', '.ccc.cyc.', '.cyc.ccc.', 'ccccccyc.', 'cyccyccc.', 'ccccccccc', 'KKKKKKKKK'],
  space: ['....s....', '...sss...', '...sCs...', '...sss...', '..ssCss..', '..s.s.s..', '....o....', '...oyo...', '....o....'],
  stars: ['....y....', '....y....', '..yysyy..', '....y.c..', '.c..y..c.', 'c.......c', '.c.....c.', '..ccccc..', '.........'],
  home: ['..uuuuu..', '.uugguuu.', 'uugggguuu', 'uggwgguuu', 'uugwwgguu', 'uuugggguu', 'uuuuugguu', '.uuuuuuu.', '..uuuuu..'],
  ended: ['.........', '.kk......', '.kk..kk..', '.kk..kk..', '.kk..k...', '.kk..k...', '.kkg.k.g.', 'gGkkgkkGg', 'KKKKKKKKK'],
  ice: ['ccccccccc', 'cCccCccCc', 'ccccccccc', 'uuuuuuuuu', 'uuu.y.uuu', 'uu.yoy.uu', 'uuu.y.uuu', 'UUUUUUUUU', 'nnnnnnnnn'],
  filter: ['ccccccccc', '.ccccccc.', '..ccccc..', '...ccc...', '....c....', '....c....', '....c....', '....y....', '...yyy...'],
  leap: ['....s....', '...sss...', '..s.s.s..', '....s....', '....s....', '..uuuuu..', '.uugguuu.', 'uugggguuu', 'uuuuuuuuu'],
  contact: ['.........', '.cc...pp.', 'cccc.pppp', 'cccc.pppp', '.cc...pp.', '...ysy...', '..y.s.y..', '.........', '.........'],
  crisis: ['....m....', '...m.m...', '...msm...', '..m.s.m..', '..m.s.m..', '.m.....m.', '.m..s..m.', 'mmmmmmmmm', '.........'],
  shortage: ['.........', '..k...k..', '..k...k..', '..k...k..', '..k...k..', '..kyyyk..', '..kkkkk..', '.........', '.........'],
  brink: ['.........', '.....s...', '....sss..', '.....s...', 'kkkkk.s..', 'kkkkk....', 'kkkk.....', 'kkkk.....', 'kkk......'],
  golden: ['....y....', '.y..y..y.', '..yyyyy..', '..yyoyy..', 'yyyoooyyy', '..yyoyy..', '..yyyyy..', '.y..y..y.', '....y....'],
  boom: ['.........', '......lll', '.......ll', '......l.l', '.....l...', '..l.l....', '.l.l.....', 'l........', '.........'],
  stagnation: ['.........', '.........', '.........', 'kkkkkkkkk', '.........', 'kkkkkkkkk', '.........', '.........', '.........'],
  dark: ['...kkk...', '..k......', '.k.......', '.k.......', '.k.......', '.k.......', '..k......', '...kkk...', '.........'],
  famine: ['....t....', '...t.t...', '....t....', '...t.t...', '....t....', '....b....', '...b.b...', '..b...b..', '.bbbbbbb.'],
  plague: ['...PPP...', '..PpppP..', '.PpsPspP.', '.PppppP..', '..PpppP..', '...PPP...', '..P.P.P..', '.........', '.........'],
  war: ['m.......m', '.m.....m.', '..m...m..', '...m.m...', '....m....', '...m.m...', '.bm...mb.', 'b.......b', '.........'],
  uprising: ['..m......', '..mmmm...', '..mmmmm..', '..mmmm...', '..m......', '..m......', '..m......', '..m......', '.kkk.....'],
  ship: ['.........', '.........', '...s.....', '..sss....', 'oyssssss.', '..sss....', '...s.....', '.........', '.........'],
  crown: ['y.y.y.y.y', 'yyyyyyyyy', 'yoyyoyyoy', 'yyyyyyyyy', '.........', '.........', '.........', '.........', '.........'],
  cap: ['y.y.y', 'yyyyy', 'yoyoy'],
};
/* Life ladder, 11x11: the seven rungs of describeLife.ts, with a sea or sky ground each. */
const RUNGS = {
  1: ['nnnnnnnnnnn', 'nnnnnnnnnnn', 'nnGnnnnnnnn', 'nGnnnnnGnnn', 'nnnnnnGnnnn', 'nnnnnnnnnnn', 'nnnGGnnnnnn', 'nnnnnnnnGnn', 'nGnnnnnnGnn', 'nnnnnGnnnnn', 'nnnnnnnnnnn'],
  2: ['nnnnnnnnyyn', 'nnnnnnnyyyy', 'nnnnnnnyyyy', 'nnnnnnnnyyn', 'nnnnnnnnnnn', 'nngnnnnnnnn', 'ngggnnngnnn', 'nnnnnnggggn', 'nnngnnnnnnn', 'gggggnnnggg', 'GGGGGGGGGGG'],
  3: ['ccccccccccc', 'ccsccccccsc', 'ccccccscccc', 'cccccccccc', 'uuuuuuuuuuu', 'uuusuuuuuuu', 'uuuuuuusuuu', 'uusuuuuuuuu', 'uuuuusuuuuu', 'UUUUUUUUUUU', 'UUUUUUUUUUU'],
  4: ['nnnnnnnnnnn', 'nnnlllllnnn', 'nnllllllnnn', 'nlllllllllnn', 'nllPPPllgln', 'nllPpPllln', 'nllPPPllgln', 'nlllllllllnn', 'nnlllllllnn', 'nnnllllnnnn', 'nnnnnnnnnnn'],
  5: ['nnnnnnnnnnn', 'nnnnpppnnnn', 'nnnppppppnn', 'nnppppppppn', 'nnpPpPpPpnn', 'nnnpnpnpnnn', 'nnnpnpnpnnn', 'nnpnnpnnpnn', 'nnpnnpnnpnn', 'nnnnnnnnnnn', 'nnnnnnnnnnn'],
  6: ['ccccccccccc', 'ccccgggcccc', 'cccgggggccc', 'ccgggGgggcc', 'cccgggggccc', 'ccccgbgcccc', 'ccccgbccccc', 'cccccbccccc', 'gggggbggggg', 'GgGgGgGgGgG', 'bbbbbbbbbbb'],
  7: ['nnnnnynnnnn', 'nnnnyyynnnn', 'nnnnnynnnnn', 'nnnnwwwnnnn', 'nnnwwwwwnnn', 'nnnwsswwnnn', 'nnnwwwwwnnn', 'nnnnwwwnnnn', 'nnnwwwwwnnn', 'nnwwwwwwwnn', 'nnwwwwwwwnn'],
};
const RUNG_WORD = ['', 'Microbes', 'Sun-eating microbes', 'Oxygen skies', 'Complex cells', 'Many-celled life', 'Life on land', 'Minds'];

function iconCanvas(rows, k, dim) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w * k; c.height = h * k;
  const ctx = c.getContext('2d');
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x];
      if (ch === '.' || !ICON_PAL[ch]) continue;
      let col = hexrgb(ICON_PAL[ch]);
      if (dim) { const g = (col[0] + col[1] + col[2]) / 3; col = scale(mix(col, [g, g, g], 0.85), 0.42); }
      ctx.fillStyle = css(col);
      ctx.fillRect(x * k, y * k, k, k);
    }
  }
  return c;
}
function icon(name, k, dim) { return iconCanvas(ICONS[name], k || 2, dim); }
function drawIconPx(px, rows, ox, oy, tint) {
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x];
      if (ch === '.' || !ICON_PAL[ch]) continue;
      px.set(ox + x, oy + y, tint || hexrgb(ICON_PAL[ch]));
    }
  }
}

/* An emblem: a 7x8 shield in the civ hue with a mirrored 5x5 charge from its name. */
function emblem(civ, k) {
  const r = rng(civ.seed);
  const c = document.createElement('canvas');
  c.width = 7 * k; c.height = 8 * k;
  const ctx = c.getContext('2d');
  const shield = ['HHHHHHH', 'H.....H', 'H.....H', 'H.....H', 'H.....H', 'H.....H', '.H...H.', '..HHH..'];
  const hue = civ.ended ? [120, 124, 136] : civ.rgb;
  const dark = scale(hue, 0.28);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 7; x++) {
    const ch = shield[y][x];
    if (ch === 'H') { ctx.fillStyle = css(hue); ctx.fillRect(x * k, y * k, k, k); }
    else if ((y < 6 && x > 0 && x < 6) || (y === 6 && x > 1 && x < 5)) { ctx.fillStyle = css(dark); ctx.fillRect(x * k, y * k, k, k); }
  }
  const bits = [];
  for (let i = 0; i < 9; i++) bits.push(r() < 0.5);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) {
    if (!bits[(y * 3 + x) % 9]) continue;
    const light = civ.ended ? [180, 184, 196] : mix(hue, [255, 255, 255], 0.45);
    ctx.fillStyle = css(light);
    const px = 1 + x, py = 1 + y;
    ctx.fillRect(px * k, py * k, k, k);
    ctx.fillRect((6 - px) * k, py * k, k, k);
  }
  return c;
}

/* The proposed civ inks: today's 150-340 degree range, much more saturated and lighter, so territory is loud yet never reads as a star. */
function civInk(h) { return hsl(h, 0.62, 0.58); }

const STAGES = [
  { key: 'rising', name: 'Minds are rising' },
  { key: 'farms', name: 'Farms and villages' },
  { key: 'cities', name: 'Cities cover the world' },
  { key: 'space', name: 'In space' },
  { key: 'stars', name: 'Among the stars' },
  { key: 'home', name: 'Stayed home' },
  { key: 'ended', name: 'Ended' },
];
const PATTERNS = {
  golden: { name: 'Golden age', cls: 'gold', icon: 'golden' },
  boom: { name: 'Boom', cls: 'gold', icon: 'boom' },
  stagnation: { name: 'Stagnation', cls: 'calm', icon: 'stagnation' },
  dark: { name: 'Dark age', cls: 'bad', icon: 'dark' },
  famine: { name: 'Famine', cls: 'bad', icon: 'famine' },
  plague: { name: 'Plague', cls: 'bad', icon: 'plague' },
  war: { name: 'At war', cls: 'bad', icon: 'war' },
  uprising: { name: 'Uprising', cls: 'bad', icon: 'uprising' },
  brink: { name: 'At the brink', cls: 'bad', icon: 'brink' },
  ended: { name: 'Ended', cls: 'calm', icon: 'ended' },
  rising: { name: 'New', cls: 'new', icon: 'rising' },
};

function growth(seed, n, peakAt, endAt, top) {
  const r = rng(seed);
  const out = [];
  let v = 1;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let target = t < peakAt ? 1 + (top - 1) * Math.pow(t / peakAt, 1.6) : top;
    if (endAt !== undefined && t > endAt) target = Math.max(0, top * (1 - (t - endAt) / (1 - endAt)) * 1.1);
    v += (target - v) * 0.5 + (r() - 0.5) * top * 0.06;
    out.push(Math.max(0, v));
  }
  return out;
}

/* The seven mock civilisations: every field is one the game already has (stage, lights, peak, K, P, pattern, parent, contact). */
const CIVS = [
  { id: 'mizishi', name: 'The Mizishi', hue: 168, stage: 4, lights: 34, peak: 34, K: 0.42, P: 0.61, pattern: 'war', age: '310 Myr', seed: 11, gal: 0, note: 'at war with the Ulvari' },
  { id: 'nolithi', name: 'The Nolithi', hue: 204, stage: 4, lights: 19, peak: 23, K: 0.81, P: 0.86, pattern: 'golden', age: '120 Myr', seed: 23, gal: 1, note: 'golden age' },
  { id: 'ulvari', name: 'The Ulvari', hue: 282, stage: 4, lights: 8, peak: 9, K: 0.33, P: 0.38, pattern: 'war', age: '41 Myr', seed: 37, gal: 0, parent: 'mizishi', note: 'broke away from the Mizishi' },
  { id: 'kelaish', name: 'The Kelaish', hue: 246, stage: 3, lights: 1, peak: 1, K: 0.22, P: 0.31, pattern: 'brink', age: '6 Myr', seed: 41, gal: 2, note: 'at the brink: the filter' },
  { id: 'orvesi', name: 'The Orvesi', hue: 186, stage: 5, lights: 1, peak: 1, K: 0.9, P: 0.7, pattern: 'stagnation', age: '88 Myr', seed: 53, gal: 3, note: 'stayed home' },
  { id: 'nynolan', name: 'The Nynolan', hue: 322, stage: 0, lights: 1, peak: 1, K: 0.5, P: 0.4, pattern: 'rising', age: '12 Myr', seed: 67, gal: 4, note: 'new: minds are rising' },
  { id: 'gamalo', name: 'The Gamalo', hue: 300, stage: 6, lights: 0, peak: 12, K: 0.1, P: 0.1, pattern: 'ended', age: 'ended 0.2 Gyr ago', seed: 71, gal: 5, ended: true, note: 'their stars failed them' },
];
CIVS.forEach((c, i) => {
  c.rgb = civInk(c.hue);
  c.css = css(c.rgb);
  const peakAt = c.ended ? 0.45 : c.lights >= c.peak ? 0.98 : 0.7;
  c.series = c.peak <= 1 ? growth(c.seed, 40, 0.5, undefined, 1).map(() => 1) : growth(c.seed, 40, peakAt, c.ended ? 0.6 : undefined, c.peak);
  if (!c.ended && c.peak > 1) c.series[c.series.length - 1] = c.lights;
  c.index = i;
});
const CIV = Object.fromEntries(CIVS.map((c) => [c.id, c]));

function sparkline(values, w, h, rgb, peak) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const px = new Px(c, w, h);
  px.clear([0, 0, 0]);
  for (let i = 0; i < px.d.length; i += 4) px.d[i + 3] = 0;
  const max = Math.max(1, peak || Math.max(...values));
  let prev = null;
  for (let x = 0; x < w; x++) {
    const v = values[Math.min(values.length - 1, Math.round((x / (w - 1)) * (values.length - 1)))];
    const y = Math.round(h - 1 - (v / max) * (h - 2));
    if (max > 1.5) for (let yy = y + 1; yy < h; yy++) if ((x + yy) % 2 === 0) px.set(x, yy, scale(rgb, 0.45));
    if (prev !== null) px.line(x - 1, prev, x, y, rgb);
    else px.set(x, y, rgb);
    prev = y;
  }
  px.set(w - 1, prev, [255, 255, 255]);
  px.put();
  c.style.imageRendering = 'pixelated';
  return c;
}

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}
function badge(pattern) {
  const p = PATTERNS[pattern];
  const b = el('span', 'badge ' + p.cls + (p.cls === 'bad' ? ' pulse' : ''));
  b.append(icon(p.icon, 1), document.createTextNode(p.name));
  return b;
}

/* Runs a frame function only while its element is on screen; reduced motion draws once. */
function animate(elm, frame) {
  let visible = false, raf = 0, last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    frame(dt, now / 1000);
    if (visible && !REDUCED) raf = requestAnimationFrame(loop);
  };
  frame(0, performance.now() / 1000);
  if (REDUCED || !('IntersectionObserver' in window)) return;
  new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting && !visible) { visible = true; last = performance.now(); raf = requestAnimationFrame(loop); }
      else if (!e.isIntersecting) { visible = false; cancelAnimationFrame(raf); }
    }
  }).observe(elm);
}

function wireOptions(container, onPick) {
  const btns = [...container.querySelectorAll('button.opt')];
  btns.forEach((b) => b.addEventListener('click', () => {
    btns.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    onPick(b.dataset.v);
  }));
}
function wireToggle(btns, onPick) {
  btns.forEach((b) => b.addEventListener('click', () => {
    btns.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    onPick(b.dataset.v);
  }));
}
function safe(name, fn) {
  try { fn(); } catch (e) { console.error(name, e); const host = document.getElementById(name); if (host) host.append(el('p', 'soft', 'This mock failed to draw: ' + e.message)); }
}
