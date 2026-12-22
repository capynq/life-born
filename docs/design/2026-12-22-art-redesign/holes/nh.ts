/* Redesign: black holes. One call draws every variant at every size; a variant is a set of fields, not a separate drawing. */
import { Framebuffer } from './src/render/framebuffer'
import { BAYER4 } from './src/render/dither'
import { C, PALETTE_RGB } from './src/render/palette'
import { hash32 } from './src/sim/rng'
import { holeLadder, rungIndexFor } from './src/render/closeHoleLadder'
import { B_CRIT, R_ISCO, R_DISC_OUT, INCLINATION, discFlux, redshift } from './src/render/closeHoleOrbit'
import { discTone, toneT } from './src/render/closeHoleShade'
import { buildLens, type HoleLens } from './src/render/closeHoleLens'
const TAU = Math.PI * 2, COSI = Math.cos(INCLINATION), SINI = Math.sin(INCLINATION)
export const T = 6
export const FIRE = [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white] as const
export const BLUE = [C.indigo, C.oceanMid, C.ocean, C.oceanShallow, C.starBlue, C.starWhiteBlue, C.white] as const
const JET = [C.indigo, C.ocean, C.oceanShallow, C.cyan, C.ice, C.white] as const
export interface Star { x: number; y: number; r: number; tone: readonly number[] }
export interface Hole {
  r: number; lambda: number; axis: number; t: number
  stellar?: boolean
  jet?: number; jetFade?: number
  torn?: { angle: number; fall: number; tone: readonly number[] }
  mate?: Star
  sky?: boolean
}
export const u = (a: number, b: number): number => hash32(a, b) / 4294967296
export const thr = (x: number, y: number): number => BAYER4[(y & 3) * 4 + (x & 3)]
const sm = (a: number, b: number, x: number): number => { const q = Math.min(1, Math.max(0, (x - a) / (b - a))); return q * q * (3 - 2 * q) }
/* Dither squeezed toward the middle: flat bands with a short dithered seam, not an even grain. */
export function pick(ramp: readonly number[], v: number, x: number, y: number, soft = 0.55): number { const s = Math.min(0.9999, Math.max(0, v)) * (ramp.length - 1), i = Math.floor(s); return s - i > 0.5 + (thr(x, y) - 0.5) * soft ? ramp[i + 1] : ramp[i] }
export function put(fb: Framebuffer, x: number, y: number, c: number, e = 0): void { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= fb.width || y >= fb.height) return; const o = y * fb.width + x; fb.pixels[o] = c; fb.emissive[o * 3] = (PALETTE_RGB[c * 3] / 255) * e; fb.emissive[o * 3 + 1] = (PALETTE_RGB[c * 3 + 1] / 255) * e; fb.emissive[o * 3 + 2] = (PALETTE_RGB[c * 3 + 2] / 255) * e }
export const dput = (fb: Framebuffer, x: number, y: number, c: number, a: number, e = 0): void => { x = Math.round(x); y = Math.round(y); if (a > thr(x, y)) put(fb, x, y, c, e) }
/* Gas: long streaks in radius (rows) by angle (256), baked once for every hole. */
const ROWS = 128, gas = new Float32Array(ROWS * 256)
{
  const v = (i: number, j: number, n: number, s: number): number => u(s + i * 131, ((j % n) + n) % n)
  const n2 = (x: number, y: number, n: number, s: number): number => { const i = Math.floor(x), j = Math.floor(y), a = sm(0, 1, x - i), b = sm(0, 1, y - j); return (v(i, j, n, s) * (1 - b) + v(i, j + 1, n, s) * b) * (1 - a) + (v(i + 1, j, n, s) * (1 - b) + v(i + 1, j + 1, n, s) * b) * a }
  for (let a = 0; a < ROWS; a++) for (let k = 0; k < 256; k++) { const q = a / ROWS, f = k / 256; gas[a * 256 + k] = (n2(q * 15, f * 5, 5, 11) - 0.5) * 1.15 + (n2(q * 34, f * 9, 9, 23) - 0.5) * 0.75 + (n2(q * 8, f * 3, 3, 41) - 0.5) * 0.7 }
}
const lanes = new Float32Array(ROWS); for (let a = 0; a < ROWS; a++) { const r = 6 + (a / ROWS) * 20; lanes[a] = -0.3 * Math.exp(-(((r - 12.4) / 0.55) ** 2)) - 0.36 * Math.exp(-(((r - 18.2) / 0.8) ** 2)) + 0.1 * Math.exp(-(((r - 15) / 1.4) ** 2)) }
const turnsPer = (r: number): number => 0.5 * Math.pow(r / R_ISCO, -1.5)
const r0 = new Int32Array(ROWS), r1 = new Int32Array(ROWS)
const lenses = new Map<number, HoleLens>()
function lensOf(r: number): HoleLens { const k = Math.max(1, Math.round(r * 2) / 2); let l = lenses.get(k); if (!l) { l = buildLens(k); lenses.set(k, l) } return l }
export function sourceAt(l: HoleLens, rho: number): number { const at = 64 + (rho - l.rhoC - 1.25) * 4; if (at < 64) return -1e6; const i = Math.floor(at), w = at - i; return l.f[i] * (1 - w) + l.f[i + 1] * w }
/* The sky behind a quiet hole: a dim band of dust and starlight, drifting, seen through the lens. Baked tile of 128 x 128. */
const SK = 128, band = new Float32Array(SK * SK)
{ const v = (i: number, j: number, n: number, s: number): number => u(s + (((i % n) + n) % n) * 977, ((j % n) + n) % n); const n2 = (x: number, y: number, n: number, s: number): number => { const i = Math.floor(x), j = Math.floor(y), a = sm(0, 1, x - i), b = sm(0, 1, y - j); return (v(i, j, n, s) * (1 - a) + v(i + 1, j, n, s) * a) * (1 - b) + (v(i, j + 1, n, s) * (1 - a) + v(i + 1, j + 1, n, s) * a) * b }
  for (let y = 0; y < SK; y++) for (let x = 0; x < SK; x++) band[y * SK + x] = n2(x / 16, y / 16, 8, 3) * 0.55 + n2(x / 8, y / 8, 16, 7) * 0.3 + n2(x / 4, y / 4, 32, 9) * 0.15 }
const DUST = [C.void, C.abyss, C.deep, C.navy, C.indigo, C.slate, C.steel] as const
/* Where each pixel round a quiet hole looks: worked out once per size and tilt, then only the tile is read. */
interface SkyMap { key: string; n: number; dx: Int16Array; dy: Int16Array; tx: Float32Array; ty: Uint8Array; lit: Float32Array }
let sky: SkyMap | null = null
export function skyMap(r: number, axis: number): SkyMap {
  const turn = Math.round(axis * 100) / 100, key = r + ':' + turn; if (sky?.key === key) return sky
  const l = lensOf(r), R = r * 5.2, c = Math.cos(turn + Math.PI / 2), s = Math.sin(turn + Math.PI / 2), k = (24 / r) * 0.75, w = Math.ceil(R), cap = (2 * w + 1) ** 2
  const m: SkyMap = { key, n: 0, dx: new Int16Array(cap), dy: new Int16Array(cap), tx: new Float32Array(cap), ty: new Uint8Array(cap), lit: new Float32Array(cap) }
  for (let y = -w; y <= w; y++) for (let x = -w; x <= w; x++) {
    const dx = x + 0.5, dy = y + 0.5, rho = Math.hypot(dx, dy); if (rho > R || rho < r + 0.5) continue
    const f = sourceAt(l, rho) / rho, a = dx * f, b = dy * f, X = (a * c + b * s) * k, Y = (-a * s + b * c) * k, far = Math.abs(X) > 900 || Math.abs(Y) > 900, n = m.n++
    m.dx[n] = x; m.dy[n] = y; m.tx[n] = far ? 0 : X + 400 * SK; m.ty[n] = far ? 0 : Math.floor(Y + 400 * SK) & 127; m.lit[n] = far ? 0 : (Math.exp(-((Y / 26) ** 2)) * 0.62 + 0.06) * (1 - sm(0.5, 1, rho / R)) * 0.92
  }
  sky = m; return m
}
function quietSky(fb: Framebuffer, cx: number, cy: number, h: Hole, share: number): void {
  const m = skyMap(h.r, h.axis), p0 = (h.t / T) % 1, p1 = (p0 + 0.5) % 1, w0 = 1 - Math.abs(2 * p0 - 1), w1 = 1 - w0, d0 = (p0 - 0.5) * 34, d1 = (p1 - 0.5) * 34 + 51, nm = 1 / Math.hypot(w0, w1)
  for (let i = 0; i < m.n; i++) {
    const x = cx + m.dx[i], y = cy + m.dy[i]; if (x < 0 || y < 0 || x >= fb.width || y >= fb.height) continue
    const o = y * fb.width + x; if (share >= 1) { fb.pixels[o] = C.void; fb.emissive[o * 3] = fb.emissive[o * 3 + 1] = fb.emissive[o * 3 + 2] = 0 }
    const g = m.lit[i] * share; if (g < 0.012) continue
    const row = m.ty[i] * SK, n = ((band[row + (Math.floor(m.tx[i] + d0) & 127)] - 0.5) * w0 + (band[row + (Math.floor(m.tx[i] + d1) & 127)] - 0.5) * w1) * nm + 0.5
    const col = pick(DUST, g * (0.05 + 2.5 * n * n), x, y, 0.9); if (col > C.abyss) fb.pixels[o] = col
  }
}
/* Stars that drift behind the hole; each is drawn through the lens as one or two images, stretched into arcs, a whole ring when it passes straight behind. */
function driftStars(fb: Framebuffer, cx: number, cy: number, h: Hole): void {
  const l = lensOf(h.r), n = 110, c = Math.cos(h.axis + Math.PI / 2), s = Math.sin(h.axis + Math.PI / 2), S = h.r / 24
  for (let i = 0; i < n + 3; i++) {
    const hero = i >= n, q = (h.t / T + (hero ? (i - n) / 3 : u(77, i))) % 1, fade = Math.min(1, 6 * Math.min(q, 1 - q))
    const X = ((hero ? 0 : (u(78, i) - 0.5) * 300) + (q - 0.5) * (hero ? 74 : 34)) * S, Y = (hero ? [1.5, -5, 7][i - n] : (u(79, i) - 0.5) * 270) * S
    const a = X * c - Y * s, b = X * s + Y * c, y = Math.hypot(a, b); if (y < 0.05) continue
    const col = hero ? C.starWhiteBlue : [C.slate, C.steel, C.steel, C.haze, C.mist][Math.floor(u(80, i) * 5)]
    for (const sg of [1, -1]) {
      if (sg < 0 && !hero && y > h.r * 1.5) continue; let lo = l.rhoC + 0.05, hi = l.rhoC + 400; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (sourceAt(l, m) < sg * y) lo = m; else hi = m }
      const rho = (lo + hi) / 2; if (rho > h.r * 7) continue
      const arc = Math.min(Math.PI, (hero ? 1.5 : 0.45) * Math.max(0.35, S) / y), ps = Math.atan2(b * sg, a * sg), len = arc * rho
      if (sg < 0 && (rho < l.rhoC * 1.22 + 1 || (!hero && y > h.r * 1.5))) continue
      const steps = Math.max(0, Math.ceil(len * 1.6))
      for (let k = -steps; k <= steps; k++) { const e = steps ? k / steps : 0, an = ps + e * arc, lit = fade * (1 - 0.75 * e * e); const cc = hero ? (lit > 0.55 ? C.starWhiteBlue : lit > 0.3 ? C.starBlue : C.steel) : lit > 0.6 ? col : C.slate; dput(fb, cx - 0.5 + rho * Math.cos(an), cy - 0.5 + rho * Math.sin(an), cc, lit * 1.25) }
    }
  }
}
function core(fb: Framebuffer, cx: number, cy: number, h: Hole, lit: boolean): void {
  const R = Math.max(1, h.r), tone = discTone(h.lambda), turn = h.axis + Math.PI / 2, c = Math.cos(turn), s = Math.sin(turn), sense = h.lambda < 0 ? -1 : 1, om = Math.pow(8, -1.5) * SINI, fx = discFlux(8), ramp = h.stellar ? BLUE : FIRE
  for (let y = Math.floor(cy - R - 1); y <= cy + R + 1; y++) for (let x = Math.floor(cx - R - 1); x <= cx + R + 1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy); if (d > R + 0.5) continue
    if (d < R - 0.5) { put(fb, x, y, C.void); continue }
    if (lit) { const a = ((dx * c + dy * s) * B_CRIT) / R, g = redshift(8, om * a, sense), v = toneT(Math.log10(fx * g ** 4), tone); put(fb, x, y, pick(ramp, Math.max(0.5, v + 0.12), x, y), 0.2) }
    else { const w = 0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) - (h.t / T) * TAU); put(fb, x, y, R < 5 ? (w > 0.55 ? C.starPale : C.starYellow) : pick([C.sand, C.starYellow, C.starPale], 0.25 + 0.6 * w, x, y), 0.12) }
  }
}
/* At map size a quiet hole keeps two images of far stars circling its rim: the lensing, reduced to what a few pixels can say. */
function smallArcs(fb: Framebuffer, cx: number, cy: number, h: Hole, a0: number): void {
  const R = Math.max(1, h.r) * 1.35 + 1.5, a = (h.t / T) * TAU + h.axis
  for (const [k, w, c0, c1] of [[0, 0.62, C.starWhiteBlue, C.starBlue], [2.6, 0.3, C.haze, C.steel], [4.2, 0.16, C.steel, C.slate]] as const) for (let q = -w; q <= w; q += 0.5 / R) dput(fb, cx - 0.5 + R * Math.cos(a + k + q), cy - 0.5 + R * Math.sin(a + k + q), Math.abs(q) < w * 0.45 ? c0 : c1, a0 * 1.01)
}
/* In-plane polar (R in M, angle) to screen, no lensing: for what lies beyond the disc table. */
export function plane(h: Hole, cx: number, cy: number, r: number, f: number): [number, number, number] { const s = h.r / B_CRIT, turn = h.axis + Math.PI / 2, X = r * Math.cos(f) * s, Y = -r * Math.sin(f) * COSI * s; return [cx + X * Math.cos(turn) - Y * Math.sin(turn), cy + X * Math.sin(turn) + Y * Math.cos(turn), Math.sin(f)] }
/* A torn star's gas in the disc plane: one arm that winds in from the rim, clumped, over a young lopsided ring. Returns the ramp share, below 0 for nothing. */
let armed = false
function tornAt(r: number, f: number, h: Hole): number {
  const a0 = h.torn!.angle, w = Math.log(26 / r) * 2.6, d = (((f - a0 - w) % TAU) + TAU + Math.PI) % TAU - Math.PI, half = 0.5 * Math.pow(26 / r, 0.35)
  const run = ((Math.log(26 / r) * 2.2 + (h.t / T) * 4) % 1 + 1) % 1, clump = 0.16 * Math.sin(run * TAU)
  const arm = d > -half && d < half * 1.6 ? 1 - (d < 0 ? -d / half : d / (half * 1.6)) : -1
  const ring = r < 12.5 ? 0.46 - 0.14 * Math.cos(f - a0 - (h.t / T) * TAU * 2) - Math.abs(r - 8.6) * 0.09 : -1, lane = Math.sin(d / half * 5 + r * 0.5) * 0.12
  const av = arm > 0 ? 0.3 + 0.42 * arm + clump + lane : -1; armed = av > ring && r > 8; return Math.max(av, ring)
}
function disc(fb: Framebuffer, cx: number, cy: number, h: Hole, share: number): void {
  const table = holeLadder.best(rungIndexFor(h.r)).table, tone = discTone(h.lambda); if (!tone.on || table.w === 0) return
  const k = table.size / h.r, turn = h.axis + Math.PI / 2, c = Math.cos(turn) * k, s = Math.sin(turn) * k, sense = h.lambda < 0 ? -1 : 1, logs = sense > 0 ? table.logP : table.logM
  const p0 = (h.t / T) % 1, p1 = (p0 + 0.5) % 1, w0 = 1 - Math.abs(2 * p0 - 1), w1 = 1 - w0, nm = 1 / Math.hypot(w0, w1), wispy = Math.abs(h.lambda) < 0.01
  for (let a = 0; a < ROWS; a++) { const w = turnsPer(6 + ((a + 0.5) / ROWS) * 20) * T * sense; r0[a] = Math.round((p0 - 0.5) * w * 256) & 255; r1[a] = (Math.round((p1 - 0.5) * w * 256) + 97) & 255 }
  const spot = ((h.t / 3) * sense * 256) & 255, reach = Math.hypot(Math.max(-table.x0, table.x0 + table.w), Math.max(-table.y0, table.y0 + table.h)) / k + 1, amp = (wispy ? 0.62 : 0.3) * Math.min(1, 0.4 + h.r / 14), rr0 = (h.r - 0.5) ** 2, rr1 = (h.r + 0.5) ** 2
  for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(fb.height - 1, cy + reach); y++) for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(fb.width - 1, cx + reach); x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, i = Math.floor(dx * c + dy * s) - table.x0, j = Math.floor(-dx * s + dy * c) - table.y0
    if (i < 0 || j < 0 || i >= table.w || j >= table.h) continue
    const cell = j * table.w + i, cov = table.cover[cell]; if (cov === 0) continue
    const q = thr(x, y); if (share < 1 && share <= q) continue
    if (table.order[cell] > 0) { const d2 = dx * dx + dy * dy; if (d2 >= rr0 && d2 <= rr1) continue }
    const r = table.rMid[cell], a = Math.min(ROWS - 1, Math.max(0, Math.floor(((r - 6) / 20) * ROWS))), z = table.azi[cell]
    let v = (logs[cell] + tone.shift) / 2
    const g = (gas[a * 256 + ((z - r0[a]) & 255)] * w0 + gas[a * 256 + ((z - r1[a]) & 255)] * w1) * nm
    if (h.torn) { const b = tornAt(r, (z / 256) * TAU * sense, h); if (b < 0) continue; v = armed ? v * 0.28 + b * 0.78 + g * 0.3 : v * 0.5 + b * 0.72 + g * 0.24 }
    else {
      v += g * amp + (wispy ? 0.06 : lanes[a] * Math.min(1, h.r / 6))
      if (!wispy) { let dz = Math.abs(((z - spot + 128) & 255) - 128) / 256; dz = Math.exp(-((dz / 0.07) ** 2) - (((r - 8.4) / 1.5) ** 2)); v += dz * 0.42 }
    }
    if (wispy && v < 0.17) continue
    if (v < 0 ? cov * (1 + v / 0.22) <= q : cov < 1 && cov <= thr(x + 1, y + 2)) continue
    const cool = h.stellar && r > 11 + 5 * (q - 0.5), ramp = h.torn ? (armed ? h.torn.tone : FIRE) : h.stellar && !cool ? BLUE : FIRE
    put(fb, x, y, pick(ramp, Math.min(wispy ? 0.52 : 1, v + (cool ? -0.04 : 0.02)), x, y), v > 0.45 ? 0.5 * (v - 0.45) : 0)
  }
}
/* A jet: a bright narrow throat that opens, two strands twisting round it, and knots that travel out. */
function jet(fb: Framebuffer, cx: number, cy: number, h: Hole, front: boolean): void {
  const S = h.r / B_CRIT, sg = front ? 1 : -1, ux = Math.cos(h.axis) * sg, uy = Math.sin(h.axis) * sg, start = front ? 1.6 * S : h.r + 0.5, zEnd = 52, end = zEnd * S, dim = (front ? 1 : 0.62) * (h.jet ?? 0), M = Math.ceil(end + 8), far = 1.22 * (0.16 + 0.42 * Math.pow(zEnd, 0.68))
  const x0 = Math.max(0, Math.floor(Math.min(cx, cx + ux * end) - 9 * S - 3)), x1 = Math.min(fb.width - 1, Math.ceil(Math.max(cx, cx + ux * end) + 9 * S + 3)), y0 = Math.max(0, Math.floor(Math.min(cy, cy + uy * end) - 9 * S - 3)), y1 = Math.min(fb.height - 1, Math.ceil(Math.max(cy, cy + uy * end) + 9 * S + 3)); void M
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, al = dx * ux + dy * uy; if (al < start || al > end) continue
    if (!front && dx * dx + dy * dy < (h.r + 0.5) ** 2) continue
    const z = al / S, ac = (dx * -uy + dy * ux) / S; if (Math.abs(ac) > far * Math.min(1, 0.34 + z / 40) + 0.6 / S) continue
    const W = 0.16 + 0.42 * Math.pow(Math.max(0, z - (front ? 1.6 : 4)), 0.68), ph = z * 0.34 - (h.t / T) * TAU * 3
    const wob = 0.22 * W * Math.sin(z * 0.2 - (h.t / T) * TAU), q = Math.abs(ac - wob) / (W + 0.5 / S); if (q > 1) continue
    const s1 = Math.exp(-(((ac / W - 0.62 * Math.sin(ph)) / 0.3) ** 2)), s2 = Math.exp(-(((ac / W + 0.62 * Math.sin(ph)) / 0.3) ** 2)) * 0.6
    const kn = ((z / 13 - (h.t / T) * 4) % 1 + 1) % 1, knot = Math.exp(-(((kn - 0.5) / 0.13) ** 2)) * Math.exp(-((q / 0.75) ** 2))
    const fall = 1 / (1 + z / 26) * (1 - sm(0.72, 1, z / zEnd)), v = dim * fall * (1.0 * Math.exp(-((q / 0.34) ** 2)) + 0.5 * Math.max(s1, s2) + 0.75 * knot + 0.16 * (1 - q))
    if (v < 0.13 + 0.16 * thr(x + 1, y + 2)) continue
    put(fb, x, y, pick(JET, v * 0.95, x, y), 0.32 * Math.min(1, v))
  }
}
/* Gas from a torn star that is still outside the disc table: the long tail it falls in on, and the fan that escapes. */
function tail(fb: Framebuffer, cx: number, cy: number, h: Hole): void {
  const S = h.r / B_CRIT, tn = h.torn!, n = Math.ceil(50 * S * 3)
  for (const out of [true, false]) for (let i = 0; i < n; i++) {
    const q = i / n, r = out ? 14 + 66 * q : 25.5 + 50 * q, f = out ? tn.angle + 2.75 + 0.75 * q : tn.angle - 1.05 * Math.pow(q, 0.7), wd = out ? (0.7 + 5.5 * q) * S * 0.55 : (1.6 + 4 * q) * S * 0.62
    const run = (((out ? -q * 3 : q * 3) + (h.t / T) * 4) % 1 + 1) % 1, lit = (0.62 + 0.22 * Math.sin(run * TAU)) * (1 - 0.75 * q) * (out ? 0.62 : 1)
    const [x, y] = plane(h, cx, cy, r, f), [x2, y2] = plane(h, cx, cy, r + 1, f + (out ? 0.011 : -0.02)), L = Math.hypot(x2 - x, y2 - y) || 1, nx = -(y2 - y) / L, ny = (x2 - x) / L; if (x < -wd - 2 || y < -wd - 2 || x > fb.width + wd + 2 || y > fb.height + wd + 2) continue
    for (let k = -wd; k <= wd; k += 0.6) { const e = 1 - Math.abs(k) / (wd + 0.4), v = lit * (0.35 + 0.65 * e); if (e * 1.5 * (1 - 0.6 * q) > thr(Math.round(x + nx * k), Math.round(y + ny * k))) put(fb, x + nx * k - 0.5, y + ny * k - 0.5, pick(tn.tone, v, Math.round(x + nx * k), Math.round(y + ny * k)), v * 0.2) }
  }
}
/* A companion star in the disc's own plane, pulled to a point toward the hole; its gas falls in a curved stream and lights the rim where it lands. */
function mate(fb: Framebuffer, cx: number, cy: number, h: Hole): void {
  const m = h.mate!, mx = cx + m.x, my = cy + m.y, D = Math.hypot(m.x, m.y), ux = -m.x / D, uy = -m.y / D, R = m.r
  const turn = h.axis + Math.PI / 2, side = m.x * Math.cos(turn) + m.y * Math.sin(turn) > 0 ? 1 : -1
  const [ex, ey] = plane(h, cx, cy, 22.5, side > 0 ? -0.42 : Math.PI + 0.42), sx = mx + ux * R * 1.3, sy = my + uy * R * 1.3, L = Math.hypot(ex - sx, ey - sy), dn = Math.sin(turn + Math.PI / 2), bx = (sx + ex) / 2 + Math.cos(turn + Math.PI / 2) * L * 0.16, by = (sy + ey) / 2 + dn * L * 0.16
  const n = Math.ceil(L * 2.2) + 1
  for (let i = 0; i <= n; i++) { const q = i / n, a = (1 - q) ** 2, b = 2 * q * (1 - q), c = q * q, x = a * sx + b * bx + c * ex, y = a * sy + b * by + c * ey, w = Math.max(0.5, R * (0.17 - 0.07 * q)), run = ((q * 3 - (h.t / T) * 6) % 1 + 1) % 1, v = 0.5 + 0.22 * Math.sin(run * TAU) + 0.2 * q; for (let k = -w; k <= w; k += 0.6) put(fb, x + uy * k - 0.5, y - ux * k - 0.5, pick(m.tone, v * (1 - 0.35 * Math.abs(k) / w), Math.round(x + uy * k), Math.round(y - ux * k)), 0.12) }
  const hr = Math.max(0.6, h.r * 0.36), c = Math.cos(turn), s = Math.sin(turn), beat = 0.12 * Math.sin((h.t / T) * TAU * 3)
  for (let y = Math.floor(ey - hr * 2); y <= ey + hr * 2; y++) for (let x = Math.floor(ex - hr * 2); x <= ex + hr * 2; x++) { const dx = x + 0.5 - ex, dy = y + 0.5 - ey, d = Math.hypot((dx * c + dy * s) / 1.7, -dx * s + dy * c) / hr; if (d < 1) { const v = 1.15 - d + beat; if (v > 0.1 + 0.3 * thr(x, y)) put(fb, x, y, pick([C.starOrange, C.starYellow, C.starPale, C.white, C.white], v, x, y), 0.4 * v) } }
  for (let y = Math.max(0, Math.floor(my - R * 1.6)); y <= Math.min(fb.height - 1, my + R * 1.6); y++) for (let x = Math.max(0, Math.floor(mx - R * 1.6)); x <= Math.min(fb.width - 1, mx + R * 1.6); x++) {
    const dx = x + 0.5 - mx, dy = y + 0.5 - my, al = dx * ux + dy * uy, ac = Math.abs(dx * uy - dy * ux); if (al < -R || al > R * 1.4 || ac > R * 1.3 + 0.2) continue
    const lim = al > 0 ? R * Math.pow(Math.max(0, 1 - al / (R * 1.4)), 0.62) * (1 + 0.25 * (al / R)) : Math.sqrt(Math.max(0, R * R - al * al))
    if (ac > lim + 0.2 || al < -R || al > R * 1.4) continue
    const mu = Math.sqrt(Math.max(0, 1 - (ac / (lim + 0.5)) ** 2 * 0.9 - (al < 0 ? (al / R) ** 2 * 0.6 : 0))), face = 0.16 * (al / R)
    const g = R > 5 ? band[((Math.floor((dy / R + 2) * 30) & 127) * SK) + (Math.floor((dx / R + 2) * 30 + (h.t / T) * SK) & 127)] - 0.5 : 0
    put(fb, x, y, pick(m.tone, 0.24 + 0.44 * mu + face + g * 0.55, x, y), 0.12 * mu)
  }
}
export function drawHole(fb: Framebuffer, cx: number, cy: number, h: Hole): void {
  cx = Math.round(cx); cy = Math.round(cy)
  const lit = discTone(h.lambda).on, share = Math.min(1, Math.max(0, (h.r - 0.6) / 0.4)), big = sm(6, 11, h.r)
  if (!lit && big > 0) { quietSky(fb, cx, cy, h, big); driftStars(fb, cx, cy, h) }
  if (h.torn && share > 0) tail(fb, cx, cy, h)
  const mateFar = h.mate !== undefined
  core(fb, cx, cy, h, lit)
  if ((h.jet ?? 0) > 0 && share > 0) jet(fb, cx, cy, h, false)
  if (lit && share > 0) disc(fb, cx, cy, h, share)
  if (mateFar) mate(fb, cx, cy, h)
  if ((h.jet ?? 0) > 0 && share > 0) jet(fb, cx, cy, h, true)
  if (!lit && big < 1) smallArcs(fb, cx, cy, h, 1 - big)
}
