import type { Surface } from '../../surface/types'
import { DRIFT_HANDOVER, DRIFT_LEAST_STEPS, DRIFT_MAX_STEP_S, DRIFT_MIDDLE, DRIFT_REACH, DRIFT_ROWS, DRIFT_RUN_S, DRIFT_SMOOTH_RAD, DRIFT_STILL_TO, LAYOUT, OVAL_REACH } from './deck.constants'
import { beltAt, deckPlanOf } from './deckPlan'
import { ramp01, TAU } from './groundGrid'

/* The winds of a deck (LB-134): pale lanes drift one way and dark ones the other, and the latitudes of the storms stand still, so a storm is never torn. The drift is bounded: the deck is shown carried from half a reach behind to half a reach ahead of where it was made, and just before the end of that run a second picture, half a run behind, takes over texel by texel. */

const winds = new WeakMap<Surface, Float32Array>()

/* How fast each latitude drifts, north to south, as a share of the fastest lane's. */
export function driftOf(surface: Surface): Float32Array {
  let out = winds.get(surface)
  if (out !== undefined) {
    return out
  }
  out = new Float32Array(DRIFT_ROWS)
  const { kind, belts, ovals } = deckPlanOf(surface)
  const { drift } = LAYOUT[kind]
  for (let r = 0; r < DRIFT_ROWS; r++) {
    const lat = Math.PI / 2 - ((r + 0.5) / DRIFT_ROWS) * Math.PI
    let v = 0
    if (kind === 'smother') {
      v = Math.cos(lat)
    } else {
      for (let k = -2; k <= 2; k++) {
        v += (beltAt(belts, lat + (k * DRIFT_SMOOTH_RAD) / 2) - DRIFT_MIDDLE) / 2.5
      }
    }
    v *= drift * ramp01(1.35, 1.05, Math.abs(lat))
    for (const o of ovals) {
      const away = Math.abs(lat - o.lat) / o.r
      v *= ramp01(OVAL_REACH * 0.9, OVAL_REACH * 0.9 + DRIFT_STILL_TO, away)
    }
    out[r] = Math.min(1, Math.max(-1, v))
  }
  winds.set(surface, out)
  return out
}

/* Where the drift stands for a picture of radius R: its step, and how far each of the two pictures is carried and how much of the globe shows the first. */
export interface DriftNow {
  step: number
  a: number
  b: number
  shareA: number
}

export function driftSteps(R: number): number {
  return Math.max(DRIFT_LEAST_STEPS, Math.ceil(DRIFT_REACH * TAU * R))
}

/* `phase` counts runs of the drift; the picture changes only at whole steps, so a still globe is not drawn again between them. */
export function driftAt(out: DriftNow, phase: number, R: number): DriftNow {
  const steps = driftSteps(R)
  out.step = Math.floor((phase - Math.floor(phase)) * steps)
  const p = out.step / steps
  const q = p < 0.5 ? p + 0.5 : p - 0.5
  out.a = (p - 0.5) * DRIFT_REACH
  out.b = (q - 0.5) * DRIFT_REACH
  /* The first picture leads while it is nearest the middle of its run. */
  out.shareA = Math.min(1, Math.max(0, 0.5 + (0.25 - Math.abs(p - 0.5)) / DRIFT_HANDOVER))
  return out
}

/* A clock of the winds: it runs by the wall, so a fast clock never hurries it, and only while the world's own time moves, so a pause holds it, as reduced motion does. */
export class DriftClock {
  phase = 0
  private lastAt = Number.NaN
  private lastTime = Number.NaN

  step(time: number, atS: number, still: boolean): void {
    const dt = Number.isNaN(this.lastAt) ? 0 : Math.min(DRIFT_MAX_STEP_S, Math.max(0, atS - this.lastAt))
    const moves = time !== this.lastTime
    this.lastAt = atS
    this.lastTime = time
    if (moves && !still) {
      this.phase = (this.phase + dt / DRIFT_RUN_S) % 1
    }
  }
}

/* The one every globe of the scene blows by; the close scenes step it. */
export const driftClock = new DriftClock()
