import { BRIGHT_LIFT, DEPTHS, isSwollen, LIMB_LEAST, MARK_BRIGHT, MARK_INKS, PATTERN, PULSE, PULSE_AMP, STAR_KINDS, SURFACE_GLOW, TONE_UNITS, type StarKind, type StarKindLook } from './closeStar.constants'
import { PALETTE_RGB } from './palette'
import { detailOf } from './starEdge'

/* A star's brightness as tables, so a pixel of its face only adds: by the depth of the place (dark toward the edge), by the mark a spot left there, and by where its cell is in its pulse. */

const TAU = 2 * Math.PI
const PULSES = 256

export class StarTones {
  /* Along the ramp, half a dither step up, at each depth; and the strength of the pattern there, per unit of the map. */
  readonly base = new Float32Array(DEPTHS)
  readonly gain = new Float32Array(DEPTHS)
  readonly glow = new Float32Array(DEPTHS)
  readonly pulse = new Float32Array(PULSES)
  readonly lift = new Float32Array(MARK_INKS + MARK_BRIGHT + 1)
  readonly emit: Float32Array
  private readonly look: StarKindLook
  private readonly period: number
  private detail = -1

  constructor(kind: StarKind) {
    const look = STAR_KINDS[kind]
    this.look = look
    this.period = isSwollen(kind) ? PULSE.giant : PULSE.period
    this.emit = Float32Array.from({ length: look.ramp.length * 3 }, (_, k) => PALETTE_RGB[look.ramp[Math.floor(k / 3)] * 3 + (k % 3)] / 255)
    for (let m = MARK_INKS + 1; m < this.lift.length; m++) {
      this.lift[m] = ((m - MARK_INKS) / MARK_BRIGHT) * BRIGHT_LIFT * TONE_UNITS
    }
    for (let d = 0; d < DEPTHS; d++) {
      const limb = Math.pow(Math.max(LIMB_LEAST, (d + 0.5) / DEPTHS), look.limb)
      this.base[d] = look.low + (look.high - look.low) * limb
      this.glow[d] = SURFACE_GLOW * limb * look.light
    }
  }

  prepare(r: number, time: number): void {
    const detail = this.look.bold === true ? 1 : detailOf(r)
    if (detail !== this.detail) {
      this.detail = detail
      for (let d = 0; d < DEPTHS; d++) {
        this.gain[d] = (this.look.amp * (PATTERN.edge + PATTERN.middle * ((d + 0.5) / DEPTHS)) * (PATTERN.plain + PATTERN.detail * detail)) / TONE_UNITS
      }
    }
    const share = PULSE.share * Math.min(1, PULSE_AMP / this.look.amp)
    for (let p = 0; p < PULSES; p++) {
      this.pulse[p] = share * TONE_UNITS * Math.sin(TAU * (time / this.period + p / PULSES))
    }
  }
}

const tones = new Map<StarKind, StarTones>()

/* The one set of tables of a kind; the last radius and time it was prepared for hold. */
export function tonesOf(kind: StarKind): StarTones {
  let kept = tones.get(kind)
  if (kept === undefined) {
    kept = new StarTones(kind)
    tones.set(kind, kept)
  }
  return kept
}
