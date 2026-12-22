import { C, PALETTE_RGB } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/palette'
import { ValueNoise3 } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/noise'
import { INK_BASE } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/civInk'
import { hash32 } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/sim/rng'
import { GlobeDetail } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/globeDetail'
import { TERRAIN } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/terrain'
import { BIOME, BIOME_SHADE_BASE, LIFE_SHADE } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/biomes'
import { giantFamilyOf, heatOf, NEUTRAL_LOOK, type PlanetLook } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/look'
import { ringTable } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/rings'
import type { Climate, Surface } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/types'
import type { PlanetClass } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems/types'
import { axialTiltRad, planetSeed, representativeTempK } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface'
import { slotOf, type GlobeAsk } from './lib'
import { M, MATS, matOfShade, nearest, rampsFor } from './mats'
import type { Baked, RingLook } from './shade2'

export const TAU = Math.PI * 2
const unit = (s: number, k: number): number => hash32(s | 0, k) / 4294967296
const sm = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
interface Grid { W: number; H: number; h: Float32Array; mat: Uint8Array; glow: Uint8Array }
export interface Hit { lat: number; lon: number; radiusCells: number; age: number }

function eachDir(W: number, H: number, f: (i: number, x: number, y: number, z: number, lat: number, lon: number, X: number, Y: number) => void): void {
  const cx = new Float64Array(W), sx = new Float64Array(W)
  for (let X = 0; X < W; X++) { const lon = -Math.PI + ((X + 0.5) / W) * TAU; cx[X] = Math.cos(lon); sx[X] = Math.sin(lon) }
  for (let Y = 0; Y < H; Y++) { const lat = Math.PI / 2 - ((Y + 0.5) / H) * Math.PI, cl = Math.cos(lat), y = Math.sin(lat); for (let X = 0; X < W; X++) f(Y * W + X, cl * cx[X], y, cl * sx[X], lat, -Math.PI + ((X + 0.5) / W) * TAU, X, Y) }
}
/* A cell field read smoothly at map scale (Catmull-Rom would ring; two linear steps are enough under the noise). */
function smooth(field: Float32Array, cols: number, rows: number, W: number, H: number): Float32Array {
  const out = new Float32Array(W * H)
  for (let Y = 0; Y < H; Y++) { const fy = ((Y + 0.5) / H) * rows - 0.5, r0 = Math.max(0, Math.floor(fy)), r1 = Math.min(rows - 1, r0 + 1), ty = Math.max(0, fy - r0), uy = ty * ty * (3 - 2 * ty)
    for (let X = 0; X < W; X++) { const fx = ((X + 0.5) / W) * cols - 0.5, b = Math.floor(fx), t = fx - b, ux = t * t * (3 - 2 * t), c0 = (b + cols) % cols, c1 = (b + 1) % cols
      out[Y * W + X] = (field[r0 * cols + c0] * (1 - ux) + field[r0 * cols + c1] * ux) * (1 - uy) + (field[r1 * cols + c0] * (1 - ux) + field[r1 * cols + c1] * ux) * uy } }
  return out
}
/* One crater: a bowl, a sharp raised rim, a flat floor and a peak when large, and rays when young. */
export function crater(g: Grid, lat: number, lon: number, rad: number, fresh: number, seed: number, floor: number | null, ray: number | null, depth = 1): void {
  const { W, H } = g, reach = rad * (fresh > 0.6 ? 5 : 1.7), y0 = Math.max(0, Math.floor(((Math.PI / 2 - lat - reach) / Math.PI) * H)), y1 = Math.min(H - 1, Math.ceil(((Math.PI / 2 - lat + reach) / Math.PI) * H))
  const sl = Math.sin(lat), cl = Math.cos(lat), rays = 8 + (seed % 6), ph = (seed % 628) / 100
  for (let Y = y0; Y <= y1; Y++) { const la = Math.PI / 2 - ((Y + 0.5) / H) * Math.PI, sa = Math.sin(la), ca = Math.cos(la), half = Math.min(W / 2, Math.ceil((reach / Math.max(0.03, ca) / TAU) * W) + 1), c0 = Math.round(((lon + Math.PI) / TAU) * W)
    for (let k = -half; k < half; k++) { const X = (((c0 + k) % W) + W) % W, dl = -Math.PI + ((X + 0.5) / W) * TAU - lon, d = Math.acos(Math.min(1, Math.max(-1, sl * sa + cl * ca * Math.cos(dl)))), th = Math.atan2(sa * cl - ca * sl * Math.cos(dl), ca * Math.sin(dl))
      const x = (d / rad) * (1 + 0.06 * Math.sin(3 * th + ph) + 0.04 * Math.sin(7 * th + 2 * ph)), i = Y * W + X
      if (x < 1) { const bowl = rad > 0.07 ? (x < 0.62 ? -1 : -1 + sm(0.62, 1, x) * 1.45) : -1 + 1.45 * x * x; g.h[i] = g.h[i] * (0.25 + 0.75 * sm(0.5, 1, x)) + bowl * rad * 0.42 * depth; if (rad > 0.1 && x < 0.2) g.h[i] += (0.2 - x) * rad * 2.2; if (floor !== null && x < 0.72) g.mat[i] = floor }
      else if (x < 1.7) g.h[i] += 0.45 * rad * 0.42 * depth * Math.pow(1 - (x - 1) / 0.7, 2.2)
      if (ray !== null && fresh > 0.6 && x > 0.95 && x < 5) { const h = hash32(i, seed) / 4294967296; let on = h < 1.5 - x * 0.75
        for (let q = 0; q < rays && !on; q++) { const a = ph + (q / rays) * TAU + 0.9 * (unit(seed, q) - 0.5), len = 1.7 + 3.2 * unit(seed ^ 77, q) ** 2, da = Math.abs(Math.atan2(Math.sin(th - a), Math.cos(th - a))); if (x < len && da * x < 0.2 * (1.2 - x / len) && h < 1 - 0.62 * (x / len)) on = true }
        if (on) g.mat[i] = ray } } }
}
function slopes(g: Grid, k: number): { dE: Int8Array; dN: Int8Array } {
  const { W, H, h } = g, dE = new Int8Array(W * H), dN = new Int8Array(W * H), st = W / TAU
  for (let Y = 0; Y < H; Y++) { const cl = Math.max(0.12, Math.sin(((Y + 0.5) / H) * Math.PI)), up = Math.max(0, Y - 1) * W, dn = Math.min(H - 1, Y + 1) * W
    for (let X = 0; X < W; X++) { const e = ((h[Y * W + ((X + 1) % W)] - h[Y * W + ((X + W - 1) % W)]) / 2) * (st / cl) * k, n = ((h[up + X] - h[dn + X]) / 2) * st * k; dE[Y * W + X] = 127 * Math.tanh(e); dN[Y * W + X] = 127 * Math.tanh(n) } }
  return { dE, dN }
}

/* The level a globe of this size reads: slopes and glow averaged, the material picked from the middle, so a small globe is the calm version of the large one. */
export function level(b: Baked, R: number): Baked {
  let out = b
  for (const min of [130, 65, 33, 17, 9]) { if (R >= min || out.W <= 64) break
    const W = out.W / 2, H = out.H / 2, n = W * H, mat = new Uint8Array(n), dE = new Int8Array(n), dN = new Int8Array(n), glow = out.glow ? new Uint8Array(n) : null, light = out.light ? new Uint8Array(n) : null
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, a = 2 * y * out.W + 2 * x, q = [a, a + 1, a + out.W, a + out.W + 1]
      const m = q.map((j) => out.mat[j]); let bm = m[0], bc = 0; for (const c of m) { const k = m.filter((v) => v === c).length; if (k > bc) { bc = k; bm = c } } mat[i] = b.giant ? Math.round((m[0] + m[1] + m[2] + m[3]) / 4) : (m.filter((v) => v === M.linea || v === M.glowIce || v === M.crevasse).length >= 2 ? m.find((v) => v === M.glowIce) ?? m.find((v) => v === M.linea || v === M.crevasse)! : bm)
      dE[i] = (out.dE[q[0]] + out.dE[q[1]] + out.dE[q[2]] + out.dE[q[3]]) / 4; dN[i] = (out.dN[q[0]] + out.dN[q[1]] + out.dN[q[2]] + out.dN[q[3]]) / 4
      if (glow) glow[i] = (out.glow![q[0]] + out.glow![q[1]] + out.glow![q[2]] + out.glow![q[3]]) / 4
      if (light) light[i] = out.light![q[(x * 3 + y * 5 + (x >> 1)) & 3]] }
    out = { ...out, W, H, mat, dE, dN, glow, light } }
  return out
}
const BOGUS = -99
export interface More { hits?: Hit[]; W?: number; clouds?: boolean; cloudCut?: number }
export function bake2(a: GlobeAsk, more: More = {}): Baked {
  const slot = slotOf(a), s = slot.current!, clim = slot.climateMap ?? undefined
  const kind = s.kind ?? s.cls, tempK = a.tempK ?? representativeTempK(a.cls), look = a.look ?? NEUTRAL_LOOK, seed = s.seed
  if (kind === 'gas-giant' || kind === 'hot-jupiter' || kind === 'ice-giant' || kind === 'sub-neptune' || kind === 'greenhouse') return giant(a, s, kind, tempK, look, more.W)
  const W = more.W ?? 1024, H = W / 2, n = W * H
  const g: Grid = { W, H, h: new Float32Array(n), mat: new Uint8Array(n), glow: new Uint8Array(n) }
  const N = new ValueNoise3(seed ^ 0x2f1), N2 = new ValueNoise3(seed ^ 0x77a3)
  const base = smooth(s.height, s.cols, s.rows, W, H)
  const detail = new GlobeDetail(s, clim); detail.request(1024); detail.bakeAll()
  const code = detail.best.code, dw = detail.best.width
  const at = (X: number, Y: number): number => code[((Y * dw) / W | 0) * dw + ((X * dw) / W | 0)]
  let hi = -9; for (const v of s.height) hi = Math.max(hi, v)
  const sea = s.seaLevel, range = Math.max(1e-6, hi - sea)
  let kRelief = 1
  if (kind === 'barren') {
    const mareCut = -0.24 + 0.3 * unit(seed, 0x31), pole = unit(seed, 0x35) < 0.35
    eachDir(W, H, (i, x, y, z, lat) => {
      const big = N.fbm(x * 1.4 + 3, y * 1.4, z * 1.4, 4), f = N.fbm(x * 7, y * 7, z * 7, 4), low = sm(mareCut + 0.06, mareCut - 0.06, big + 0.12 * f)
      g.h[i] = (0.09 * big + 0.03 * f) * (1 - 0.85 * low) - 0.02 * low + 0.004 * low * N2.ridged(x * 6, y * 6, z * 6, 2)
      g.mat[i] = low > 0.5 ? M.mare : M.regolith
      if (pole && Math.abs(lat) > 1.28 + 0.1 * f) g.mat[i] = M.snow
    })
    const list: [number, number, number, number][] = []
    const RAW0 = 1 / 1.44, RAW1 = 1 / 25, count = a.spec?.bare ? 120 : 70
    for (let k = 0; k < count; k++) { const h1 = hash32(seed ^ 0x6f3d, k) / 4294967296, h2 = hash32(seed ^ 0x2a7b, k) / 4294967296, h3 = hash32(seed ^ 0x9c1e, k) / 4294967296; list.push([Math.asin(2 * h1 - 1), h2 * TAU - Math.PI, (1 / Math.sqrt(RAW0 - h3 * (RAW0 - RAW1))) * (Math.PI / s.rows), hash32(seed, k)]) }
    for (let k = 0; k < 190; k++) list.push([Math.asin(2 * unit(seed ^ 0x11, k) - 1), unit(seed ^ 0x12, k) * TAU - Math.PI, 0.014 + 0.03 * Math.pow(unit(seed ^ 0x13, k), 4), hash32(seed ^ 9, k)])
    list.sort((p, q) => q[2] - p[2])
    let rayed = 0
    for (const [la, lo, r, h] of list) { const young = r > 0.04 && r < 0.1 && rayed < 4 && h % 7 === 0; if (young) rayed++; crater(g, la, lo, r, young ? 1 : 0, h, r > 0.13 ? M.mare : null, M.ray) }
    kRelief = 1.9
  } else if (kind === 'lava') {
    const melt = sm(800, 1900, tempK), sun = unit(seed, 0x41)
    eachDir(W, H, (i, x, y, z) => {
      const wx = N.fbm(x * 2 + 9, y * 2, z * 2, 3) * 0.6, wy = N.fbm(x * 2, y * 2 + 9, z * 2, 3) * 0.6, wz = N.fbm(x * 2, y * 2, z * 2 + 9, 3) * 0.6
      const X = x + wx * 0.35, Y = y + wy * 0.35, Z = z + wz * 0.35
      const big = N.fbm(x * 1.5, y * 1.5, z * 1.5, 4), c1 = Math.abs(N2.sample(X * 3.1, Y * 3.1, Z * 3.1)), c2 = Math.abs(N2.sample(X * 6.5 + 4, Y * 6.5, Z * 6.5)), c3 = Math.abs(N2.sample(X * 13, Y * 13 + 4, Z * 13))
      const wide = 0.018 + 0.05 * melt, near = sm(0.35, -0.3, big)
      const crack = Math.min(c1 / (wide * 1.5), c2 / (wide * (0.35 + near)), c3 / Math.max(1e-3, wide * 1.1 * (near - 0.6)))
      const lake = big < -0.42 + 0.3 * melt - 0.1 * sun
      g.h[i] = 0.16 * big + 0.09 * Math.min(1, c1 * 5) + 0.05 * Math.min(1, c2 * 6) + 0.03 * N.ridged(x * 9, y * 9, z * 9, 3)
      g.mat[i] = M.basalt
      if (lake) { const raft = N2.ridged(X * 7, Y * 7, Z * 7, 2); g.mat[i] = raft > 0.86 ? M.bright : raft < 0.4 ? M.basalt : M.melt; g.h[i] = raft < 0.4 ? -0.02 : -0.05; g.glow[i] = raft < 0.4 ? 60 : 230 }
      else if (crack < 0.45) { g.mat[i] = M.bright; g.glow[i] = 255 } else if (crack < 1) { g.mat[i] = M.melt; g.glow[i] = 200 } else if (crack < 2.6) g.glow[i] = 60
    })
    for (let k = 0; k < 5 + (seed % 5); k++) { const la = Math.asin(1.7 * unit(seed ^ 0x51, k) - 0.85), lo = unit(seed ^ 0x52, k) * TAU - Math.PI, r = 0.12 + 0.12 * unit(seed ^ 0x53, k); volcano(g, la, lo, r) }
    kRelief = 1.5
  } else if (kind === 'icy-ocean') {
    const rung = Math.min(7, Math.floor(look.life ?? 0))
    eachDir(W, H, (i, x, y, z) => { const f = N.fbm(x * 4, y * 4, z * 4, 4), q = N2.fbm(x * 1.7, y * 1.7, z * 1.7, 3); g.h[i] = 0.05 * f; g.mat[i] = M.europa; if (q > 0.24) { const j = N2.ridged(x * 13, y * 13, z * 13, 2); g.h[i] += 0.05 * j; if (j < 0.5) g.mat[i] = rung >= 4 ? M.crevasse : M.linea } })
    arcs(g, seed, 26 + (seed % 14), rung)
    kRelief = 1.6
  } else if (kind === 'frozen') {
    const plainCut = 0.1 + 0.16 * unit(seed, 0x61)
    eachDir(W, H, (i, x, y, z, _la, _lo, X, Y) => {
      const c = matOfShade[at(X, Y)], big = N.fbm(x * 1.6 + 5, y * 1.6, z * 1.6, 4), rough = N.ridged(x * 3.4, y * 3.4, z * 3.4, 4), plain = sm(plainCut, plainCut + 0.1, big)
      const w = 0.5 * N2.sample(x * 3, y * 3, z * 3)
      const cell = Math.abs(N2.sample((x + 0.1 * w) * 8, y * 8, (z + 0.1 * w) * 8)), fis = Math.abs(N.sample(x * 2.6 + 8 + w * 0.6, y * 2.6, z * 2.6))
      g.h[i] = 0.2 * base[i] + 0.1 * big + (0.15 * Math.pow(rough, 3)) * (1 - plain) * sm(0.0, -0.25, big - 0.12) * 1.5 + 0.012 * N.fbm(x * 14, y * 14, z * 14, 3) + 0.02 * plain * Math.min(1, cell * 7)
      g.mat[i] = c === M.rock || c === M.tundra || rough > 0.84 && big < -0.16 ? M.rock : M.snow
      if (plain < 0.3 && fis < 0.013 + 0.03 * sm(0.1, -0.3, big)) { g.mat[i] = M.crevasse; g.h[i] -= 0.03 }
    })
    kRelief = 1.55
  } else {
    /* Desert, temperate, ocean and heavy worlds: the game's own cells for coast and biome, with relief, coast shelf and rock structure over them. */
    const hot = heatOf(tempK), dry = kind === 'desert' || !(a.spec?.wet ?? true)
    const ang = unit(seed, 0x71) * Math.PI, wx = Math.cos(ang), wz = Math.sin(ang)
    eachDir(W, H, (i, x, y, z, lat, _lo, X, Y) => {
      const c = at(X, Y), hh = (base[i] - sea) / range; let mt = matOfShade[c]
      const big = N.fbm(x * 1.7 + 2, y * 1.7, z * 1.7, 4), fine = N.fbm(x * 11, y * 11, z * 11, 3)
      if (MATS[mt].water) { const d = -hh + 0.05 * fine; if (mt === M.sea && d > 0.32) mt = M.deep; if (mt === M.sea && d < 0.1) mt = M.shelf; g.mat[i] = mt; g.h[i] = 0; return }
      const rd = N.ridged(x * 4.2 + 0.3 * big, y * 4.2, z * 4.2 + 0.3 * big, 5), up = sm(0.12, 0.75, hh)
      let h = 0.35 * Math.max(0, hh) + 0.3 * rd * rd * rd * (0.12 + 0.88 * up) + 0.02 * fine
      if (mt === M.sand) {
        const mesa = sm(0.06, 0.1, big + 0.12 * fine), dune = Math.sin((x * wx + z * wz) * 104 + y * 46 + 5 * N2.fbm(x * 4, y * 4, z * 4, 2)), basin = sm(-0.05, -0.2, big)
        const rift = Math.abs(N2.sample(x * 1.5 + 0.25 * fine + 3, y * 2.6, z * 1.5))
        h = 0.1 * base[i] + 0.06 * big + 0.05 * mesa + 0.05 * mesa * rd * rd * rd + 0.0042 * dune * basin * sm(-0.12, 0.3, N2.fbm(x * 6 + 5, y * 6, z * 6, 2)) + 0.006 * fine
        if (mesa > 0.5 && kind === 'desert') mt = big > 0.27 + 0.2 * unit(seed, 0x73) ? M.scarp : M.redRock
        if (rift < 0.05 && big > -0.15 && kind === 'desert') { h -= 0.13 * (1 - rift / 0.05); mt = rift < 0.02 ? M.canyon : M.scarp }
        if (basin > 0.5 && fine > 0.42) mt = M.salt
        if (dry && hot < 0.2 && Math.abs(lat) > 1.22 + 0.16 * fine - 0.1 * big) mt = M.snow
      } else if ((mt === M.rock || mt === M.taiga || mt === M.tundra) && hh > 0.35 && rd > 0.72) mt = M.snow
      else if (rd > 0.86 && hh > 0.3 && mt !== M.snow) mt = M.rock
      g.mat[i] = mt; g.h[i] = h
    })
    kRelief = kind === 'desert' ? 2 : 1.0
  }
  for (const hit of more.hits ?? []) strike(g, hit, seed, kind === 'desert' ? M.beach : M.ray)
  const { dE, dN } = slopes(g, kRelief)
  const airless = kind === 'barren' || kind === 'lava' || clim?.airless === true
  const pale = clim?.paleSky === true
  const cover = !airless && more.clouds !== false && kind !== 'icy-ocean' ? (kind === 'desert' ? 0.1 : kind === 'frozen' ? 0.22 : kind === 'ocean' ? 0.46 : 0.33) : 0
  const cl = cover > 0.05 ? clouds2(seed, more.cloudCut ?? cover, kind) : null
  return { W, H, mat: g.mat, dE, dN, glow: g.glow.some((v) => v > 0) ? g.glow : null, ramps: rampsFor(look, slot['planet' as never]?.['massEarth'] ?? 1, tempK), cloud: cl?.map ?? null, cw: 512, ch: 256, atm: airless || kind === 'icy-ocean' ? null : kind === 'desert' ? { day: C.peach, night: C.maroon, haze: 1.1 } : pale ? { day: C.steel, night: C.navy, haze: 1.6 } : { day: C.cyan, night: C.indigo, haze: 2.2 }, light: lightsOf(s, clim, W, H, look), ring: ringLook(s, 'rock', 0), giant: false, heat: 0, gain: kind === 'barren' ? 0.83 : 1, relief: kind === 'lava' ? 0.7 : kind === 'barren' ? 0.95 : 0.52 }
}
function volcano(g: Grid, la: number, lo: number, r: number): void {
  const { W, H } = g, sl = Math.sin(la), c0 = Math.cos(la)
  eachBox(W, H, la, lo, r, (i, lat, lon) => { const d = Math.acos(Math.min(1, sl * Math.sin(lat) + c0 * Math.cos(lat) * Math.cos(lon - lo))) / r; if (d >= 1) return; const th = Math.atan2(lat - la, (lon - lo) * c0); g.h[i] = g.h[i] * d + r * 0.8 * (1 - d) * (1 - d) - (d < 0.14 ? r * 0.3 : 0); const run = Math.abs(Math.sin(th * 2.5 + 3 * Math.sin(d * 5 + la * 9))); if (d < 0.11) { g.mat[i] = M.bright; g.glow[i] = 255 } else if (run < 0.12 * (1 - d) && d < 0.85) { g.mat[i] = M.melt; g.glow[i] = 200 } else { g.mat[i] = M.basalt; g.glow[i] = d < 0.25 ? 90 : 0 } })
}
function eachBox(W: number, H: number, la: number, lo: number, r: number, f: (i: number, lat: number, lon: number) => void): void {
  const y0 = Math.max(0, Math.floor(((Math.PI / 2 - la - r) / Math.PI) * H)), y1 = Math.min(H - 1, Math.ceil(((Math.PI / 2 - la + r) / Math.PI) * H)), c0 = Math.round(((lo + Math.PI) / TAU) * W)
  for (let Y = y0; Y <= y1; Y++) { const lat = Math.PI / 2 - ((Y + 0.5) / H) * Math.PI, half = Math.min(W / 2, Math.ceil((r / Math.max(0.03, Math.cos(lat)) / TAU) * W) + 1); for (let k = -half; k < half; k++) { const X = (((c0 + k) % W) + W) % W; f(Y * W + X, lat, lo + (k / W) * TAU) } }
}
/* An impact: molten while young, then a dark crater with bright rays on rock and a ring of cloud and wave at sea is left to the splash. */
function strike(g: Grid, hit: Hit, seed: number, ray: number): void {
  const r = hit.radiusCells * (Math.PI / 64), molten = Math.max(0, 1 - hit.age / 3)
  crater(g, hit.lat, hit.lon, r, 1, hash32(seed, Math.round(hit.lon * 1000)), molten > 0.05 ? M.char : M.char, hit.age < 400 ? ray : null, 1.1)
  if (molten > 0.02) { const N = new ValueNoise3(seed ^ 0xbeef), sl = Math.sin(hit.lat), cl = Math.cos(hit.lat); eachBox(g.W, g.H, hit.lat, hit.lon, r * 1.15, (i, lat, lon) => { const d = Math.acos(Math.min(1, sl * Math.sin(lat) + cl * Math.cos(lat) * Math.cos(lon - hit.lon))) / r; const x = Math.cos(lat) * Math.cos(lon), z = Math.cos(lat) * Math.sin(lon), y = Math.sin(lat); const c = Math.abs(N.sample(x * 22, y * 22, z * 22)) + Math.max(0, d - 0.7) * 1.2; if (d < 1.1 && c < 0.42 * molten + 0.03) { g.mat[i] = c < 0.22 * molten ? M.bright : M.melt; g.glow[i] = 90 + 165 * molten } }) }
}
/* The great cracks of an ice shell: long arcs that cross, each a dark line between two bright ridges; life warms them from rust to teal light. */
function arcs(g: Grid, seed: number, count: number, rung: number): void {
  const { W, H } = g, N = new ValueNoise3(seed ^ 0x88)
  for (let k = 0; k < count; k++) {
    const a = Math.asin(2 * unit(seed ^ 0x81, k) - 1), b = unit(seed ^ 0x82, k) * TAU, px = Math.cos(a) * Math.cos(b), py = Math.sin(a), pz = Math.cos(a) * Math.sin(b), off = 0.75 * (unit(seed ^ 0x83, k) - 0.5), wide = k < 6 ? 0.016 : 0.0075, from = unit(seed ^ 0x84, k) * TAU, len = 1.2 + 3.2 * unit(seed ^ 0x85, k)
    const ex = -pz / Math.hypot(px, pz), ez = px / Math.hypot(px, pz), fx = py * ez, fy = pz * ex - px * ez, fz = -py * ex
    const lit = rung >= 1 && k < [0, 4, 6, 8, 12, 17, 24, 40][rung]
    for (let t = 0; t < len * 700; t++) { const th = from + t / 700, w = off + 0.03 * N.fbm(k * 3.1, th * 2, 0.5, 3) + 0.05 * Math.sin(th * (2 + (k % 4)) + k), c = Math.sqrt(1 - w * w)
      const dx = px * w + c * (Math.cos(th) * ex + Math.sin(th) * fx), dy = py * w + c * Math.sin(th) * fy, dz = pz * w + c * (Math.cos(th) * ez + Math.sin(th) * fz)
      const la = Math.asin(Math.max(-1, Math.min(1, dy))), lo = Math.atan2(dz, dx)
      eachBox(W, H, la, lo, wide * 2.2, (i, lat, lon) => { const d = Math.hypot(lat - la, (lon - lo) * Math.cos(la)) / wide; if (d < 0.75) { g.mat[i] = lit ? (rung >= 4 && d < 0.5 ? M.glowIce : M.crevasse) : M.linea; g.h[i] = -0.012; if (lit && rung >= 4 && d < 0.5) g.glow[i] = 0 } else if (d < 1.9 && g.h[i] > -0.01) g.h[i] = Math.max(g.h[i], 0.05 + wide * 0.9 * (1.9 - d)) }) }
  }
}
/* Weather in one map: a warped field stretched along the winds, cut by latitude into a wet belt, clear belts and storm tracks, wound up round a few lows. */
export function clouds2(seed: number, cover: number, kind: string): { map: Uint8Array } {
  const W = 512, H = 256, N = new ValueNoise3(seed ^ 0x3c6e), map = new Uint8Array(W * H)
  const lows: [number, number, number, number, number, number][] = []
  const nl = kind === 'desert' ? 2 : 7
  for (let k = 0; k < nl; k++) { const sg = k % 2 ? -1 : 1, la = sg * (k < 3 ? 0.2 + 0.25 * unit(seed ^ 0x91, k) : 0.65 + 0.35 * unit(seed ^ 0x91, k)), lo = unit(seed ^ 0x92, k) * TAU; lows.push([Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo), k < 3 ? 0.2 : 0.42 + 0.2 * unit(seed ^ 0x93, k), sg, k < 3 ? 1 : 0]) }
  eachDir(W, H, (i, x0, y0, z0) => {
    let x = x0, y = y0, z = z0, eye = 0, arm = 0
    for (const [cx, cy, cz, r, sg, hur] of lows) { const d = Math.acos(Math.min(1, Math.max(-1, x * cx + y * cy + z * cz))) / r; if (d >= 1) continue
      const f = (1 - d) * (1 - d), an = sg * (hur ? 6 : 3.4) * f, c = Math.cos(an), s = Math.sin(an), dt = (x * cx + y * cy + z * cz) * (1 - c)
      const X = x * c + (cy * z - cz * y) * s + cx * dt, Y = y * c + (cz * x - cx * z) * s + cy * dt, Z = z * c + (cx * y - cy * x) * s + cz * dt; x = X; y = Y; z = Z
      if (hur) { arm = Math.max(arm, d < 0.07 ? -1 : 0.55 * (1 - d)); if (d < 0.07) eye = 1 } else arm = Math.max(arm, 0.16 * (1 - d)) }
    const lat = Math.asin(y0), al = Math.abs(lat)
    const wx = N.fbm(x * 1.6 + 4, y * 1.6, z * 1.6, 3), wy = N.fbm(x * 1.6, y * 1.6 + 7, z * 1.6, 3)
    const f = N.fbm(x * 2.4 + 0.9 * wx, y * 5.2 + 1.2 * wy, z * 2.4 - 0.9 * wx, 5)
    const belt = 0.3 * Math.exp(-((al / 0.16) ** 2)) - 0.26 * Math.exp(-(((al - 0.45) / 0.17) ** 2)) + 0.17 * Math.exp(-(((al - 0.95) / 0.25) ** 2))
    const v = eye ? 0 : 0.5 + (f + belt + arm - (0.33 - 0.62 * (cover - 0.3))) * 1.9
    map[i] = Math.max(0, Math.min(255, v * 255))
  })
  return { map }
}
/* Night lights: every lit cell of today's map becomes a small town, a bright heart with thinning streets, joined to its neighbours by faint roads. */
function lightsOf(s: Surface, clim: Climate | undefined, W: number, H: number, look: PlanetLook): Uint8Array | null {
  const civ = look.civ
  if (civ === undefined || civ.stage >= 6 || clim === undefined) return null
  const out = new Uint8Array(W * H), k = W / s.cols, f = []
  const seed = s.seed
  for (let c = 0; c < s.cols * s.rows; c++) { const code = clim.shade[c]; if (code < 55 || code >= 200) continue; const kind = (code - LIFE_SHADE.shoreLand - 9) % 4; if (kind >= 2) f.push([c % s.cols, (c / s.cols) | 0, kind]) }
  const line = INK_BASE + civ.hue * 3 + 2, bold = INK_BASE + 8 * 3 + civ.hue * 4, warm = civ.stage <= 1 ? line : bold + 2, dim = civ.stage <= 1 ? INK_BASE + civ.hue * 3 + 1 : line
  const set = new Map(f.map((q) => [q[1] * s.cols + q[0], q]))
  for (const [c, r, kind] of f) {
    const jx = (c + 0.2 + 0.6 * unit(seed ^ 0xa1, r * 128 + c)) * k, jy = (r + 0.2 + 0.6 * unit(seed ^ 0xa2, r * 128 + c)) * k, big = kind === 3 ? 1 : 0.35 + 0.35 * unit(seed, r * 128 + c), st = Math.max(1, 1 / Math.cos(Math.PI / 2 - (jy / H) * Math.PI))
    const R = 1.8 + 3.6 * big
    for (let y = -7; y <= 7; y++) for (let x = -14; x <= 14; x++) { const X = Math.floor(jx + x + W) % W, Y = Math.floor(jy + y); if (Y < 0 || Y >= H) continue; const d = Math.hypot(x / st, y) / R, h = unit(seed ^ 0xa3, Y * W + X), spoke = Math.min(Math.abs(x / st), Math.abs(y), Math.abs(x / st - y) * 0.7) < 0.6; if (d < 0.26 * big + 0.1) out[Y * W + X] = big > 0.8 && civ.stage > 1 ? C.white : warm; else if (d < 1 && (h < 0.3 * (1 - d) || (spoke && h < 0.6))) out[Y * W + X] ||= h < 0.2 ? warm : dim }
    for (const [dc, dr] of [[2, 0], [1, 1], [0, 2], [2, 1], [-1, 2], [3, 0]]) { const o = set.get((r + dr) * s.cols + ((c + dc + s.cols) % s.cols)); if (!o || unit(seed ^ 0xa4, r * 128 + c + dc) > 0.4) continue; const ex = (o[0] + 0.2 + 0.6 * unit(seed ^ 0xa1, o[1] * 128 + o[0])) * k, ey = (o[1] + 0.2 + 0.6 * unit(seed ^ 0xa2, o[1] * 128 + o[0])) * k; if (Math.abs(ex - jx) > 40) continue; const L = Math.hypot(ex - jx, ey - jy); for (let t = 0; t < L; t += 2) { const X = Math.floor(jx + ((ex - jx) * t) / L), Y = Math.floor(jy + ((ey - jy) * t) / L); if (X >= 0 && X < W && Y < H) out[Y * W + X] ||= dim } }
  }
  return out
}

/* Rings: broad plates of ringlets with real gaps, each plate its own ice or dust. */
export function ringLook(s: Surface, body: 'gas' | 'ice' | 'rock', fam: number): RingLook | null {
  const spec = s.rings
  if (!spec) return null
  const n = 256, density = new Float32Array(n), ink = new Uint8Array(n), dark = new Uint8Array(n), sd = spec.seed
  const sets = body === 'ice' ? [[C.haze, C.steel], [C.glacier, C.steel], [C.steel, C.slate]] : body === 'rock' ? [[C.rock, C.darkRock], [C.desert, C.ochre]] : fam % 2 === 0 ? [[C.sand, C.ochre], [C.desert, C.darkRock], [C.snow, C.haze], [C.rock, C.darkRock]] : [[C.mist, C.steel], [C.sand, C.ochre], [C.snow, C.haze], [C.desert, C.darkRock]]
  const plates = 3 + (sd % 3), cuts = [0]
  for (let k = 1; k < plates; k++) cuts.push(k / plates + 0.18 * (unit(sd, 60 + k) - 0.5))
  cuts.push(1)
  const gap = (((spec.gapInner + spec.gapOuter) / 2 - spec.inner) / (spec.outer - spec.inner))
  for (let q = 0; q < n; q++) { const f = q / (n - 1); let p = 0; while (p < plates - 1 && f > cuts[p + 1]) p++; const set = sets[hash32(sd, 70 + p) % sets.length], d = [0.95, 0.55, 0.8, 0.3, 0.7][hash32(sd, 80 + p) % 5] * (p === 0 ? 0.55 : 1), fine = unit(sd ^ 0x99, (q / 5) | 0)
    ink[q] = fine > 0.78 ? set[1] : set[0]; dark[q] = set[1]
    density[q] = f < 0.015 || f > 0.985 || Math.abs(f - gap) < 0.045 || Math.abs(f - cuts[p + 1]) < 0.012 ? 0 : Math.min(1, d * (0.72 + 0.5 * fine)) }
  return { spec, density, ink, dark }
}

const FAM_GAS: readonly (readonly (readonly number[])[])[] = [
  [[C.maroon, C.ochre, C.desert, C.sand, C.snow, C.white], [C.maroon, C.darkRock, C.ochre, C.desert, C.sand, C.snow], [C.crust, C.maroon, C.rust, C.ember, C.peach, C.sand], [C.crust, C.maroon, C.maroon, C.rust, C.ember, C.peach]],
  [[C.crust, C.maroon, C.ember, C.peach, C.sand, C.white], [C.crust, C.maroon, C.rust, C.ember, C.peach, C.sand], [C.crust, C.crust, C.maroon, C.rust, C.ember, C.peach], [C.abyss, C.crust, C.crust, C.maroon, C.rust, C.ember]],
  [[C.darkRock, C.ochre, C.desert, C.sand, C.sand, C.white], [C.darkRock, C.ochre, C.desert, C.desert, C.sand, C.snow], [C.crust, C.darkRock, C.ochre, C.ochre, C.desert, C.sand], [C.crust, C.crust, C.darkRock, C.darkRock, C.ochre, C.desert]],
  [[C.navy, C.steel, C.haze, C.mist, C.snow, C.white], [C.navy, C.slate, C.steel, C.haze, C.mist, C.snow], [C.deep, C.navy, C.slate, C.steel, C.haze, C.mist], [C.abyss, C.navy, C.darkRock, C.rock, C.desert, C.sand]],
  [[C.darkRock, C.rock, C.haze, C.mist, C.snow, C.white], [C.darkRock, C.ochre, C.desert, C.sand, C.mist, C.white], [C.crust, C.darkRock, C.ochre, C.desert, C.desert, C.sand], [C.crust, C.taiga, C.darkRock, C.toxic, C.ochre, C.desert]],
]
const FAM_ICE: readonly (readonly (readonly number[])[])[] = [
  [[C.indigo, C.teal, C.cyan, C.ice, C.snow, C.white], [C.indigo, C.teal, C.cyan, C.cyan, C.ice, C.ice], [C.deep, C.indigo, C.teal, C.cyan, C.cyan, C.ice], [C.deep, C.indigo, C.indigo, C.teal, C.teal, C.cyan]],
  [[C.oceanMid, C.ocean, C.oceanShallow, C.oceanShallow, C.glacier, C.white], [C.oceanDeep, C.oceanMid, C.ocean, C.oceanShallow, C.oceanShallow, C.glacier], [C.abyss, C.oceanDeep, C.oceanMid, C.ocean, C.ocean, C.oceanShallow], [C.abyss, C.oceanDeep, C.oceanDeep, C.oceanMid, C.oceanMid, C.ocean]],
  [[C.navy, C.steel, C.haze, C.glacier, C.snow, C.white], [C.navy, C.slate, C.steel, C.haze, C.glacier, C.snow], [C.deep, C.navy, C.slate, C.steel, C.steel, C.haze], [C.abyss, C.deep, C.navy, C.slate, C.slate, C.steel]],
  [[C.teal, C.cyan, C.ice, C.ice, C.snow, C.white], [C.indigo, C.teal, C.cyan, C.ice, C.ice, C.snow], [C.indigo, C.teal, C.cyan, C.cyan, C.ice, C.ice], [C.deep, C.indigo, C.teal, C.teal, C.cyan, C.cyan]],
  [[C.indigo, C.teal, C.cyan, C.ice, C.snow, C.white], [C.indigo, C.teal, C.teal, C.cyan, C.ice, C.snow], [C.deep, C.indigo, C.teal, C.teal, C.cyan, C.ice], [C.deep, C.deep, C.indigo, C.indigo, C.teal, C.cyan]],
]
const HOT = [[C.crust, C.maroon, C.rust, C.ember, C.peach, C.sand], [C.void, C.crust, C.maroon, C.rust, C.ember, C.peach], [C.void, C.abyss, C.crust, C.maroon, C.rust, C.ember], [C.void, C.void, C.abyss, C.crust, C.maroon, C.rust]]
const VENUS = [[C.crust, C.rust, C.desert, C.sand, C.sand, C.white], [C.crust, C.maroon, C.ochre, C.desert, C.sand, C.sand], [C.crust, C.maroon, C.darkRock, C.ochre, C.desert, C.sand], [C.crust, C.maroon, C.rust, C.ochre, C.desert, C.desert]]
const HAZE = [[C.navy, C.slate, C.steel, C.haze, C.mist, C.snow], [C.navy, C.slate, C.steel, C.haze, C.haze, C.mist], [C.deep, C.navy, C.slate, C.steel, C.haze, C.haze], [C.deep, C.navy, C.slate, C.steel, C.steel, C.haze]]

function giant(a: GlobeAsk, s: Surface, kind: string, tempK: number, look: PlanetLook, W = 1024): Baked {
  const H = W / 2, n = W * H, seed = s.seed, N = new ValueNoise3(seed ^ 0x6a17), N2 = new ValueNoise3(seed ^ 0x6a99)
  const slot = slotOf(a), name = (slot as never as { planet: { name: string } }).planet.name
  const fam = giantFamilyOf(name), jup = kind === 'gas-giant', hot = kind === 'hot-jupiter', ven = kind === 'greenhouse', haze = kind === 'sub-neptune', ice = kind === 'ice-giant'
  const set = hot ? HOT : ven ? VENUS : haze ? HAZE : ice ? FAM_ICE[fam] : FAM_GAS[fam]
  const calm = unit(seed, 0x21), belts = ice || haze ? 3 + 3 * unit(seed, 0x22) : hot ? 4 + 2 * unit(seed, 0x22) : 6 + 5 * unit(seed, 0x22)
  /* the belts: alternating light and dark lanes of uneven width, each with its own depth */
  const edges: number[] = [-1.6], tone: number[] = []
  let la = -1.6, k = 0
  while (la < 1.6) { la += (3.2 / (belts * 2)) * (0.45 + 1.1 * unit(seed ^ 0x23, k)); edges.push(la); tone.push(k % 2 === 0 ? 0.08 + 0.3 * unit(seed ^ 0x24, k) : 0.5 + 0.5 * unit(seed ^ 0x24, k)); k++ }
  const band = (lat: number): number => { let j = 0; while (j < tone.length - 1 && lat > edges[j + 1]) j++; const w = ice ? 0.07 : haze ? 0.16 : 0.018; const up = sm(edges[j + 1] - w, edges[j + 1] + w, lat), dn = sm(edges[j] + w, edges[j] - w, lat); return tone[j] * (1 - 0.5 * up - 0.5 * dn) + (tone[Math.min(tone.length - 1, j + 1)] ?? 0) * 0.5 * up + (tone[Math.max(0, j - 1)] ?? 0) * 0.5 * dn }
  const spots: { x: number; y: number; z: number; r: number; sg: number; t: number; la: number; lo: number }[] = []
  const add = (lat: number, lon: number, r: number, t: number): void => { spots.push({ x: Math.cos(lat) * Math.cos(lon), y: Math.sin(lat), z: Math.cos(lat) * Math.sin(lon), r, sg: lat > 0 ? -1 : 1, t, la: lat, lo: lon }) }
  const stormy = unit(seed, 0x51) < 0.45
  if (stormy && !ven && !haze) add((unit(seed, 0x52) - 0.5) * 0.9, unit(seed, 0x53) * TAU - Math.PI, 0.17 + 0.1 * unit(seed, 0x54), ice ? 1 : 0.8 + 0.2 * unit(seed, 0x55))
  if (jup) { const row = (unit(seed, 0x56) < 0.5 ? -1 : 1) * (0.55 + 0.25 * unit(seed, 0x57)), m = 3 + (seed % 6); for (let q = 0; q < m; q++) add(row + 0.02 * Math.sin(q * 3), unit(seed, 0x58) * TAU + q * 0.42, 0.045 + 0.02 * unit(seed, 0x59 + q), 0); for (let q = 0; q < 6; q++) add((unit(seed ^ 0x5a, q) - 0.5) * 2, unit(seed ^ 0x5b, q) * TAU, 0.04 + 0.05 * unit(seed ^ 0x5c, q), q % 2 ? 0 : 0.9) }
  const mat = new Uint8Array(n), v = new Float32Array(n), glow = hot ? new Uint8Array(n) : null
  const turb = (hot ? 0.1 : jup ? 0.05 + 0.06 * (1 - calm) : ven ? 0.12 : 0.03)
  eachDir(W, H, (i, x0, y0, z0, lat0, lon0) => {
    let x = x0, y = y0, z = z0, core = -1, coreT = 0, ringd = 0
    for (const p of spots) { const c = x * p.x + y * p.y + z * p.z; if (c < Math.cos(Math.min(1.5, p.r * 2.6))) continue; let dl = lon0 - p.lo; dl = Math.atan2(Math.sin(dl), Math.cos(dl)); const d = Math.hypot((dl * Math.cos(p.la)) / 1.75, lat0 - p.la) / p.r; if (d >= 1.7) continue
      const f = Math.max(0, 1 - d / 1.7), an = p.sg * 4.6 * f * f, co = Math.cos(an), si = Math.sin(an), dt = (x * p.x + y * p.y + z * p.z) * (1 - co), X = x * co + (p.y * z - p.z * y) * si + p.x * dt, Y = y * co + (p.z * x - p.x * z) * si + p.y * dt, Z = z * co + (p.x * y - p.y * x) * si + p.z * dt; x = X; y = Y; z = Z; if (d < 1) { core = d; coreT = p.t } else ringd = Math.max(ringd, 1 - (d - 1) / 0.35) }
    const lat = Math.asin(Math.max(-1, Math.min(1, y)))
    /* eddies: the lane edges roll up where winds shear past each other, and long streaks follow the wind */
    const w1 = N.fbm(x * 2.2, y * 6, z * 2.2, 3), w2 = N.fbm(x * 5 + 3 * w1, y * 13, z * 5 - 3 * w1, 4)
    const roll = N2.fbm(x * 9 + 2.4 * w2, y * 16, z * 9 - 2.4 * w2, 3)
    let lt = lat + turb * (w1 * 0.8 + w2 * 0.75) + (jup || hot ? 0.022 * roll : 0)
    if (ven) lt = Math.abs(lat) * 1 - 0.32 * Math.cos(lon0 + unit(seed, 0x26) * 6) * Math.cos(lat) + 0.16 * w1 + 0.07 * w2
    let t = band(lt) + (jup || hot ? 0.24 : ven ? 0.22 : 0.07) * N2.fbm(x * 3 + w2, y * 34, z * 3 - w2, 3) + 0.1 * roll * (jup || hot ? 1 : 0.3)
    if (Math.abs(lat) > 1.12 && !ven) t = t * 0.4 + (jup ? 0.6 : 0.15) * 0.6 + 0.14 * roll
    if (core >= 0) { const sw = N2.fbm(x * 8, y * 14, z * 8, 2); t = coreT * (1 - 0.35 * sm(0.5, 1, core)) + 0.22 * sw + (core > 0.82 ? (coreT > 0.5 ? -0.5 : 0.3) : 0) } else if (ringd > 0) t = t * (1 - ringd) + 0.02 * ringd
    if (ice) { const wisp = N2.ridged(x * 1.6, y * 15 + 2 * w1, z * 1.6, 3); if (wisp > 0.9 && w1 > 0.02) t = -0.2 }
    v[i] = t
  })
  const h = new Float32Array(n)
  for (let i = 0; i < n; i++) { const t = Math.max(0, Math.min(0.999, v[i])), q = t * 12; mat[i] = 12 - 1 - Math.floor(q); h[i] = -t * 0.022 }
  /* twelve tones: the four ramps of the family and dithered steps between them are resolved to a ramp each */
  const ramps = new Uint8Array(MATS.length * 6)
  const mix = (A: readonly number[], B: readonly number[], f: number, q: number): number => { const p = A[q] * 3, r = B[q] * 3; const c = [0, 1, 2].map((e) => PALETTE_RGB[p + e] * (1 - f) + PALETTE_RGB[r + e] * f); return nearest(c[0], c[1], c[2]) }
  for (let m = 0; m < 12; m++) { const t = ((11 - m) / 11) * 3, j = Math.min(2, Math.floor(t)), f = t - j; for (let q = 0; q < 6; q++) ramps[m * 6 + q] = f < 0.2 ? set[j][q] : f > 0.8 ? set[j + 1][q] : mix(set[j], set[j + 1], f, q) }
  if (glow) for (let i = 0; i < n; i++) glow[i] = Math.max(0, Math.min(255, (v[i] - 0.1) * 380))
  const { dE, dN } = slopes({ W, H, h, mat, glow: mat }, ice || haze ? 1.1 : 1.5)
  return { W, H, mat, dE, dN, glow, ramps, cloud: null, cw: 1, ch: 1, atm: hot ? { day: C.ember, night: C.crust, haze: 0.6 } : ven ? { day: C.sand, night: C.maroon, haze: 1.4 } : ice ? { day: C.ice, night: C.indigo, haze: 1.8 } : haze ? { day: C.mist, night: C.navy, haze: 2.4 } : null, light: null, ring: ringLook(s, ice || haze ? 'ice' : 'gas', fam), giant: true, heat: hot ? 1 : ven ? 0.5 : 0, relief: 0.6 }
}
void BOGUS; void TERRAIN; void BIOME; void BIOME_SHADE_BASE; void axialTiltRad; void planetSeed
