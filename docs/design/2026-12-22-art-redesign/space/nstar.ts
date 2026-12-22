/* Redesign A: map bodies as small baked stamps. A stamp is keyed by kind, tone bucket, size step, phase and variant; the frame only copies its pixels. */
import { Framebuffer } from './src/render/framebuffer'
import { bayer } from './src/render/dither'
import { C, PALETTE_RGB } from './src/render/palette'
import { starTone, twinkleWave } from './src/render/stars'
import { hash32 } from './src/sim/rng'
const U = 1 / 4294967296
const h = (a: number, b: number): number => hash32(a, b) * U
export interface Stamp { n: number; dx: Int8Array; dy: Int8Array; c: Uint8Array; r: number }
export interface Halo { R: number; f: Float32Array }
const COOL = [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white]
const HOT = [C.steel, C.starBlue, C.starWhiteBlue, C.white, C.white]
export function pick(ramp: readonly number[], v: number, x: number, y: number): number {
  const c = Math.min(ramp.length - 1.001, Math.max(0, v)); const i = Math.floor(c)
  return c - i > bayer(x, y) ? ramp[i + 1] : ramp[i]
}
/* Size follows mass: six steps from a red dwarf to a blue star, today's 5 px at a Sun's mass. */
export function sizeOf(mass: number): number { return mass < 2 ? 2.5 : mass < 5 ? 3.5 : mass < 9 ? 4.5 : mass < 18 ? 5.5 : mass < 45 ? 6.5 : 7.5 }
export type P = Map<number, [number, number, number]>
const key = (x: number, y: number): number => (y + 100) * 256 + x + 100
const put = (p: P, x: number, y: number, c: number): void => { p.set(key(x, y), [x, y, c]) }
function toStamp(p: P, r: number): Stamp {
  const v = [...p.values()]
  return { n: v.length, dx: Int8Array.from(v, (q) => q[0]), dy: Int8Array.from(v, (q) => q[1]), c: Uint8Array.from(v, (q) => q[2]), r }
}
/* A ball of light: hot middle, its own colour, a cooler rim; the tone moves in between palette steps by dither, so two masses never share one flat colour. */
function ball(p: P, r: number, pos: number, ox = 0, oy = 0, spots = 0, seed = 0): void {
  const hot = pos > 4.35
  const n = Math.ceil(r)
  /* A cool star keeps its red or orange body; only from a Sun up is the middle nearly white. */
  const up = (pos < 2.3 ? 0.55 : pos < 3 ? 0.72 : 0.95) * (r < 2 ? 0.45 : 1), down = pos > 3.45 && !hot ? 0.62 : 1
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
    const d = Math.hypot(x, y) / r
    if (d > 1) continue
    const f = d < 0.3 ? 0.95 : d < 0.66 ? 0.95 - (d - 0.3) * 2.7 : -0.02 - (d - 0.66) * 4.9
    const c = hot ? pick(HOT, 2.05 + f * 1.05 - (pos - 4.4) * 0.35, x + ox, y + oy) : pick(COOL, pos + 1 + (f > 0 ? f * up : f * down) * 1.15, x + ox, y + oy)
    put(p, x + ox, y + oy, c)
  }
  /* One spot group off centre, on the seed's side: never two side by side, which reads as a face. */
  if (spots > 0) {
    const a = h(seed, 31) * 6.28, q = r * 0.48, x = Math.round(Math.cos(a) * q), y = Math.round(Math.sin(a) * q)
    put(p, x + ox, y + oy, C.maroon)
    if (spots > 1) { put(p, x + 1 + ox, y + oy, C.rust); put(p, x + ox, y + 1 + oy, C.maroon); if (r > 4) put(p, x + 1 + ox, y + 1 + oy, C.rust) }
  }
}
/* Light that leaves the disc: a broken ring of short streamers on a Sun, four lens spikes on a hot star. Never over the disc. */
function corona(p: P, r: number, pos: number, seed: number, grow: number): void {
  const under = (x: number, y: number, c: number): void => { if (!p.has(key(x, y))) put(p, x, y, c) }
  if (pos > 3.55) {
    const hot = pos > 4.35
    const len = Math.round((hot ? 4 : 2) + (hot ? 4 : 3) * grow)
    const ramp = hot ? [C.white, C.starWhiteBlue, C.starBlue, C.steel] : [C.starPale, C.starYellow, C.ember, C.rust]
    const e = Math.floor(r)
    for (let k = 1; k <= len; k++) { const c = ramp[Math.min(3, Math.floor(((k - 1) / len) * 4))]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) under(a * (e + k), b * (e + k), c) }
    const q = Math.round(r * 0.72) + 1
    if (hot) for (let k = 0; k < 1 + Math.round(grow * 2); k++) for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) under(a * (q + k), b * (q + k), k === 0 ? C.starBlue : C.steel)
    return
  }
  /* A cooler star does not twinkle, it flares: two or three low arches at the edge, only while its twinkle peaks. */
  const tint = pos > 2.2 ? [C.starRed, C.starDeepRed] : [C.starDeepRed, C.maroon]
  if (grow === 0) return
  const m = pos > 2.2 ? 3 : 2
  for (let k = 0; k < m; k++) {
    const a = ((k + 0.8 * h(seed, 60 + k)) / m) * 6.283, half = (0.8 + 0.8 * h(seed, 80 + k) + 0.6 * grow) / r
    for (let j = -half; j <= half + 0.01; j += 0.25 / r) { const up = 1.05 + 0.9 * grow * (1 - Math.abs(j / half)); under(Math.round(Math.cos(a + j) * (r + up)), Math.round(Math.sin(a + j) * (r + up)), tint[Math.abs(j) < half * 0.6 ? 0 : 1]) }
  }
}
const cache = new Map<string, Stamp>()
export function starStamp(mass: number, sizePx: number, seed: number, spots: number, grow: number): Stamp {
  const pos = Math.round(starTone(mass) * 6 * 4) / 4
  const g = Math.round(grow * 2) / 2
  const k = `s${pos}|${sizePx}|${seed & 7}|${spots}|${g}`
  let s = cache.get(k)
  if (s === undefined) { const p: P = new Map(); ball(p, sizePx, pos, 0, 0, spots, seed & 7); if (sizePx >= 3) corona(p, sizePx, pos, seed & 7, g); s = toStamp(p, sizePx); cache.set(k, s) }
  return s
}
/* A giant: a few huge cells, a lumpy edge, gas coming off; it swells with its fuel used (0.9 to 1). */
export function giantStamp(mass: number, life: number, seed: number, phase: number, zoomPx = 99): Stamp {
  const sw = Math.min(1, Math.max(0, (life - 0.9) / 0.1))
  const r = Math.min(zoomPx, Math.round(2 * (6.5 + 5 * sw + (mass > 18 ? 1.5 : 0))) / 2)
  const ph = Math.floor(phase * 8) & 7
  const k = `g${r}|${seed & 15}|${ph}`
  let s = cache.get(k)
  if (s !== undefined) return s
  const p: P = new Map(); const sd = seed & 15
  const N = 7, cells: [number, number, number][] = []
  for (let i = 0; i < N; i++) { const a = (i / N) * 6.283 * 2.4 + h(sd, i) * 1.2, q = i === 0 ? 0.15 : 0.35 + 0.45 * h(sd, i + 20); cells.push([Math.cos(a) * q, Math.sin(a) * q, 0.75 + 0.35 * Math.sin(ph * 0.785 + i * 2.1)]) }
  const n = Math.ceil(r + 4)
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
    const a = Math.atan2(y, x), d = Math.hypot(x, y)
    const edge = r * (1 + 0.022 * Math.sin(3 * a + sd) + 0.03 * Math.sin(7 * a + sd * 2.3 + ph * 0.785))
    if (d > edge) {
      const w = Math.sin(2 * a + sd * 1.7) + 0.6 * Math.sin(5 * a + sd) ; const o = (d - edge) / 4
      if (w > 0.55 && (1 - o) * 0.62 > bayer(x, y)) put(p, x, y, o < 0.35 ? C.starDeepRed : C.maroon)
      continue
    }
    let b1 = 9, b2 = 9, hot = 0
    for (const [cx, cy, g] of cells) { const q = Math.hypot(x / r - cx, y / r - cy); if (q < b1) { b2 = b1; b1 = q; hot = g } else if (q < b2) b2 = q }
    const m = Math.sqrt(Math.max(0, 1 - (d / edge) ** 2))
    const lane = Math.min(1, (b2 - b1) / 0.16)
    put(p, x, y, pick(COOL, 0.75 + 1.45 * m + 1.5 * lane * hot * (1 - b1) * (0.3 + 0.7 * m) - (1 - lane) * 0.5, x, y))
  }
  s = toStamp(p, r); cache.set(k, s); return s
}
/* A young star still gathering: a small red ball in a tilted dust ring, two short jets. */
export function youngStamp(mass: number, seed: number): Stamp {
  const k = `y${Math.round(starTone(mass) * 12)}|${seed & 7}`
  let s = cache.get(k); if (s) return s
  const p: P = new Map(); const t = (h(seed & 7, 1) - 0.5) * 1.1, co = Math.cos(t), si = Math.sin(t)
  const disc = (near: boolean): void => { for (let y = -9; y <= 9; y++) for (let x = -10; x <= 10; x++) { const u = x * co + y * si, v = (-x * si + y * co) / 0.32; if (near !== v > 0) continue; const d = Math.hypot(u, v); if (d < 5 || d > 9.6) continue; const l = 1 - (d - 5) / 4.6; if (0.35 + l * 0.8 > bayer(x, y)) put(p, x, y, l > 0.62 ? C.ember : l > 0.3 ? C.rust : C.maroon) } }
  disc(false); ball(p, 3.5, Math.min(3, starTone(mass) * 6)); disc(true)
  for (let j = 4; j <= 9; j++) for (const g of [1, -1]) { const x = Math.round(si * j * g), y = Math.round(-co * j * g); if (!p.has(key(x, y)) && (j < 7 || (j & 1))) put(p, x, y, j < 6 ? C.ice : j < 8 ? C.cyan : C.teal) }
  s = toStamp(p, 6); cache.set(k, s); return s
}
/* Two stars are two stars on the map too: the lesser one beside the greater, on the side its orbit puts it. */
export function pairStamp(mA: number, mB: number, angle: number, wide: boolean): Stamp {
  const step = Math.round((angle / 6.283) * 12)
  const k = `p${Math.round(starTone(mA) * 16)}|${Math.round(starTone(mB) * 16)}|${step}|${wide}`
  let s = cache.get(k); if (s) return s
  const p: P = new Map(); const rA = Math.min(4.5, sizeOf(mA)), rB = Math.max(1.5, Math.min(rA - 1, sizeOf(mB) - 2)); const q = rA + rB + (wide ? 2 : -0.4); const a = (step / 12) * 6.283
  const bx = Math.round(Math.cos(a) * q * 0.62), by = Math.round(Math.sin(a) * q * 0.62), ax = bx - Math.round(Math.cos(a) * q), ay = by - Math.round(Math.sin(a) * q)
  if (Math.sin(a) < 0) { ball(p, rB, starTone(mB) * 6, bx, by); ball(p, rA, starTone(mA) * 6, ax, ay) } else { ball(p, rA, starTone(mA) * 6, ax, ay); ball(p, rB, starTone(mB) * 6, bx, by) }
  s = toStamp(p, rA); cache.set(k, s); return s
}
export function dwarfStamp(age: number): Stamp {
  const hot = age < 60 ? 0 : age < 400 ? 1 : age < 1500 ? 2 : 3
  const k = `w${hot}`; let s = cache.get(k); if (s) return s
  const p: P = new Map()
  const set = [[C.white, C.ice, C.starBlue], [C.white, C.starWhiteBlue, C.haze], [C.starPale, C.starYellow, C.rockyDust], [C.starYellow, C.starOrange, C.rust]][hot]
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) put(p, x, y, x && y ? set[1] : set[0])
  for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) put(p, a, b, set[2])
  if (hot === 0) for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) put(p, a, b, C.steel)
  s = toStamp(p, 1.5); cache.set(k, s); return s
}
export function neutronStamp(pulsar: boolean, angle: number): Stamp {
  const st = Math.round((angle / Math.PI) * 16) & 15
  const k = pulsar ? `n${st}` : 'n'; let s = cache.get(k); if (s) return s
  const p: P = new Map()
  if (pulsar) {
    const a = (st / 16) * Math.PI, c = Math.cos(a), n = Math.sin(a)
    for (const g of [1, -1]) for (let j = 2; j <= 10; j += 0.5) { const w = 0.3 + j * 0.16; for (let q = -w; q <= w; q += 0.5) { const x = Math.round(g * c * j - n * q), y = Math.round(g * n * j + c * q); if (1.15 - j / 10 > bayer(x, y)) put(p, x, y, j < 4 ? C.ice : j < 7 ? C.cyan : C.teal) } }
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) put(p, x, y, x && y ? C.ice : C.white)
  } else { for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (!(x && y)) put(p, x, y, C.steel); put(p, 0, 0, C.mist) }
  s = toStamp(p, 1.5); cache.set(k, s); return s
}
/* A lost world: a dark ball with a thin lit edge, tinted by what it is made of. */
export function rogueStamp(kind: 'rock' | 'ice' | 'gas'): Stamp {
  const k = `r${kind}`; let s = cache.get(k); if (s) return s
  const p: P = new Map(); const r = kind === 'gas' ? 3.5 : 2.5, n = Math.ceil(r)
  const [rim, mid, body, dark] = kind === 'rock' ? [C.rock, C.darkRock, C.navy, C.deep] : kind === 'ice' ? [C.ice, C.cyan, C.indigo, C.deep] : [C.orchid, C.violet, C.plum, C.deep]
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const d = Math.hypot(x, y); if (d > r) continue; const l = (-x * 0.72 - y * 0.69) / r + (d / r) * 0.25; put(p, x, y, l > 0.92 ? rim : l > 0.66 ? mid : l > 0.2 && 0.6 > bayer(x, y) ? body : dark) }
  if (kind === 'gas') for (let x = -n; x <= n; x++) for (const y of [0, 2]) { const q = p.get(key(x, y)); if (q && q[2] === dark) put(p, x, y, body) }
  s = toStamp(p, r); cache.set(k, s); return s
}
export function blit(fb: Framebuffer, sx: number, sy: number, s: Stamp, dim = 1): void {
  const cx = Math.round(sx), cy = Math.round(sy), W = fb.width, H = fb.height, px = fb.pixels
  for (let i = 0; i < s.n; i++) { const x = cx + s.dx[i], y = cy + s.dy[i]; if (x < 0 || y < 0 || x >= W || y >= H || (dim < 1 && dim <= bayer(x, y))) continue; px[y * W + x] = s.c[i] }
}
const halos = new Map<number, Float32Array>()
/* The halo's falloff is a table, not a square root per pixel. */
export function glow(fb: Framebuffer, sx: number, sy: number, R: number, index: number, strength: number): void {
  R = Math.round(R); let f = halos.get(R); const n = 2 * R + 1
  if (!f) { f = new Float32Array(n * n); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const q = 1 - Math.hypot(x, y) / R; f[(y + R) * n + x + R] = q > 0 ? q * q : 0 } halos.set(R, f) }
  const cx = Math.round(sx), cy = Math.round(sy), W = fb.width, H = fb.height, em = fb.emissive
  const r = (PALETTE_RGB[index * 3] / 255) * strength, g = (PALETTE_RGB[index * 3 + 1] / 255) * strength, b = (PALETTE_RGB[index * 3 + 2] / 255) * strength
  const x0 = Math.max(0, cx - R), x1 = Math.min(W - 1, cx + R)
  for (let y = Math.max(0, cy - R); y <= Math.min(H - 1, cy + R); y++) { let i = (y - cy + R) * n + x0 - cx + R, o = (y * W + x0) * 3; for (let x = x0; x <= x1; x++, i++, o += 3) { const q = f[i]; if (q > 0) { em[o] += r * q; em[o + 1] += g * q; em[o + 2] += b * q } } }
}
const TONES = [C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.starWhiteBlue, C.starBlue]
export function newStar(fb: Framebuffer, sx: number, sy: number, radiusPx: number, mass: number, realTime: number, id: number, spotCover = 0, dim = 1): void {
  const cap = sizeOf(mass)
  const size = radiusPx < 1.5 ? 0.5 : Math.min(cap, Math.max(1.5, Math.round(radiusPx * (cap / 5.5) - 0.5) + 0.5))
  const w = twinkleWave(id, realTime)
  const grow = w > 0.9 ? (w - 0.9) * 10 : 0
  const tone = starTone(mass)
  if (size < 1) { fb.set(Math.round(sx), Math.round(sy), TONES[Math.round(tone * 6)]) } else blit(fb, sx, sy, starStamp(mass, size, id, size > 3 ? (spotCover > 0.1 ? 3 : spotCover > 0.015 ? 1 : 0) : 0, size > 3 ? grow : 0), dim)
  glow(fb, sx, sy, 4 + 3 * size, TONES[Math.round(tone * 6)], (0.3 + 0.4 * Math.log10(1 + mass)) * dim * (1 + 0.15 * w))
}
export function newGiant(fb: Framebuffer, sx: number, sy: number, radiusPx: number, mass: number, life: number, realTime: number, id: number): void {
  const s = giantStamp(mass, life, id, (realTime / 9 + h(id, 5)) % 1, radiusPx * 2.5)
  blit(fb, sx, sy, s); glow(fb, sx, sy, 6 + 3.2 * s.r, C.starOrange, 0.85)
}
