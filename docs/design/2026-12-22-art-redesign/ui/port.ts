/* Redesign 4: portraits at 72 and 21 art px from the same numbers the close-up uses (temperature, spots by spin, giant, cooling age, pulsar, rogue class). */
import { Framebuffer } from '../../fastage/tree/src/render/framebuffer'
import { C, PALETTE_RGB } from '../../fastage/tree/src/render/palette'
import { bayer } from '../../fastage/tree/src/render/dither'
import { CloseStar, rampFor } from '../../fastage/tree/src/render/closeStar'
import { limbDarkeningOf, spotCoverOf } from '../../fastage/tree/src/render/closeStarLook'
import { whiteDwarfTempK } from '../../fastage/tree/src/render/closeRemnant'
import { drawGlobe } from '../../fastage/tree/src/render/globe'
import { generateClimate, generateSurface } from '../../fastage/tree/src/surface'
import { hash32, pic, type Pic } from './today'
const u = (s: number, k: number): number => hash32(s, k) / 4294967296
const sm = (t: number): number => t * t * (3 - 2 * t)
function noise(s: number, x: number, y: number): number { const a = Math.floor(x), b = Math.floor(y), f = sm(x - a), g = sm(y - b), h = (i: number, j: number): number => u(s + i * 7919, j + 500); return (h(a, b) * (1 - f) + h(a + 1, b) * f) * (1 - g) + (h(a, b + 1) * (1 - f) + h(a + 1, b + 1) * f) * g }
export type Look = { kind: 'star' | 'giant'; seed: number; tempK: number; r: number; days?: number } | { kind: 'white'; seed: number; age: number } | { kind: 'neutron'; seed: number; pulsar: boolean } | { kind: 'rogue'; seed: number; cls: 'frozen' | 'barren' | 'gas-giant' | 'ice-giant' } | { kind: 'dark'; seed: number }
class Q {
  fb: Framebuffer
  constructor(readonly n: number) { this.fb = new Framebuffer(n, n) }
  s(x: number, y: number, c: number, a = 1): void { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= this.n || y >= this.n || a <= bayer(x, y)) return; this.fb.pixels[y * this.n + x] = c }
  r(r: readonly number[], t: number, x: number, y: number): number { const v = Math.min(0.9999, Math.max(0, t)) * (r.length - 1), i = Math.floor(v); return v - i > bayer(x, y) ? r[i + 1] : r[i] }
  each(f: (x: number, y: number, dx: number, dy: number, d: number, a: number) => void): void { const h = this.n / 2; for (let y = 0; y < this.n; y++) for (let x = 0; x < this.n; x++) { const dx = x + 0.5 - h, dy = y + 0.5 - h; f(x, y, dx, dy, Math.hypot(dx, dy), Math.atan2(dy, dx)) } }
  sky(seed: number): void { this.fb.clear(C.void); for (let k = 0; k < this.n / 3; k++) this.s(u(seed, k) * this.n, u(seed, k + 90) * this.n, k % 4 ? C.navy : C.slate) }
}
function star(q: Q, l: Extract<Look, { kind: 'star' | 'giant' }>): void {
  const k = q.n / 48, R = l.r * k, giant = l.kind === 'giant', ramp = rampFor(l.tempK), lu = limbDarkeningOf(l.tempK, giant), hot = l.tempK > 7000, cool = l.tempK < 4400 && !giant
  const cover = giant ? 0 : spotCoverOf(l.tempK, l.days ?? 25), outer = Math.max(6 * k, hot ? 11 * k : 7 * k)
  const rim = (a: number): number => giant ? R * (1 + 0.05 * (noise(l.seed, 4 + 2.2 * Math.cos(a) * 1.6, 4 + 2.2 * Math.sin(a) * 1.6) - 0.5) * 2) : R
  q.each((x, y, _dx, _dy, d, a) => { const e = d - rim(a); if (e < 0 || e > outer) return; const t = 1 - e / outer
    const ray = hot ? 0.55 + 0.45 * Math.cos(a * 8) ** 4 : 0.35 + 0.75 * noise(l.seed + 3, 9 + 3.4 * Math.cos(a) * 1.9, 9 + 3.4 * Math.sin(a) * 1.9)
    q.s(x, y, hot ? (e < outer * 0.4 ? C.starBlue : C.indigo) : giant || cool ? (e < outer * 0.4 ? C.starDeepRed : C.maroon) : e < outer * 0.35 ? C.ember : C.rust, t ** 1.3 * ray * (giant ? 0.6 : 0.72)) })
  const spots: number[][] = []
  const n = Math.round(Math.min(7, cover > 0 ? 2 + cover * 26 : 0))
  for (let i = 0; i < n; i++) { const g = i < 3 ? 0 : i, sg = u(l.seed, 41) < 0.5 ? -1 : 1, la = (g === 0 ? sg * 0.45 : -sg * (0.2 + 0.3 * u(l.seed, 20 + g))) + (g === 0 && i ? (u(l.seed, 25 + i) - 0.3) * 0.22 : 0), lo = (u(l.seed, 40 + g) - 0.5) * 1.8 + (g === 0 ? i * 0.2 : 0); spots.push([Math.sin(lo) * Math.cos(la), Math.sin(la), Math.cos(lo) * Math.cos(la), [0.17, 0.09, 0.07][g === 0 ? i : 1 + (i % 2)] * (1 + 2.6 * cover)]) }
  const cell = giant ? 3.2 : 9
  if (giant) {
  q.each((x, y, dx, dy, d, a) => { const RR = rim(a); if (d >= RR) return; const nx = dx / RR, ny = dy / RR, mu = Math.sqrt(1 - nx * nx - ny * ny), bend = 1 + 0.35 * (1 - mu)
    const g = noise(l.seed, 30 + nx * bend * cell, 30 + ny * bend * cell) * 0.65 + noise(l.seed + 1, 30 + nx * bend * cell * 2.1, 30 + ny * bend * cell * 2.1) * 0.35
    let lv = (1 - lu * (1 - mu)) * 0.92 * (1 + (g - 0.5) * (giant ? 1.1 : hot ? 0.22 : 0.5)); if (!hot && !giant && g > 0.62 && mu < 0.7) lv += 0.16
    let c = q.r(ramp, lv, x, y)
    for (const [sx, sy, sz, sr] of spots) { const ang = Math.acos(Math.min(1, Math.max(-1, nx * sx + ny * sy + mu * sz))); if (ang < sr * 0.55) c = cool ? C.maroon : C.rust; else if (ang < sr) c = q.r(ramp, lv * 0.45, x, y) }
    q.fb.pixels[y * q.n + x] = c })
  } else new CloseStar().draw(q.fb, q.n / 2, q.n / 2, R, { tempK: l.tempK, spotCover: cover, cellFrac: 0.02, cellContrast: 0.4, limbU: lu, oblate: 0, seed: l.seed }, 0)
  if (!hot) { const loops = giant || cover < 0.01 ? 0 : cool ? 2 : 1, first = u(l.seed, 69) * 6.283; for (let i = 0; i < loops; i++) { const a0 = first + i * (2.4 + 1.2 * u(l.seed, 70)), w = (i ? 0.2 : 0.42) + 0.12 * u(l.seed, 80 + i), h = (i ? 0.16 : 0.34) * R * (0.8 + 0.5 * u(l.seed, 90 + i)), cut = 0.62 + 0.38 * u(l.seed, 95 + i); for (let t = 0; t <= cut; t += 0.01) { const a = a0 + (t - 0.5) * 2 * w, rr = R - 1 + h * Math.sin(t * 3.1416) ** 0.7, c = cool ? C.starRed : C.starOrange; q.s(q.n / 2 - 0.5 + rr * Math.cos(a), q.n / 2 - 0.5 + rr * Math.sin(a), c); if (q.n > 40) q.s(q.n / 2 - 0.5 + (rr - 1) * Math.cos(a), q.n / 2 - 0.5 + (rr - 1) * Math.sin(a), cool ? C.starOrange : C.starYellow, 0.6) } } }
  if (giant) for (let i = 0; i < 70; i++) { const a = u(l.seed, i + 200) * 6.283, rr = R * (1.02 + 0.28 * u(l.seed, i + 300)); q.s(q.n / 2 + rr * Math.cos(a), q.n / 2 + rr * Math.sin(a), i % 3 ? C.maroon : C.rust, 0.8) }
}
function mark(l: { seed: number; cls?: string }, nx: number, ny: number, mu: number): number {
  const b = 1 + 0.4 * (1 - mu), x = nx * b, y = ny * b
  if (l.cls === 'frozen') { let m = 0.5; for (const o of [0, 40]) { const f = Math.abs(noise(l.seed + o, 50 + x * 2.4, 50 + y * 2.4) - 0.5); if (f < 0.03) m = 1.5 } return m + (noise(l.seed + 2, 20 + x * 3, 20 + y * 3) - 0.5) * 0.8 }
  let m = 0.5 + (noise(l.seed + 2, 20 + x * 3, 20 + y * 3) - 0.5) * 1.1
  for (let i = 0; i < 9; i++) { const cx = (u(l.seed, 500 + i) - 0.5) * 1.7, cy = (u(l.seed, 520 + i) - 0.5) * 1.7, r = 0.1 + 0.2 * u(l.seed, 540 + i) ** 2, dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) / r; if (d < 0.8) m = 0.1 + 0.25 * (dy - dx) / r; else if (d < 1.15) m = 0.6 + 0.8 * (dx - dy) / r }
  return m
}
export function portrait(l: Look, n: number): Pic {
  const q = new Q(n), k = n / 48; q.sky(l.seed)
  if (l.kind === 'star' || l.kind === 'giant') star(q, l)
  else if (l.kind === 'white') {
    const T = whiteDwarfTempK(l.age), ramp = rampFor(T), R = 13 * k
    q.each((x, y, _a, _b, d, a) => { if (d > R && d < R * 1.75) q.s(x, y, T > 9000 ? (d < R * 1.3 ? C.starBlue : C.indigo) : ramp[1], (1 - (d - R) / (R * 0.75)) ** 1.6 * (T > 9000 ? 0.95 : 0.5) * (0.8 + 0.2 * Math.cos(a * 4))) })
    q.each((x, y, dx, dy, d) => { if (d >= R) return; const nx = dx / R, ny = dy / R, mu = Math.sqrt(1 - nx * nx - ny * ny), band = noise(l.seed, 20 + nx * 2.2 + ny * 0.8, 20 + ny * 4.5), old = Math.min(1, l.age / 700)
      let c = q.r(ramp, (0.42 + 0.58 * mu) * (T > 9000 ? 1 : 0.86) * (1 + (band - 0.5) * 0.5), x, y)
      const crack = Math.min(Math.abs(noise(l.seed + 9, 50 + nx * 3.2, 50 + ny * 3.2) - 0.5), Math.abs(noise(l.seed + 11, 70 + nx * 3.2, 70 + ny * 3.2) - 0.5)); if (T < 6500 && crack < 0.045 * old && mu > 0.25) c = C.starPale
      q.fb.pixels[y * n + x] = c })
    if (T > 9000 && n > 30) for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let t = R; t < R * 1.75; t++) q.s(n / 2 - 0.5 + ax * t, n / 2 - 0.5 + ay * t, t < R * 1.4 ? C.white : C.starWhiteBlue)
  } else if (l.kind === 'neutron') {
    const R = 5.5 * k, tilt = -0.95, ux = Math.cos(tilt), uy = Math.sin(tilt)
    if (l.pulsar) {
      q.each((x, y, dx, dy, d) => { const al = Math.abs(dx * ux + dy * uy), ac = Math.abs(-dx * uy + dy * ux), w = 0.8 * k + al * 0.17; if (ac < w && d > R * 0.8) q.s(x, y, al < 11 * k ? C.white : al < 19 * k ? C.ice : C.cyan, (1.15 - al / (34 * k)) * (1 - 0.6 * (ac / w))) })
      for (const [L, a0] of [[13, 0.9], [19, 0.6]] as const) for (const sd of [1, -1]) for (let t = 0.06; t < 3.08; t += 0.02) { const mx = L * k * Math.sin(t) ** 2, px = sd * mx * Math.sin(t), py = mx * Math.cos(t) * 1.3; q.s(n / 2 - 0.5 + ux * py - uy * px, n / 2 - 0.5 + uy * py + ux * px, L > 15 ? C.indigo : C.teal, a0) }
    }
    q.each((x, y, dx, dy, d) => { if (d < R) { const mu = Math.sqrt(1 - (d / R) ** 2), g = noise(l.seed, 9 + dx / R * 3, 9 + dy / R * 3); q.fb.pixels[y * n + x] = l.pulsar ? q.r([C.starBlue, C.starWhiteBlue, C.white], 0.35 + mu * 0.7, x, y) : q.r([C.deep, C.slate, C.steel, C.mist], (0.25 + 0.65 * mu) * (0.8 + 0.4 * g), x, y) } else if (d < R * 1.9) q.s(x, y, l.pulsar ? C.starBlue : C.slate, (1 - (d - R) / (R * 0.9)) * (l.pulsar ? 0.9 : 0.4)) })
  } else if (l.kind === 'rogue') {
    const gas = l.cls === 'gas-giant' || l.cls === 'ice-giant', spec = { name: '', index: 1, x: 1, e: 0, omega: 0, m0: 0, period: 60, composition: l.cls === 'gas-giant' ? 'gasGiant' : l.cls === 'ice-giant' ? 'iceGiant' : l.cls === 'frozen' ? 'icy' : 'rocky', massEarth: gas ? 200 : 1, radiusEarth: gas ? 9 : 1, wet: l.cls === 'frozen', moons: [] } as never
    const R = (gas ? 17 : 14) * k, s = generateSurface(spec, l.cls as never, l.seed), cl = generateClimate(s, spec, 60, 0, 0.3)
    drawGlobe(q.fb, q.fb.emissive, n / 2, n / 2, R, s, { rotation: u(l.seed, 3) * 6, lightDir: { x: 0.7, y: -0.7 }, clouds: false, axialTilt: 0.3, dayLength: 60, gameTime: 0, season: 0, rings: false }, cl)
    const cold: Record<number, number> = {}; const lum = (c: number): number => (PALETTE_RGB[c * 3] * 0.3 + PALETTE_RGB[c * 3 + 1] * 0.55 + PALETTE_RGB[c * 3 + 2] * 0.15) / 255
    q.each((x, y, dx, dy, d) => { if (d >= R) return; const c = q.fb.pixels[y * n + x]; cold[c] ??= lum(c); const nx = dx / R, ny = dy / R, mu = Math.sqrt(1 - nx * nx - ny * ny), lit = Math.max(0, nx * 0.6 - ny * 0.6 + mu * 0.35); q.fb.pixels[y * n + x] = q.r([C.abyss, C.deep, C.navy, C.slate, C.steel, C.haze], 0.06 + cold[c] * 0.4 + lit * 0.45 + (mark(l, nx, ny, mu) - (gas ? 0.5 : 0.5)) * (gas ? 0 : 0.34), x, y); if (d > R - 1.3 && nx - ny > 0.55) q.fb.pixels[y * n + x] = C.haze })
  } else if (l.kind === 'dark') {
    q.each((x, y, dx, dy, d) => { const RR = 21 * k, m = 0.72 * Math.exp(-((d / RR) ** 2) * 2.2) + 0.75 * (noise(l.seed, 9 + dx / RR * 2.6, 9 + dy / RR * 2.6) - 0.5); if (d < RR * 1.1 && m > 0.05) q.s(x, y, q.r([C.deep, C.plum, C.plum, C.violet], m, x, y), m * 1.15) })
    for (let i = 0; i < 9; i++) { const a = u(l.seed, 400 + i) * 6.283, r = (8 + 14 * u(l.seed, 420 + i)) * k, w = 0.16 + 0.16 * u(l.seed, 440 + i); for (let t = -w; t <= w; t += 0.01) q.s(n / 2 + r * Math.cos(a + t), n / 2 + r * Math.sin(a + t), [C.ice, C.haze, C.starPale][i % 3], 1 - Math.abs(t / w) * 0.5) }
  }
  const o = pic(n); for (let i = 0; i < n * n; i++) { const c = q.fb.pixels[i]; o.d[i * 4] = PALETTE_RGB[c * 3]; o.d[i * 4 + 1] = PALETTE_RGB[c * 3 + 1]; o.d[i * 4 + 2] = PALETTE_RGB[c * 3 + 2]; o.d[i * 4 + 3] = 255 } return o
}
