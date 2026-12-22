import { C } from '../../src/render/palette'

/* The traced reference's own colours: a black body disc on a log scale and two thin beamed jets, kept apart from the game's painted look so that the reference stays a physical one to check the lens geometry against. */

export const HOT_RAMP = [C.maroon, C.rust, C.ember, C.peach, C.starYellow, C.starPale, C.white] as const
export const TONE = { span: 2, fade: 0.35, base: 1.74, slope: 0.35, thinFrom: 0.01, flowFrom: 1e-4, flowBase: 0.6, flowSlope: 0.25, flowCap: 2 }
export const JET = { z0: 3, zMax: 60, w0: 0.3, slope: 0.014, speed: 0.9, spectral: 0.6 }
export const JET_RAMP = [C.indigo, C.teal, C.cyan, C.ice] as const
export const JET_GAIN = 0.6
export const JET_COLOR_GAIN = 0.75
export const JET_PRESENCE = 3
const JET_FALL_M = 12

export interface RefTone {
  on: boolean
  shift: number
  cap: number
}

export function refTone(lambda: number): RefTone {
  const m = Math.abs(lambda)
  if (!(m >= TONE.flowFrom)) {
    return { on: false, shift: 0, cap: HOT_RAMP.length - 1 }
  }
  if (m < TONE.thinFrom) {
    return { on: true, shift: TONE.flowBase + TONE.flowSlope * Math.log10(m / TONE.thinFrom), cap: TONE.flowCap }
  }
  return { on: true, shift: TONE.base + TONE.slope * Math.log10(Math.min(m, 1)), cap: HOT_RAMP.length - 1 }
}

export function toneT(logI: number, tone: RefTone): number {
  return (logI + tone.shift) / TONE.span
}

export function jetEmissivity(z: number): number {
  return 1 / (1 + z / JET_FALL_M)
}

export function jetBeaming(inclination: number): { front: number; back: number } {
  const c = JET.speed * Math.cos(inclination)
  return { front: 1, back: Math.pow((1 - c) / (1 + c), 2 + JET.spectral) }
}
