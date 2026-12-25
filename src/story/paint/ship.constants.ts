import { hex, ramp, type RGB } from '../base/math'

/* Her inks, from the dark side to the lit one. */
export const SHELL = ramp('#2a3050', '#566088', '#97a3c0', '#d3dae6', '#fdfcf4')
export const POD = ramp('#1c2038', '#3a4266', '#66719a', '#9aa7c4', '#dfe6f0')
export const RUST = ramp('#4a1f24', '#8a3a30', '#c8603a', '#ee9a52', '#ffd08a')
export const GLASS = ramp('#123a4a', '#1f6a7c', '#3fa8b4', '#8fe4e0', '#f4fff6')
export const DARK = ramp('#0e1020', '#1c2036', '#2c3350', '#444d6e', '#6a7598')
export const SMOKE = hex('#3a1c28')
export const EDGE = hex('#070913')

/* What her hurts look like: a plate that is gone, one put on later, breath and cracks on the glass, soot. */
export const HOLE = ramp('#0b0a12', '#161320', '#2a2230', '#453640', '#5f4a4c')
export const PATCH = ramp('#3a2a30', '#6e4a42', '#a3705a', '#cc9c78', '#f0cfa4')
export const FOG = ramp('#56636f', '#7e8c97', '#a3b0b8', '#c6d0d4', '#e6ecec')
export const CRACK = ramp('#081a22', '#0c2630', '#12323c', '#e8fbff', '#ffffff')
export const SOOT = ramp('#07070c', '#12101a', '#1e1a24', '#302830', '#483a3c')

/* Where her nozzles are, in her own measure: the good one, the great one and the mended one, which is the weak one. */
export const NOZZLES = [
  { u: -0.78, v: -0.62, k: 0.75, weak: false },
  { u: -0.86, v: 0, k: 1.15, weak: false },
  { u: -0.74, v: 0.62, k: 0.55, weak: true },
] as const

/* Her eye: its brass ring, its glass and the light in it. */
export const EYE = { ring: [214, 158, 84], glass: [44, 120, 158], light: [150, 244, 236], at: 0.82 } as const satisfies { ring: RGB; glass: RGB; light: RGB; at: number }
