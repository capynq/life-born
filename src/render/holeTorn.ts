import { B_CRIT, INCLINATION, R_DISC_OUT } from './closeHoleOrbit'
import { N_ANN, TEX_N, annulusRadius } from './closeHoleTable'
import type { Framebuffer } from './framebuffer'
import { CALM_S, TORN_GAS } from './remnant.constants'
import { band, litAt, sinTurn, TAU, thr, wrap01 } from './remnantPaint'

/* A star torn apart: its gas winds into the disc as one blue-white arm round a young ember ring, and outside the disc it is a tail falling in and a fan thrown out. Both lie in the disc's own plane. */

const COS_I = Math.cos(INCLINATION)
const RING_TO = 12.5
const RING_AT = 8.6
const ARM_WIND = 2.6
const ARM_HALF = 0.5
const ARM_LAG = 1.6
const TAIL_STEP_PX = 0.8
const TAIL_FLOW = 4
const TAILS = [
  { from: 14, to: 80, angle: (q: number): number => 2.75 + 0.75 * q, half: (q: number): number => (0.7 + 5.5 * q) * 0.55, light: 0.62, flow: -1 },
  { from: 25.5, to: 75.5, angle: (q: number): number => -1.05 * Math.pow(q, 0.7), half: (q: number): number => (1.6 + 4 * q) * 0.62, light: 1, flow: 1 },
] as const
/* The two poses the arm and its tails read best in, half a turn apart, and how far the star's own direction turns them. */
const POSE = { angle: 0.6, lean: 0.12 }

export interface TornFrame {
  /* Per radius row: the arm's middle in 256ths of a turn, one over its half width there, its clump, the lane's start and the ring's light (below -1 for none). */
  middle: Float32Array
  inverse: Float32Array
  clump: Float32Array
  lane: Float32Array
  ring: Float32Array
  ringAt: number
}

export function blankTorn(): TornFrame {
  return { middle: new Float32Array(N_ANN), inverse: new Float32Array(N_ANN), clump: new Float32Array(N_ANN), lane: new Float32Array(N_ANN), ring: new Float32Array(N_ANN), ringAt: 0 }
}

/* Where in the disc's plane the arm starts, for a star that came in from a direction on the screen: the pose whose thrown-out tail points to that side. */
export function planeAngle(screenAngle: number, turn: number): number {
  const a = screenAngle - turn
  return POSE.angle + POSE.lean * Math.sin(a) + (Math.cos(a) < 0 ? Math.PI : 0)
}

export function setTorn(f: TornFrame, angle: number, time: number): void {
  const t = time / CALM_S
  for (let a = 0; a < N_ANN; a++) {
    const r = annulusRadius(a)
    const wind = Math.log(R_DISC_OUT / r)
    const half = ARM_HALF * Math.pow(R_DISC_OUT / r, 0.35)
    f.middle[a] = ((angle + wind * ARM_WIND) / TAU) * TEX_N
    f.inverse[a] = TAU / TEX_N / half
    f.clump[a] = 0.16 * sinTurn(wrap01(wind * 2.2 + t * 4) * TEX_N)
    f.lane[a] = ((r * 0.5) / TAU) * TEX_N
    f.ring[a] = r < RING_TO ? 0.46 - Math.abs(r - RING_AT) * 0.09 : -9
  }
  f.ringAt = (angle / TAU + t * 2 - 0.25) * TEX_N
}

/* The ramp share of torn gas at a disc cell, `z` its angle in 256ths with the disc's own sense, below 0 for nothing; `armLit` says whether it was the arm. */
export const torn = { armLit: false }

export function tornLight(f: TornFrame, a: number, z: number): number {
  let d = z - f.middle[a]
  d -= TEX_N * Math.round(d / TEX_N)
  const u = d * f.inverse[a]
  const arm = u < 0 ? 1 + u : 1 - u / ARM_LAG
  const armLight = arm > 0 ? 0.3 + 0.42 * arm + f.clump[a] + 0.12 * sinTurn(((u * 5) / TAU) * TEX_N + f.lane[a]) : -1
  const ringLight = f.ring[a] < -1 ? -1 : f.ring[a] - 0.14 * sinTurn(z - f.ringAt)
  torn.armLit = armLight > ringLight
  return torn.armLit ? armLight : ringLight
}

export interface TailFrame {
  cx: number
  cy: number
  shadowPx: number
  cos: number
  sin: number
  sense: number
  angle: number
  time: number
  strength: number
}

export function drawTails(fb: Framebuffer, f: TailFrame): void {
  const s = f.shadowPx / B_CRIT
  const at = (r: number, a: number): [number, number] => {
    const x = r * Math.cos(a) * s
    const y = -r * Math.sin(a) * f.sense * COS_I * s
    return [f.cx + x * f.cos - y * f.sin, f.cy + x * f.sin + y * f.cos]
  }
  for (const tail of TAILS) {
    const steps = Math.max(2, Math.ceil(((tail.to - tail.from) * s) / TAIL_STEP_PX))
    let [px, py] = at(tail.from, f.angle + tail.angle(0))
    for (let i = 1; i <= steps; i++) {
      const q = i / steps
      const [x, y] = at(tail.from + (tail.to - tail.from) * q, f.angle + tail.angle(q))
      const length = Math.hypot(x - px, y - py) || 1
      const nx = -(y - py) / length
      const ny = (x - px) / length
      px = x
      py = y
      const half = tail.half(q) * s
      if (x < -half || y < -half || x > fb.width + half || y > fb.height + half) {
        continue
      }
      const flow = 0.62 + 0.22 * sinTurn(wrap01(tail.flow * q * 3 + (f.time / CALM_S) * TAIL_FLOW) * TEX_N)
      const light = flow * (1 - 0.75 * q) * tail.light
      for (let k = -half; k <= half; k += 0.7) {
        const ix = Math.floor(x + nx * k)
        const iy = Math.floor(y + ny * k)
        if (ix < 0 || iy < 0 || ix >= fb.width || iy >= fb.height) {
          continue
        }
        const edge = 1 - Math.abs(k) / (half + 0.4)
        if (edge * 1.5 * (1 - 0.6 * q) * f.strength <= thr(ix, iy)) {
          continue
        }
        const v = light * (0.35 + 0.65 * edge)
        litAt(fb, iy * fb.width + ix, band(TORN_GAS, v, ix, iy), v * 0.2)
      }
    }
  }
}
