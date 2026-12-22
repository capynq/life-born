/* Redesign C: what a dying star leaves. One cloud is baked per event (128 x 128, about its centre) from the star that died; every frame only scales and dithers it. */
import { Framebuffer } from './src/render/framebuffer'
import { bayer } from './src/render/dither'
import { C, PALETTE_RGB } from './src/render/palette'
import { hash32 } from './src/sim/rng'
import { pick, glow } from './nstar'
const U = 1 / 4294967296, TAU = 6.283185
const h = (a: number, b: number): number => hash32(a, b) * U
export const TN = 128
export type Shape = 'neutron' | 'hole' | 'ia' | 'ring' | 'lobes' | 'hourglass' | 'eye' | 'nova'
export interface Cloud { d: Float32Array; hue: Uint8Array; shape: Shape; ms: number; small?: { n: number; d: Float32Array; hue: Uint8Array }[] }
const RAMPS: readonly (readonly number[])[] = [
  [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow],
  [C.deepTeal, C.teal, C.cyan, C.ice, C.white],
  [C.plum, C.violet, C.orchid, C.starWhiteBlue, C.white],
  [C.indigo, C.steel, C.starBlue, C.starWhiteBlue, C.white],
]
function n3(x: number, y: number, z: number, s: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), a = x - ix, b = y - iy, c = z - iz
  const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c), g = (i: number, j: number, k: number): number => hash32(hash32(hash32(s, ix + i), iy + j), iz + k) * U
  const l = (p: number, q: number, t: number): number => p + (q - p) * t
  return l(l(l(g(0, 0, 0), g(1, 0, 0), u), l(g(0, 1, 0), g(1, 1, 0), u), v), l(l(g(0, 0, 1), g(1, 0, 1), u), l(g(0, 1, 1), g(1, 1, 1), u), v), w)
}
/* Threads: the crest lines of a noise field, bent by a coarser one. */
function threads(x: number, y: number, z: number, f: number, s: number, sharp: number): number {
  const w = (n3(x * f * 0.6, y * f * 0.6, z * f * 0.6, s + 7) - 0.5) * 2.2
  const r = 1 - Math.abs(2 * n3(x * f + w, y * f - w, z * f + w * 0.5, s) - 1)
  return Math.pow(r, sharp)
}
const sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const core0 = (e: number): number => (e < 1 ? Math.sqrt(1 - e * e) : 0)
export function bakeCloud(shape: Shape, seed: number, mass: number): Cloud {
  const t0 = performance.now(), d = new Float32Array(TN * TN), hue = new Uint8Array(TN * TN)
  const heavy = Math.min(1, Math.max(0, (mass - 12) / 45)), tilt = h(seed, 1) * TAU, ct = Math.cos(tilt), st = Math.sin(tilt), lx = Math.cos(h(seed, 2) * TAU), ly = Math.sin(h(seed, 2) * TAU)
  for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
    const x = ((i + 0.5) / TN) * 2.3 - 1.15, y = ((j + 0.5) / TN) * 2.3 - 1.15, r = Math.hypot(x, y), at = j * TN + i
    if (r > 1.14) continue
    let v = 0, c = 0
    if (shape === 'neutron' || shape === 'hole' || shape === 'ia') {
      const side = 1 + (shape === 'hole' ? 0.42 : shape === 'ia' ? 0.04 : 0.2) * ((x * lx + y * ly) / Math.max(0.2, r))
      const lump = (n3((x / Math.max(r, 0.1)) * 2.3 + 5, (y / Math.max(r, 0.1)) * 2.3, 1, seed) - 0.5) * (shape === 'ia' ? 0.05 : 0.2)
      const q = r / (0.9 + lump + (shape === 'hole' ? 0.07 * (side - 1) : 0))
      const limb = q < 1 ? 1 / Math.max(0.28, Math.sqrt(1 - q * q)) : 0
      if (q < 1) {
        const z = Math.sqrt(1 - q * q), nx = x / 0.9, ny = y / 0.9
        if (shape === 'ia') {
          const puff = n3(nx * 6, ny * 6, z * 6, seed) * 0.6 + n3(nx * 12, ny * 12, z * 12, seed + 1) * 0.4
          const back = n3(nx * 7, ny * 7, -z * 7, seed + 2)
          const p2 = n3(nx * 15, ny * 15, z * 15, seed + 4)
          v = (0.06 + sm(0.38, 0.72, puff) * (0.26 + 0.12 * limb) + sm(0.5, 0.8, back) * 0.18) * (0.55 + 0.9 * p2) * (1 - sm(0.9, 1, q) * 0.45); c = n3(nx * 7, ny * 7, z * 7, seed + 5) + 0.45 * (q - 0.62) > 0.5 ? 1 : 0
          if (q > 0.955) { const rim = 0.42 * sm(0.35, 0.65, n3(nx * 3, ny * 3, 0, seed + 9)); if (rim > v) { v = rim; c = 3 } }
        } else {
          const f = 3.1 + heavy, a = threads(nx, ny, z, f, seed, 7), b = threads(nx, ny, -z, f, seed + 11, 7), fine = threads(nx, ny, z, f * 2.1, seed + 23, 6)
          v = (Math.max(a, b * 0.85) * 0.85 + fine * 0.35) * (0.45 + 0.28 * limb) * side * (0.85 + 0.4 * heavy) * (shape === 'hole' ? 0.85 : 1)
          c = 0
          const hollow = shape === 'hole' ? 0.62 : 0.3
          v *= sm(hollow - 0.25, hollow + 0.3, q)
          if (q > 0.8 && a < 0.55) { c = 1; v = Math.max(v, (q - 0.8) * 3 * (0.35 + 0.65 * n3(nx * 5, ny * 5, z * 5, seed + 3)) * side) }
          if (shape === 'neutron' && r < 0.42) { const X = (x * ct + y * st) / 1.35, Y = -x * st + y * ct, e = Math.hypot(X, Y) / 0.27; const wv = 0.5 + 0.5 * Math.sin(e * 15 + n3(x * 9, y * 9, 0, seed) * 3); const g = (1 - e) * (0.55 + 0.6 * wv); if (g > v) { v = g; c = e < 0.55 ? 3 : 2 } const jet = 1 - Math.abs(Y) / 0.36; if (jet > 0 && Math.abs(X) * 1.35 < 0.011 + 0.012 * (1 - jet)) { v = 0.3 + 0.5 * jet; c = 3 } }
        }
      } else if (shape !== 'ia') {
        /* Fingers of debris that outran the shell. */
        const a = Math.atan2(y, x), k = Math.pow(n3(Math.cos(a) * 11, Math.sin(a) * 11, 2, seed + 4), 3) * 2 * side; const e = (q - 1) / (0.03 + 0.2 * k)
        if (e < 1) { v = (1 - e) * (0.35 + k * 0.5); c = k > 0.5 ? 0 : 1 }
      }
    } else if (shape === 'nova') {
      const X = x * ct + y * st, Y = -x * st + y * ct, k = n3(x * 7, y * 7, 0, seed), belt = Math.exp(-(((Math.hypot(X, Y / 0.34) - 0.86) / 0.13) ** 2)), sh = Math.exp(-(((r - 0.86) / 0.1) ** 2))
      v = belt * (0.35 + 0.9 * k) + sh * sm(0.5, 0.75, n3(x * 9, y * 9, 1, seed + 2)); c = belt > sh ? 0 : 1
    } else {
      const X = x * ct + y * st, Y = -x * st + y * ct, wob = (n3(x * 3, y * 3, 0, seed) - 0.5) * 0.1, k = 0.65 + 0.6 * n3(x * 8, y * 8, 2, seed + 1), a = Math.atan2(y, x), comb = 0.6 + 0.4 * Math.sin(a * 26 + n3(x * 4, y * 4, 0, seed) * 8)
      let e = 0
      if (shape === 'ring') e = Math.hypot(X, Y / 0.82) / (0.72 + wob)
      else if (shape === 'eye') e = Math.hypot(X / 1.05, Y / (0.62 + 0.1 * h(seed, 5))) / (0.78 + wob)
      else {
        const l = Math.abs(X), w = shape === 'lobes' ? 0.5 * Math.sin(Math.min(Math.PI, Math.max(0.12, l * 3.0))) + 0.1 : 0.15 + 0.62 * l * l + 0.1 * l
        e = l > 0.98 ? 2 : Math.abs(Y) / (w + wob * 0.6)
        if (shape === 'lobes') e = Math.max(e, l / 0.98)
      }
      const net = threads(X * 1.1, Y * 1.1, 0.5 * core0(e), 4.2, seed + 13, 4)
      const wall = Math.exp(-(((e - 0.93) / 0.1) ** 2)) * (0.45 + 0.6 * net + 0.25 * n3(x * 5, y * 5, 4, seed)), core = e < 1 ? 1 - e : 0
      const fadeEnd = shape === 'hourglass' ? sm(1.02, 0.5, Math.abs(X)) : 1
      if (e < 0.86) { v = (0.1 + 0.2 * e * e + 0.38 * net * (0.4 + 0.6 * e) + (shape === 'eye' ? 0.25 * core * sm(0.4, 0.7, n3(X * 7, Y * 9, 1, seed + 6)) : 0.1 * core)) * k * fadeEnd; c = 1; if (shape === 'eye' && e < 0.28) v *= 0.35 }
      if (wall * k * fadeEnd > v) { v = Math.min(1, wall * k * 0.88) * fadeEnd; c = e < 0.88 ? 1 : 0 }
      if (e > 1 && r < 1.12) { const o = Math.max(0, 1 - (e - 1) / 0.42) * comb * 0.42 * fadeEnd; if (o > v) { v = o; c = 0 } }
      if (shape === 'hourglass' || shape === 'lobes') { const b = Math.exp(-(((Math.hypot(X / 0.32, Y) - 0.3) / 0.06) ** 2)); if (b * k > v) { v = b * k; c = 0 } }
    }
    d[at] = Math.min(1, Math.max(0, v)); hue[at] = c
  }
  return { d, hue, shape, ms: performance.now() - t0 }
}
/* Half and quarter size copies: on the galaxy map a shell is 3 to 14 px, and threads finer than a pixel would only sparkle. The strongest texel of each block names the colour. */
function smaller(cl: Cloud): { n: number; d: Float32Array; hue: Uint8Array }[] {
  if (cl.small) return cl.small
  cl.small = [64, 32, 16].map((n) => { const f = TN / n, d = new Float32Array(n * n), hue = new Uint8Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let sum = 0, top = 0, c = 0; for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) { const q = (j * f + b) * TN + i * f + a, v = cl.d[q]; sum += v; if (v > top) { top = v; c = cl.hue[q] } } d[j * n + i] = Math.min(1, 0.55 * (sum / (f * f)) * 1.5 + 0.45 * top); hue[j * n + i] = c }
    return { n, d, hue } })
  return cl.small
}
export function drawCloud(fb: Framebuffer, cx: number, cy: number, R: number, cl: Cloud, lift: number, cool: number): void {
  const tier = R < 7 ? 2 : R < 14 ? 1 : R < 26 ? 0 : -1, T = tier < 0 ? { n: TN, d: cl.d, hue: cl.hue } : smaller(cl)[tier], TT = T.n
  const W = fb.width, H = fb.height, reach = Math.ceil(R * 1.15), k = TT / (2.3 * R), gain = 0.38 * lift
  for (let y = Math.max(0, Math.ceil(cy - reach)); y <= Math.min(H - 1, cy + reach); y++) {
    const j = ((y + 0.5 - cy) * k + TT / 2) | 0; if (j < 0 || j >= TT) continue
    for (let x = Math.max(0, Math.ceil(cx - reach)); x <= Math.min(W - 1, cx + reach); x++) {
      const i = ((x + 0.5 - cx) * k + TT / 2) | 0; if (i < 0 || i >= TT) continue
      const v = T.d[j * TT + i] * lift; if (v < 0.09 || v * 2.1 < bayer(x, y)) continue
      const o = y * W + x, ramp = RAMPS[T.hue[j * TT + i]], c = pick(ramp, v * 4.4 * (1 - 0.35 * cool) - 0.2, x, y); fb.pixels[o] = c
      const g = gain * v; fb.emissive[o * 3] += (g * PALETTE_RGB[c * 3]) / 255; fb.emissive[o * 3 + 1] += (g * PALETTE_RGB[c * 3 + 1]) / 255; fb.emissive[o * 3 + 2] += (g * PALETTE_RGB[c * 3 + 2]) / 255
    }
  }
}
function rays(fb: Framebuffer, cx: number, cy: number, r: number, len: number, ramp: readonly number[]): void {
  for (let k = 0; k < len; k++) { const c = ramp[Math.min(ramp.length - 1, Math.floor((k / len) * ramp.length))]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fb.set(cx + a * (r + k), cy + b * (r + k), c); if (k < len * 0.45) for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) fb.set(cx + a * Math.round(r * 0.7 + k), cy + b * Math.round(r * 0.7 + k), ramp[Math.min(ramp.length - 1, Math.floor((k / len) * 2 * ramp.length))]) }
}
/* The fireball: boiling, white in the middle, tearing at the edge; it cools from the outside in. */
function fireball(fb: Framebuffer, cx: number, cy: number, r: number, heat: number, seed: number, t: number): void {
  const n = Math.ceil(r * 1.25), ramp = [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white, C.white]
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
    const q = Math.hypot(x, y) / r; if (q > 1.22) continue
    const a = Math.atan2(y, x), e = q / (1 + 0.32 * (n3(Math.cos(a) * 3.4, Math.sin(a) * 3.4, t * 0.6, seed) - 0.42)); if (e > 1) continue
    const b = n3((x / r) * 4.5, (y / r) * 4.5, t, seed + 1) - 0.5, b2 = n3((x / r) * 9, (y / r) * 9, t, seed + 2) - 0.5
    const v = 1.2 + heat * 5.6 * (1 - 0.72 * e * e) + (b * 2.6 + b2 * 1.6) * (0.35 + 0.65 * e); if (e > 0.86 && (1 - e) * 7 < bayer(x + cx, y + cy)) continue
    fb.set(cx + x, cy + y, pick(ramp, v, x + cx, y + cy)); if (((x ^ y) & 1) === 0) fb.emit(cx + x, cy + y, C.starYellow, 0.28 * heat)
  }
}
export interface Death { shape: Shape; seed: number; mass: number }
const clouds = new Map<string, Cloud>()
export function cloudOf(d: Death): Cloud { const k = `${d.shape}|${d.seed}|${d.mass}`; let c = clouds.get(k); if (!c) { c = bakeCloud(d.shape, d.seed, d.mass); clouds.set(k, c) } return c }
/* t in seconds on today's 7 s memory; R(t) keeps today's radius law. */
export function supernova(fb: Framebuffer, cx: number, cy: number, d: Death, t: number, zoom: number): void {
  const size = d.shape === 'ia' ? 0.8 : 0.8 + 0.45 * Math.min(1, Math.max(0, (d.mass - 10) / 50))
  const R = (0.6 + 9.4 * Math.pow(Math.min(1, t / 7), 0.4)) * zoom * size
  const full = 7 + 5 * Math.min(1, d.mass / 40), px = Math.min(full, 4.6 + 1.9 * zoom), sc = px / full
  if (t > 0.45) drawCloud(fb, cx, cy, R, cloudOf(d), Math.min(1, (t - 0.35) / 0.5) * (t < 2 ? 1.25 : 1.25 * Math.pow(1 - (t - 2) / 5, 0.6)), Math.min(1, Math.max(0, (t - 1.5) / 4)))
  if (t < 1.35) {
    const heat = t < 0.3 ? 1 : Math.max(0, 1 - (t - 0.3) / 1.05), r = px * (0.55 + 0.75 * Math.min(1, t / 0.6)) * (t > 0.9 ? 1 - (t - 0.9) * 0.9 : 1)
    glow(fb, cx, cy, Math.max(12, 34 * sc), C.starPale, 1.6 * heat); fireball(fb, cx, cy, Math.max(2, r), heat, d.seed, t * 2)
    if (t < 0.5) rays(fb, cx, cy, Math.round(r) + 1, Math.round(16 * Math.max(0.45, sc) * (1 - t * 1.6) * (0.7 + d.mass / 60)), [C.white, C.starWhiteBlue, C.starBlue, C.steel])
  }
  if (t >= 1.1) { if (R < 7) { fb.set(cx, cy, d.shape === 'hole' ? C.void : C.white) } else if (d.shape === 'neutron') { fb.set(cx, cy, C.white); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fb.set(cx + a, cy + b, C.ice); glow(fb, cx, cy, 9, C.starBlue, 0.7) } else if (d.shape === 'hole') { for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const q = Math.hypot(x, y); if (q <= 2.3) fb.set(cx + x, cy + y, q > 1.5 ? C.rust : C.void) } } }
}
export function planetary(fb: Framebuffer, cx: number, cy: number, d: Death, t: number, zoom: number): void {
  const R = (2 + 0.5 * t) * zoom * 1.12, lift = 1.35 * Math.min(1, t / 0.9) * (t < 4 ? 1 : 1 - (t - 4) / 3)
  drawCloud(fb, cx, cy, R, cloudOf(d), lift, 0)
  fb.set(cx, cy, C.white); if (R > 9) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fb.set(cx + a, cy + b, C.starWhiteBlue); glow(fb, cx, cy, 8, C.starBlue, 0.8)
}
