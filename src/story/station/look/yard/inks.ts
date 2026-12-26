import { ramp, type RGB } from '../../../base/math'

/* What lies in the shade behind the slip, the new plates of a ship, and of a house that is looked after. */
export const DARKS = ramp('#1a1d2b', '#2a2e40', '#3a4058')
export const WHITE = ramp('#8f97ac', '#b3bacb', '#d4d9e2', '#eceff4')
export const NEW = ramp('#76809c', '#97a1b8', '#b4bccd', '#cdd3df')
export const PIPE = ramp('#4e5470', '#6a7190')
export const GLASS: RGB = [14, 26, 30]
export const HATCH: RGB = [10, 14, 28]

/* A people's colour on what they make, from its shade to its light. */
export interface Dyes { deep: RGB; mid: RGB; fill: RGB; pale: RGB }

const toward = (c: RGB, to: RGB, a: number): RGB => [c[0] + (to[0] - c[0]) * a, c[1] + (to[1] - c[1]) * a, c[2] + (to[2] - c[2]) * a]

export const dyesOf = (dye: RGB): Dyes => ({
  deep: toward(dye, [14, 18, 34], 0.6), mid: toward(dye, [26, 30, 50], 0.25), fill: dye, pale: toward(dye, [250, 252, 255], 0.5),
})
