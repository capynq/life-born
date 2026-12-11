import { hash32 } from '../sim/rng'
import { bayer, ditherPick } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'

/* The comet's solid nucleus (LB-129 P2): an irregular outline from the shape seed, lit from the star's side through a fake 3D normal (three-quarter light, so most of the face is lit), with a dithered terminator, a night side that keeps the same outline a shade above the sky, a few dark pits and bright ice patches from the seed. Its detail ramps in with size (DETAIL_FROM_PX to DETAIL_FULL_PX), so a growing nucleus goes disc, then potato, then a pitted two-lobed body with no jump. Never a circle once detailed: the elongation is at least ELONG_MIN. */

const TAU = 2 * Math.PI
const U32 = 1 / 4294967296
const DETAIL_FROM_PX = 3
const DETAIL_FULL_PX = 10
const ELONG_MIN = 0.17
const ELONG_SPAN = 0.17
const LUMPS = 3
const LUMP_DEPTH = 0.13
const LIGHT_Z = 0.85
const NIGHT_BASE = 0.45
const NIGHT_ROUGH = 0.4
const PITS_MAX = 5
const PIT_FROM_PX = 7
const ICE_FROM_PX = 12
const PIT_DARK = 0.55
const ICE_RAGGED = 0.35
const PIT_WALL = 0.5
const ICE_LIT_MIN = 0.35
const RAMP = [C.abyss, C.deep, C.darkRock, C.rockyDust, C.rock] as const
const SHADE_GAMMA = 1.3
const ROUGH = 0.22
const ROUGH_CELLS = 3.2
const FINE_CELLS = 11
const FINE_SHARE = 0.45
const FINE_SALT = 0x5bd1e995

export interface NucleusShape {
  seed: number
  elong: number
  rot: number
  lumpAmp: number[]
  lumpPhase: number[]
  pits: { x: number; y: number; r: number }[]
  ice: { x: number; y: number; r: number }[]
  bend: number
  jets: number[]
}

const unit = (seed: number, salt: number): number => hash32(seed, salt) * U32

/* Everything the seed fixes about the nucleus, in body coordinates (the unit disc turned by `rot`). Pure. */
export function nucleusShapeOf(seed: number): NucleusShape {
  const lumpAmp: number[] = []
  const lumpPhase: number[] = []
  for (let k = 0; k < LUMPS; k++) {
    lumpAmp.push(LUMP_DEPTH * (0.4 + 0.6 * unit(seed, 10 + k)) / (k + 1))
    lumpPhase.push(unit(seed, 20 + k) * TAU)
  }
  const pits: NucleusShape['pits'] = []
  const pitCount = 2 + Math.floor(unit(seed, 30) * (PITS_MAX - 1))
  for (let k = 0; k < pitCount; k++) {
    const a = unit(seed, 31 + 3 * k) * TAU
    const d = 0.65 * Math.sqrt(unit(seed, 32 + 3 * k))
    pits.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.12 + 0.13 * unit(seed, 33 + 3 * k) })
  }
  const ice: NucleusShape['ice'] = []
  for (let k = 0; k < 2; k++) {
    const a = unit(seed, 60 + 2 * k) * TAU
    const d = 0.55 * Math.sqrt(unit(seed, 61 + 2 * k))
    ice.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.08 + 0.07 * unit(seed, 70 + k) })
  }
  const jets = [unit(seed, 80) - 0.5, unit(seed, 81) - 0.5, unit(seed, 82) - 0.5]
  return { seed, elong: ELONG_MIN + ELONG_SPAN * unit(seed, 1), rot: unit(seed, 2) * TAU, lumpAmp, lumpPhase, pits, ice, bend: unit(seed, 3) < 0.5 ? -1 : 1, jets }
}

/* How much of the seeded detail a nucleus of mean radius `r` px shows: 0 as a plain disc, 1 in full. */
export function detailOf(r: number): number {
  const t = (r - DETAIL_FROM_PX) / (DETAIL_FULL_PX - DETAIL_FROM_PX)
  return t <= 0 ? 0 : t >= 1 ? 1 : t
}

/* The outline's radius (in mean radii) at body angle `psi` with detail `k`: an oval that pinches to a waist when elongated (1 + e cos 2psi is concave at its narrow sides past e = 0.2), plus a few lumps. */
export function edgeOf(shape: NucleusShape, psi: number, k: number): number {
  let edge = 1 + shape.elong * (0.25 + 0.75 * k) * Math.cos(2 * psi)
  for (let j = 0; j < shape.lumpAmp.length; j++) {
    edge += k * shape.lumpAmp[j] * Math.sin((j + 3) * psi + shape.lumpPhase[j])
  }
  return edge
}

/* Bilinear value noise in body coordinates from the seed, -1 to 1: the rough ground of the nucleus, turning with it. */
function roughAt(seed: number, gx: number, gy: number): number {
  const ix = Math.floor(gx)
  const iy = Math.floor(gy)
  const fx = gx - ix
  const fy = gy - iy
  const at = (x: number, y: number): number => unit(seed, 1000 + ((x + 64) * 131 + (y + 64)) * 7)
  const top = at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx
  const bottom = at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx
  return 2 * (top * (1 - fy) + bottom * fy) - 1
}

function spotAt(spots: readonly { x: number; y: number; r: number }[], bx: number, by: number): number {
  for (let k = 0; k < spots.length; k++) {
    const s = spots[k]
    if (Math.hypot(bx - s.x, by - s.y) < s.r) {
      return k
    }
  }
  return -1
}

/* Draws the nucleus of mean radius `r` at (cx, cy), lit from the unit direction (lx, ly) toward the star. */
export function drawNucleus(fb: Framebuffer, cx: number, cy: number, r: number, shape: NucleusShape, lx: number, ly: number): void {
  const k = detailOf(r)
  const lz = LIGHT_Z
  const ln = Math.hypot(lx, ly, lz)
  const Lx = lx / ln
  const Ly = ly / ln
  const Lz = lz / ln
  const cosR = Math.cos(shape.rot)
  const sinR = Math.sin(shape.rot)
  const bLx = lx * cosR + ly * sinR
  const bLy = -lx * sinR + ly * cosR
  const reach = Math.ceil(r * (1 + shape.elong + LUMP_DEPTH)) + 1
  const ccx = Math.round(cx)
  const ccy = Math.round(cy)
  const x0 = Math.max(0, ccx - reach)
  const x1 = Math.min(fb.width - 1, ccx + reach)
  const y0 = Math.max(0, ccy - reach)
  const y1 = Math.min(fb.height - 1, ccy + reach)
  const pits = r >= PIT_FROM_PX
  const ice = r >= ICE_FROM_PX
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const bx = (dx * cosR + dy * sinR) / r
      const by = (-dx * sinR + dy * cosR) / r
      const d = Math.hypot(bx, by)
      const edge = edgeOf(shape, Math.atan2(by, bx), k)
      if (d > edge) {
        continue
      }
      const u = d / edge
      const nz = Math.sqrt(Math.max(0, 1 - u * u))
      const s = d === 0 ? 0 : u / d
      let lam = ((dx * s) / r) * Lx + ((dy * s) / r) * Ly + nz * Lz
      const rough = roughAt(shape.seed, bx * ROUGH_CELLS, by * ROUGH_CELLS) + FINE_SHARE * roughAt(shape.seed ^ FINE_SALT, bx * FINE_CELLS, by * FINE_CELLS)
      lam += k * ROUGH * rough * (lam > 0 ? 1 : 0)
      const pit = pits ? spotAt(shape.pits, bx, by) : -1
      if (pit >= 0 && lam > 0) {
        const p = shape.pits[pit]
        const rx = (bx - p.x) / p.r
        const ry = (by - p.y) / p.r
        const wall = (rx * bLx + ry * bLy) * Math.hypot(rx, ry)
        lam = lam * (PIT_DARK - PIT_WALL * wall)
      }
      const patch = ice ? spotAt(shape.ice, bx, by) : -1
      if (patch >= 0 && lam > ICE_LIT_MIN) {
        const p = shape.ice[patch]
        const inner = 1 - Math.hypot(bx - p.x, by - p.y) / p.r + ICE_RAGGED * rough
        if (inner > bayer(x, y)) {
          fb.set(x, y, inner > 0.6 && lam > 0.7 ? C.glacier : C.haze)
          continue
        }
      }
      const v = Math.pow(Math.min(1, Math.max(0, lam)), SHADE_GAMMA) * (RAMP.length - 2) + (lam > 0 ? 1 : 0)
      const i = Math.min(RAMP.length - 2, Math.floor(v))
      if (lam <= 0) {
        fb.set(x, y, u > 0.9 ? C.deep : ditherPick(C.abyss, C.deep, NIGHT_BASE + k * NIGHT_ROUGH * rough, x, y))
        continue
      }
      fb.set(x, y, ditherPick(RAMP[i], RAMP[i + 1], v - i, x, y))
    }
  }
}
