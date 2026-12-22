import { h01, sm, mix, type Look } from './look'
import { hash32 } from './src/sim/rng'
const cell = (s: number, i: number, j: number): number => hash32((s + Math.imul(i, 374761393)) >>> 0, Math.imul(j, 668265263) >>> 0) / 4294967296
export function vnoise(x: number, y: number, s: number, wrap = 0): number {
  const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b)
  const w = (i: number): number => wrap ? ((i % wrap) + wrap) % wrap : i
  const p = cell(s, w(xi), yi), q = cell(s, w(xi + 1), yi), r = cell(s, w(xi), yi + 1), t = cell(s, w(xi + 1), yi + 1)
  return (p + (q - p) * u) + ((r + (t - r) * u) - (p + (q - p) * u)) * v
}
export interface F { old: number; young: number; dust: number; knot: number; pink: boolean }
export interface Knot { a: number; b: number; s: number; pink: boolean; k: number }
export interface Geo { L: Look; arms: { ph: number; amp: number; len: number }[]; cot: number; knots: Knot[]; r0: number }
/* The arm's middle line: trails the spin, so it falls back against the hand as it goes out. */
export const armTheta = (g: Geo, k: number, r: number): number => g.arms[k].ph - g.L.hand * g.cot * Math.log(r / 0.2)
export function geoOf(L: Look): Geo {
  const H = (i: number): number => h01(L.seed, i), m = L.arms, g: Geo = { L, arms: [], cot: 1 / Math.tan(L.pitch), knots: [], r0: L.bar > 0 ? L.bar : 0.13 }
  for (let k = 0; k < m; k++) g.arms.push({ ph: L.phase + (k / m) * 6.28318 + (m > 2 ? 0.35 : 0.12) * (H(20 + k) - 0.5), amp: 1 - 0.3 * H(30 + k) * (k % 2), len: 0.86 + 0.16 * H(40 + k) })
  /* star-forming knots sit in strings on the arms: their number follows gas and massive stars */
  const life = sm(0.03, 0.2, L.gas) * 0.6 + sm(0.02, 0.3, L.hot) * 0.4
  if (L.disc > 0.35) { const n = Math.round(4 + 26 * life); for (let k = 0; k < n; k++) { const r = mix(g.r0 + 0.1, 0.9, Math.pow(H(100 + k), 0.8)), th = armTheta(g, k % m, r) + (H(200 + k) - 0.5) * 0.3; g.knots.push({ a: r * Math.cos(th), b: r * Math.sin(th), s: 0.012 + 0.02 * H(300 + k), pink: H(400 + k) < 0.42, k: 0.7 + 0.5 * H(500 + k) }) } }
  else if (L.clump > 0.1) { const n = Math.round(5 + 14 * L.clump); for (let k = 0; k < n; k++) { const c = k % 4, ca = H(600 + c) * 6.28, cr = 0.42 * Math.sqrt(H(610 + c)), a = H(100 + k) * 6.28, r = 0.17 * Math.sqrt(H(200 + k)); g.knots.push({ a: cr * Math.cos(ca) + r * Math.cos(a), b: cr * Math.sin(ca) * 0.75 + r * Math.sin(a), s: 0.016 + 0.028 * H(300 + k), pink: H(400 + k) < 0.45, k: 0.7 + 0.5 * H(500 + k) }) } }
  return g
}
/* Everything that turns with the disc, at a point of its plane (1 = the rim). `fine` 0..1 keeps small detail out of small sprites. */
export function discField(g: Geo, a: number, b: number, fine: number, o: F): F {
  const L = g.L, r = Math.hypot(a, b), th = Math.atan2(b, a); o.old = o.young = o.dust = o.knot = 0; o.pink = false
  if (r > 1.12) return o
  const edge = 1 - sm(0.86, 1.08, r), life = sm(0.03, 0.2, L.gas)
  /* polar noise wound with the arms: clouds stretch along them, not across */
  const wind = L.hand * g.cot * Math.log(r + 0.04), psi = (th + wind) / 6.28318
  const n1 = vnoise((psi - Math.floor(psi)) * 14, r * 9, L.seed + 5, 14), n2 = vnoise((psi - Math.floor(psi)) * 34, r * 22, L.seed + 9, 34)
  const cloud = mix(0.62, 0.55 * n1 + 0.45 * n2, 0.35 + 0.65 * fine)
  if (L.disc > 0.02) {
    let arm = 0, lane = 0, spur = 0
    const w = mix(0.95, 0.6, sm(0.1, 0.8, r)) * (L.arms === 2 ? 1 : L.arms === 3 ? 0.72 : 0.58) * mix(1.2, 1, fine) * Math.min(1.15, 0.38 * g.cot)
    for (let k = 0; k < g.arms.length; k++) {
      let d = (th - armTheta(g, k, Math.max(0.02, r))) * L.hand; d -= 6.28318 * Math.round(d / 6.28318)
      const on = sm(g.r0 * 0.7, g.r0 + 0.1, r) * (1 - sm(g.arms[k].len - 0.12, g.arms[k].len, r)) * g.arms[k].amp
      /* sharp on the leading, inner side where gas piles up; soft behind */
      const p = d > 0 ? Math.exp(-((d / (w * 0.42)) ** 2)) : Math.exp(-((d / w) ** 2))
      arm = Math.max(arm, p * on)
      const e = d - w * 0.36; lane = Math.max(lane, Math.exp(-((e / (0.1 + 0.07 * n1)) ** 2)) * on * sm(0.3, 0.5, n1 * 0.6 + n2 * 0.4))
      spur = Math.max(spur, on * Math.exp(-(((d + w * 1.35) / (w * 0.6)) ** 2)) * sm(0.52, 0.72, n1))
    }
    const base = Math.exp(-r / 0.25) * edge
    const crisp = L.disc * (0.35 + 0.65 * life)
    o.old = L.disc * (0.5 * base * (1 - 0.4 * crisp * (1 - arm)) + (0.34 + 0.5 * (1 - life)) * arm * Math.exp(-r / 0.5) * (1 - life * 0.55) * edge)
    o.young = L.disc * (0.14 + 0.86 * life) * edge * (arm * (0.45 + 1.05 * cloud) * Math.exp(-r / 1.15) + 0.4 * spur * Math.exp(-r / 0.9) + 0.3 * Math.exp(-r / 0.55) * (0.4 + cloud))
    o.dust = L.disc * (0.25 + 0.75 * life) * lane * (0.55 + 0.6 * n2) * (1 - sm(0.6, 0.95, r)) * sm(0.05, 0.14, r)
    if (L.ring) { const q = Math.exp(-(((r - 0.56) / 0.05) ** 2)); o.young += q * 0.5 * (0.4 + 0.8 * cloud) * L.disc * (0.35 + life); o.old += q * 0.16 * L.disc }
    if (L.bar > 0) {
      const bt = armTheta(g, 0, g.r0), x = a * Math.cos(bt) + b * Math.sin(bt), y = -a * Math.sin(bt) + b * Math.cos(bt), hw = L.bar * 0.24
      o.old += L.disc * 0.85 * Math.exp(-((x / L.bar) ** 4) - (Math.abs(y) / hw) ** 2.4)
      const sx = x * L.hand * Math.sign(y || 1); o.dust = Math.max(o.dust, L.disc * (0.3 + 0.6 * life) * Math.exp(-(((Math.abs(y) - hw * 0.62) / (hw * 0.24)) ** 2)) * Math.exp(-((x / L.bar) ** 6)) * (sx > 0.04 ? 1 : 0))
    }
  }
  if (L.clump > 0.02) {
    /* a young galaxy without a spin: a few clouds of new stars, off centre, with holes blown between them */
    let v = 0; for (let c = 0; c < 4; c++) { const ca = h01(L.seed, 600 + c) * 6.28, cr = 0.42 * Math.sqrt(h01(L.seed, 610 + c)), x = a - cr * Math.cos(ca), y = b - cr * Math.sin(ca) * 0.75; v = Math.max(v, Math.exp(-(x * x + y * y) / (2 * (0.13 + 0.1 * h01(L.seed, 620 + c)) ** 2))) }
    const m1 = vnoise(a * 5 + 9, b * 5 + 3, L.seed + 21), m2 = vnoise(a * 11 + 9, b * 11 + 3, L.seed + 22), m = mix(m1, 0.5 * m1 + 0.5 * m2, fine)
    o.young += L.clump * (0.95 * v * (0.35 + 1.0 * m) + 0.34 * Math.exp(-r / 0.4) * m) * edge
    o.old += L.clump * 0.3 * Math.exp(-r / 0.26)
    o.dust = Math.max(o.dust, L.clump * 0.8 * sm(0.55, 0.72, 1 - m1) * Math.exp(-r / 0.5) * (0.5 + 0.5 * v))
  }
  for (const k of g.knots) { const x = a - k.a, y = b - k.b, s = Math.max(k.s, 0.012); if (x * x + y * y > 3.3 * s * s) continue; const q = k.k * Math.exp(-(x * x + y * y) / (2 * s * s)); if (q > o.knot) { o.knot = q; o.pink = k.pink } }
  return o
}
/* What does not turn: the bulge or the whole ball, at (u, v) in units of R, v already opened by its own roundness. */
export function ballLight(L: Look, u: number, v: number): number {
  const r = Math.hypot(u, v)
  const bulge = 1.1 * Math.exp(-Math.pow(r / L.bulge, 1.15) * 0.9) * mix(0.55, 1, L.disc)
  const plain = 1 - L.disc
  let ball = plain * (1 - 0.72 * L.clump) * 1.5 * Math.exp(-2.5 * Math.pow(r / 0.36, 0.62)) * (1 - sm(0.8, 1.1, r))
  if (L.shells > 0) { const th = Math.atan2(v, u), a0 = h01(L.seed, 70) * 6.28; for (let k = 0; k < 4; k++) { const R = 0.4 + 0.15 * k, d = th - a0 - (k % 2) * 3.14159; const w = Math.cos(d); ball += L.shells * 0.085 * sm(0.1, 0.75, w) * sm(R - 0.12, R, r) * (1 - sm(R, R + 0.025, r)) } }
  return bulge + ball
}
