import { hash32 } from '../sim/rng'
import { N_ANN, TEX_N, annulusRadius } from './closeHoleTable'
import { R_ISCO } from './closeHoleOrbit'
import { CALM_S } from './remnant.constants'
import { bell, ease01, wrap01 } from './remnantPaint'
import type { DiscTone } from './closeHoleShade'

/* The gas of a disc: long streaks baked once as radius rows by angle, carried round by Kepler's law, the inside faster. Two copies half a cycle apart cross-fade, so the shear never winds the streaks up; each cycle starts them from a new angle. A feeding disc adds two dark lanes, a bright one between them and one hot spot. */

const LATTICES = [
  { rows: 15, turns: 5, seed: 11, share: 1.15 },
  { rows: 34, turns: 9, seed: 23, share: 0.75 },
  { rows: 8, turns: 3, seed: 41, share: 0.7 },
] as const
const TURNS_PER_S = 0.5
const LANES = [
  { r: 12.4, width: 0.55, depth: -0.3 },
  { r: 18.2, width: 0.8, depth: -0.36 },
  { r: 15, width: 1.4, depth: 0.1 },
] as const
const LANE_FULL_PX = 6
const GRAIN = { base: 0.4, perPx: 1 / 14 }
const SPOT = { r: 8.4, rWidth: 1.5, width: 0.07, light: 0.42, turnS: 3 }
const MASK = TEX_N - 1

let tile: Float32Array | null = null

/* The streaks, baked at first use. */
export function gasTile(): Float32Array {
  if (tile !== null) {
    return tile
  }
  const out = new Float32Array(N_ANN * TEX_N)
  for (const l of LATTICES) {
    const w = l.turns
    const grid = Float32Array.from({ length: (l.rows + 2) * w }, (_, k) => hash32(l.seed + Math.floor(k / w) * 131, k % w) / 4294967296 - 0.5)
    for (let a = 0; a < N_ANN; a++) {
      const x = (a / N_ANN) * l.rows
      const i = Math.floor(x)
      const p = ease01(0, 1, x - i)
      for (let k = 0; k < TEX_N; k++) {
        const y = (k / TEX_N) * w
        const j = Math.floor(y)
        const q = ease01(0, 1, y - j)
        const n = (j + 1) % w
        const near = grid[i * w + j] * (1 - q) + grid[i * w + n] * q
        const far = grid[(i + 1) * w + j] * (1 - q) + grid[(i + 1) * w + n] * q
        out[a * TEX_N + k] += (near * (1 - p) + far * p) * l.share
      }
    }
  }
  tile = out
  return out
}

/* What every pixel of a disc reads for this frame: the angle each radius row has turned by, in both copies, their weights, what the row adds, and the hot spot. */
export interface GasFrame {
  turnA: Int32Array
  turnB: Int32Array
  weightA: number
  weightB: number
  add: Float32Array
  spotRow: Float32Array
  spotAngle: Float32Array
  spotAt: number
}

export function blankGas(): GasFrame {
  return { turnA: new Int32Array(N_ANN), turnB: new Int32Array(N_ANN), weightA: 1, weightB: 0, add: new Float32Array(N_ANN), spotRow: new Float32Array(N_ANN), spotAngle: SPOT_ANGLE, spotAt: 0 }
}

const RADII = Float32Array.from({ length: N_ANN }, (_, a) => annulusRadius(a))
const RATE = RADII.map((r) => TURNS_PER_S * Math.pow(r / R_ISCO, -1.5))
const LANE_LIGHT = RADII.map((r) => LANES.reduce((sum, l) => sum + l.depth * bell((r - l.r) / l.width), 0))
const SPOT_LIGHT = RADII.map((r) => SPOT.light * bell((r - SPOT.r) / SPOT.rWidth))
const SPOT_ANGLE = Float32Array.from({ length: TEX_N }, (_, k) => bell(Math.min(k, TEX_N - k) / TEX_N / SPOT.width))

/* The two copies of a cross-fade at `time`: how far each is through its cycle (0 to 1), which cycle it is, and their weights, which keep the contrast even. */
export function crossFade(time: number, out: { a: number; b: number; cycleA: number; cycleB: number; wa: number; wb: number }): void {
  const t = time / CALM_S
  out.a = wrap01(t)
  out.b = wrap01(t + 0.5)
  out.cycleA = Math.floor(t)
  out.cycleB = Math.floor(t + 0.5)
  const wa = 1 - Math.abs(2 * out.a - 1)
  const wb = 1 - wa
  const norm = 1 / Math.hypot(wa, wb)
  out.wa = wa * norm
  out.wb = wb * norm
}

const fade = { a: 0, b: 0, cycleA: 0, cycleB: 0, wa: 1, wb: 0 }

export function setGas(f: GasFrame, time: number, sense: number, shadowPx: number, tone: DiscTone): void {
  crossFade(time, fade)
  const grain = tone.grain * Math.min(1, GRAIN.base + shadowPx * GRAIN.perPx)
  f.weightA = fade.wa * grain
  f.weightB = fade.wb * grain
  const startA = hash32(fade.cycleA, 1) & MASK
  const startB = hash32(fade.cycleB, 2) & MASK
  const lanes = tone.feeding * Math.min(1, shadowPx / LANE_FULL_PX)
  for (let a = 0; a < N_ANN; a++) {
    const turns = RATE[a] * CALM_S * sense * TEX_N
    f.turnA[a] = (Math.round((fade.a - 0.5) * turns) + startA) & MASK
    f.turnB[a] = (Math.round((fade.b - 0.5) * turns) + startB) & MASK
    f.add[a] = tone.lift + LANE_LIGHT[a] * lanes
    f.spotRow[a] = SPOT_LIGHT[a] * tone.feeding
  }
  f.spotAt = Math.floor((time / SPOT.turnS) * sense * TEX_N) & MASK
}
