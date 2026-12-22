/* Redesign B: a star close up. One surface map (baked once per star, as today), one limb pass per frame, and light that leaves the disc. */
import { Framebuffer } from './src/render/framebuffer'
import { bayer } from './src/render/dither'
import { C, PALETTE_RGB } from './src/render/palette'
import { hash32 } from './src/sim/rng'
import { pick } from './nstar'
const U = 1 / 4294967296, TAU = 6.283185
const h = (a: number, b: number): number => hash32(a, b) * U
export interface Look { tempK: number; spotCover: number; giant: boolean; oblate: number; seed: number; young?: boolean }
const RAMPS = {
  red: [C.crust, C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow],
  orange: [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale],
  sun: [C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white],
  white: [C.starOrange, C.starYellow, C.starPale, C.starPale, C.starWhiteBlue, C.white],
  blue: [C.navy, C.steel, C.starBlue, C.starWhiteBlue, C.white, C.white],
  giant: [C.crust, C.starDeepRed, C.starRed, C.starRed, C.starOrange, C.starYellow],
} as const
export type Cls = keyof typeof RAMPS
export function classOf(l: Look): Cls { return l.giant ? 'giant' : l.tempK < 3300 ? 'red' : l.tempK < 4700 ? 'orange' : l.tempK < 6600 ? 'sun' : l.tempK < 8600 ? 'white' : 'blue' }
const MW = 512, MH = 256
/* F2 - F1 on jittered points: 0 on the dark lane between cells, rising to the cell's middle; `id` gives each cell its own brightness. */
function cell(x: number, y: number, z: number, seed: number, out: { lane: number; id: number }): void {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let a = 9, b = 9, id = 0
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const q = hash32(hash32(hash32(seed, ix + i), iy + j), iz + k)
    const dx = ix + i + (q & 1023) / 1024 - x, dy = iy + j + ((q >>> 10) & 1023) / 1024 - y, dz = iz + k + ((q >>> 20) & 1023) / 1024 - z
    const d = dx * dx + dy * dy + dz * dz
    if (d < a) { b = a; a = d; id = q } else if (d < b) b = d
  }
  out.lane = Math.sqrt(b) - Math.sqrt(a); out.id = id
}
function noise(x: number, y: number, z: number, s: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz)
  const g = (i: number, j: number, k: number): number => hash32(hash32(hash32(s, ix + i), iy + j), iz + k) * U
  const l = (a: number, b: number, t: number): number => a + (b - a) * t
  return l(l(l(g(0, 0, 0), g(1, 0, 0), u), l(g(0, 1, 0), g(1, 1, 0), u), v), l(l(g(0, 0, 1), g(1, 0, 1), u), l(g(0, 1, 1), g(1, 1, 1), u), v), w)
}
interface Region { lat: number; lon: number; r: number }
export function regionsOf(l: Look): Region[] {
  const cls = classOf(l); if (cls === 'white' || cls === 'blue') return []
  const n = cls === 'giant' ? 5 : Math.min(9, 2 + Math.round(l.spotCover * 45))
  return Array.from({ length: n }, (_, i) => {
    const band = l.spotCover > 0.05 ? 0.25 + 0.75 * h(l.seed, i + 300) : 0.12 + 0.42 * h(l.seed, i + 300)
    return { lat: (i & 1 ? -1 : 1) * band, lon: ((i * 0.618 + h(l.seed, 299)) % 1) * TAU, r: (0.05 + 0.06 * h(l.seed, i + 400)) * (1 + 3.2 * Math.min(0.2, l.spotCover)) }
  })
}
export class NewStar {
  map = new Float32Array(MW * MH); spot = new Uint8Array(MW * MH); key = ''; regions: Region[] = []; bakeMs = 0
  prepare(l: Look): void {
    const key = JSON.stringify(l); if (key === this.key) return
    this.key = key; const t0 = performance.now()
    const cls = classOf(l), o = { lane: 0, id: 0 }
    const k = cls === 'giant' ? 2.1 : cls === 'red' ? 8 : cls === 'orange' ? 10 : 12
    this.regions = regionsOf(l); this.spot.fill(0)
    for (let y = 0; y < MH; y++) {
      const lat = ((y + 0.5) / MH - 0.5) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat)
      for (let x = 0; x < MW; x++) {
        const lon = ((x + 0.5) / MW) * TAU, X = cl * Math.cos(lon), Y = sl, Z = cl * Math.sin(lon)
        let v: number
        if (cls === 'blue' || cls === 'white') {
          /* No convection up here: long bands drawn out by the spin, broken by slow waves. */
          const w = noise(X * 2.2, Y * 2.2, Z * 2.2, l.seed)
          const b = Math.sin((Y * (cls === 'blue' ? 13 : 9)) + w * 5.5)
          v = 0.3 * b + 0.55 * (noise(X * 5, Y * 15, Z * 5, l.seed + 3) - 0.5)
          if (Math.abs(b) < 0.12) v -= 0.3
        } else {
          const big = noise(X * 2.6, Y * 2.6, Z * 2.6, l.seed + 9) - 0.5
          const wx = (noise(X * 4, Y * 4, Z * 4, l.seed + 1) - 0.5) * 0.7
          cell(X * k + wx, Y * k, Z * k - wx, l.seed, o)
          const lane = cls === 'giant' ? 0.2 : 0.14
          const body = (o.id >>> 24) / 255 - 0.5
          v = (o.lane < lane ? -0.75 * (1 - o.lane / lane) : 0.24) + body * (cls === 'giant' ? 0.55 : 0.32) + big * (cls === 'giant' ? 1.1 : 1.0)
          if (cls === 'giant') v += 0.55 * Math.min(1, o.lane * 1.7) - 0.25 + (noise(X * 9, Y * 9, Z * 9, l.seed + 5) - 0.5) * 0.35
        }
        this.map[y * MW + x] = v
      }
    }
    if (l.spotCover > 0 && cls !== 'giant') this.regions.forEach((g, i) => { this.paint(g.lat, g.lon, g.r, i); this.paint(g.lat * 0.93, g.lon + g.r * 2.7 / Math.cos(g.lat), g.r * 0.68, i + 50); if (h(l.seed, i + 700) > 0.4) this.paint(g.lat * 1.08, g.lon + g.r * 1.5 / Math.cos(g.lat), g.r * 0.3, i + 90) })
    this.bakeMs = performance.now() - t0
  }
  /* A spot: dark core, a ragged paler ring, and bright ground round it. */
  private paint(lat: number, lon: number, r: number, s: number): void {
    const y0 = Math.max(0, Math.floor(((lat - 2.3 * r) / Math.PI + 0.5) * MH)), y1 = Math.min(MH - 1, Math.ceil(((lat + 2.3 * r) / Math.PI + 0.5) * MH))
    for (let y = y0; y <= y1; y++) { const la = ((y + 0.5) / MH - 0.5) * Math.PI; const span = Math.ceil((2.3 * r / Math.max(0.15, Math.cos(la))) / TAU * MW), xc = Math.round((lon / TAU) * MW)
      for (let q = -span; q <= span; q++) { const x = (((xc + q) % MW) + MW) % MW; const lo = ((x + 0.5) / MW) * TAU
        const d = Math.acos(Math.min(1, Math.sin(la) * Math.sin(lat) + Math.cos(la) * Math.cos(lat) * Math.cos(lo - lon))), a = Math.atan2(la - lat, Math.sin(lo - lon) * Math.cos(la))
        const e = d / (r * (1 + 0.1 * Math.sin(2 * a + s) + 0.07 * Math.sin(5 * a + s * 2.1))), o = y * MW + x
        if (e < 0.52) this.spot[o] = 3; else if (e < 1) this.spot[o] = Math.max(this.spot[o], e < 0.8 || Math.sin(a * 15 + s) > 0.1 ? 2 : 1); else if (e < 2.1) this.map[o] += 0.5 * (1 - (e - 1) / 1.1) } }
  }
  /* Geometry for one radius: which map texel, how lit, and the light outside the edge. Kept while the radius, the star and the slow clock stand still. */
  private geo = { key: '', n: 0, off: new Int32Array(0), at: new Int32Array(0), base: new Float32Array(0), gain: new Float32Array(0), halo: new Uint8Array(0), glow: new Float32Array(0), front: new Uint8Array(0), ms: 0 }
  private table(R: number, l: Look, cls: Cls, time: number, W: number, H: number, cx: number, cy: number): void {
    const slow = Math.floor(time / 2), key = `${R}|${this.key}|${slow}|${W}|${H}|${cx}|${cy}`
    if (key === this.geo.key) return
    const t0 = performance.now(), TILT = 0.35, ct = Math.cos(TILT), st = Math.sin(TILT), tm = slow * 2
    const reach = Math.min(Math.ceil(R * (cls === 'blue' ? 1.75 : 1.5)), Math.max(W, H)), detail = Math.min(1, Math.max(0, (R - 8) / 16)), ob = 1 + l.oblate, NA = 256, edge = new Float32Array(NA), ray = new Float32Array(NA)
    for (let i = 0; i < NA; i++) {
      const a = (i / NA) * TAU, X = Math.cos(a) * 3, Y = Math.sin(a) * 3
      edge[i] = cls === 'giant' ? 1 + 0.055 * (noise(X * 1.2 + 7, Y * 1.2, tm * 0.05, l.seed) - 0.5) * 2 : 1
      const eq = Math.abs(Math.cos(a))
      if (cls === 'blue' || cls === 'white') { const m = noise(X * 5, Y * 5, 3, l.seed); ray[i] = (cls === 'blue' ? 0.3 : 0.14) * (0.35 + 1.5 * Math.pow(m, 2.2)) + (cls === 'blue' ? 0.12 : 0.05) }
      else { const m = 0.65 * noise(X * 1.1, Y * 1.1, tm * 0.03, l.seed + 2) + 0.35 * noise(X * 5, Y * 5, tm * 0.05, l.seed + 4); ray[i] = (cls === 'red' ? 0.13 : cls === 'giant' ? 0.2 : 0.21) * Math.pow(m * (0.6 + 0.7 * eq), 1.5) * 1.6 + 0.06 }
    }
    const halo = cls === 'blue' ? [C.navy, C.steel, C.starBlue, C.ice] : cls === 'white' ? [C.maroon, C.rust, C.ochre, C.starYellow] : cls === 'sun' ? [C.maroon, C.starDeepRed, C.starRed, C.starOrange] : [C.crust, C.maroon, C.starDeepRed, C.starRed]
    const max = Math.min(W * H, Math.ceil((2 * reach + 2) ** 2)), g = this.geo
    if (g.off.length < max) { g.off = new Int32Array(max); g.at = new Int32Array(max); g.base = new Float32Array(max); g.gain = new Float32Array(max); g.halo = new Uint8Array(max); g.glow = new Float32Array(max); g.front = new Uint8Array(max) }
    const lo0 = cls === 'blue' ? 1.4 : 0.35, base = cls === 'blue' ? 3.55 : cls === 'white' ? 4.1 : cls === 'giant' ? 3.55 : cls === 'red' ? 3.7 : cls === 'sun' ? 4.15 : 3.75, amp = cls === 'giant' ? 1.45 : cls === 'white' ? 2.4 : cls === 'blue' ? 1.7 : 1.25
    let n = 0
    for (let y = Math.max(0, cy - reach | 0); y <= Math.min(H - 1, cy + reach); y++) for (let x = Math.max(0, cx - reach | 0); x <= Math.min(W - 1, cx + reach); x++) {
      const dx = (x + 0.5 - cx) / R / ob, dy = (y + 0.5 - cy) / R, r2 = dx * dx + dy * dy, o = y * W + x
      let e = 1
      if (cls === 'giant' || r2 >= 1) {
        const t = (Math.atan2(dy, dx) / TAU + 1) * NA; e = edge[t & 255]
        const d = Math.sqrt(r2) - e
        if (d > 0) {
          const f = t - Math.floor(t), len = (ray[t & 255] * (1 - f) + ray[(t + 1) & 255] * f) * (0.4 + 0.6 * detail), q = 1 - d / len
          if (d * R < 1.2 && R > 10) { g.off[n] = o; g.at[n] = -1; g.halo[n++] = cls === 'blue' ? C.starBlue : cls === 'white' ? C.starYellow : cls === 'giant' || cls === 'red' ? C.starDeepRed : C.starRed; continue }
          if (q > 0) { const v = q * q * 3.1; if (v > bayer(x, y) * 0.9) { g.off[n] = o; g.at[n] = -1; g.halo[n++] = v < 1 ? halo[0] : pick(halo, v - 0.35, x, y) } }
          continue
        }
      }
      const s = r2 / (e * e), z = Math.sqrt(Math.max(0, 1 - s)), Yq = dy / e, yb = Yq * ct + z * st, zb = -Yq * st + z * ct
      const la = Math.asin(Math.max(-1, Math.min(1, -yb))), lo = Math.atan2(dx / e, zb), limb = Math.pow(z, cls === 'blue' ? 0.5 : cls === 'white' ? 0.5 : cls === 'giant' ? 0.75 : cls === 'sun' ? 0.42 : 0.5)
      const my = Math.min(MH - 1, ((la / Math.PI + 0.5) * MH) | 0)
      g.off[n] = o; g.at[n] = my * MW + ((((lo / TAU) * MW) % MW + MW) % MW | 0); g.front[n] = z > 0.12 ? 1 : 0
      /* The dither threshold is folded in here, so a frame only truncates. */
      g.base[n] = lo0 + (base - lo0) * limb + (cls === 'blue' || cls === 'white' ? l.oblate * 1.6 * (la * la - 0.5) : 0) + 1 - bayer(x, y) - 1e-4
      g.gain[n] = amp * (0.45 + 0.55 * z) * (0.35 + 0.65 * detail); g.glow[n++] = (0.16 * limb * (cls === 'red' ? 0.6 : 1)) / 255
    }
    g.n = n; g.key = key; g.ms = performance.now() - t0
  }
  get tableMs(): number { return this.geo.ms }
  draw(fb: Framebuffer, cx: number, cy: number, R: number, l: Look, phase: number, time: number): void {
    this.prepare(l)
    const cls = classOf(l), ramp = RAMPS[cls], top = ramp.length - 1, ct = Math.cos(0.35), st = Math.sin(0.35)
    this.table(R, l, cls, time, fb.width, fb.height, cx, cy)
    const g = this.geo, px = fb.pixels, em = fb.emissive, turn = ((Math.round((phase / TAU) * MW) % MW) + MW) % MW, map = this.map, spot = this.spot
    const umbra = cls === 'red' ? C.crust : C.maroon, pen = cls === 'red' ? C.maroon : C.rust, rim = cls === 'red' ? C.starDeepRed : C.ember
    for (let i = 0; i < g.n; i++) {
      const o = g.off[i], a = g.at[i]
      if (a < 0) { px[o] = g.halo[i]; continue }
      const x = (a & (MW - 1)) + turn, q = (a & ~(MW - 1)) + (x >= MW ? x - MW : x), sp = spot[q]
      if (sp > 0 && g.front[i] === 1) { px[o] = sp === 3 ? umbra : sp === 2 ? pen : rim; continue }
      let v = (g.base[i] + map[q] * g.gain[i]) | 0; v = v < 0 ? 0 : v > top ? top : v
      const c = ramp[v]; px[o] = c
      const w = g.glow[i], p = o * 3, k = c * 3; em[p] += w * PALETTE_RGB[k]; em[p + 1] += w * PALETTE_RGB[k + 1]; em[p + 2] += w * PALETTE_RGB[k + 2]
    }
    if (R >= 14 && this.regions.length > 0) this.loops(fb, cx, cy, R, l, phase, time, cls, ct, st)
    if (cls === 'blue') this.wind(fb, cx, cy, R, l, time)
  }
  /* Arches of gas over the spot groups: seen from the side at the edge, foreshortened to a bright ribbon on the face. */
  private loops(fb: Framebuffer, cx: number, cy: number, R: number, l: Look, lon0: number, time: number, cls: Cls, ct: number, st: number): void {
    const hotRamp = cls === 'red' || cls === 'giant' ? [C.starDeepRed, C.starRed, C.starOrange] : [C.starRed, C.starOrange, C.starYellow]
    this.regions.forEach((g, i) => {
      const tall = (0.13 + 0.22 * h(l.seed, i + 500)) * (cls === 'red' ? 1.35 : 1), wide = Math.min(0.34, g.r * 2.4 + 0.08), n = cls === 'giant' ? 2 : 5
      for (let s = 0; s < n; s++) {
        const H = tall * (1 - s * 0.15), Wd = wide * (1 - s * 0.16), steps = Math.ceil(R * (H + Wd) * 3.2), lean = (h(l.seed, i + 600) - 0.5) * 0.5, turn = 0.75 + 0.75 * h(l.seed, i + 650)
        for (let k = 0; k <= steps; k++) {
          const t = (k / steps) * Math.PI, up = 1 + H * Math.sin(t), along = -Math.cos(t) * Wd / 2, lo = g.lon - lon0 + g.r * 1.3 + along * Math.cos(turn) / Math.cos(g.lat), la = g.lat + along * Math.sin(turn) + lean * H * Math.sin(t)
          const X = Math.cos(la) * Math.sin(lo) * up, Yb = -Math.sin(la) * up, Zb = Math.cos(la) * Math.cos(lo) * up
          const Y = Yb * ct - Zb * st, Z = Yb * st + Zb * ct
          const d = Math.hypot(X, Y); if (d < 1.004 && Z < 0) continue
          if (d < 0.97) continue
          const x = Math.round(cx + X * R), y = Math.round(cy + Y * R)
          const flow = Math.sin(t * 9 - time * 2 + i * 2 + s)
          const w = s === 0 ? Math.max(1, Math.round(R / 42)) : 1
          for (let a = 0; a < w; a++) { const c = hotRamp[Math.min(2, (flow > 0.55 ? 2 : flow > -0.2 ? 1 : 0))]; if (s === 0 || 0.8 - s * 0.1 > bayer(x + a, y)) fb.set(x + a, y, s >= 2 ? hotRamp[flow > 0.4 ? 1 : 0] : c) }
          if ((k & 3) === 0) fb.emit(x, y, hotRamp[1], 0.25)
        }
      }
    })
  }
  /* A hot star's wind: thin broken streaks thrown straight out. */
  private wind(fb: Framebuffer, cx: number, cy: number, R: number, l: Look, time: number): void {
    const n = Math.round(Math.min(90, 16 + R * 0.6))
    for (let i = 0; i < n; i++) {
      const a = h(l.seed, i + 900) * TAU, p = (h(l.seed, i + 1000) + time * 0.12) % 1, d0 = R * (1.08 + 0.85 * p), len = R * (0.05 + 0.13 * h(l.seed, i + 1100)) * (1 - 0.6 * p)
      for (let q = 0; q < len; q++) { const x = Math.round(cx + Math.cos(a) * (d0 + q)), y = Math.round(cy + Math.sin(a) * (d0 + q)); if (1 - p > bayer(x, y) * 0.8) fb.set(x, y, p < 0.25 ? C.starWhiteBlue : p < 0.6 ? C.starBlue : C.steel) }
    }
  }
}
