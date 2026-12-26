import type { RGB } from '../../../base/math'

/* Her body as a table seen from above: so many places of it, over so many half lengths of her. */
export const TABLE = { u: 160, v: 120, along: 1.12, across: 0.84 } as const

/* How high each part of her stands, in the measure of her thickness. */
export const RISE = { glass: 1.35, pod: 0.72, wing: 0.2, strut: 0.16, lean: 0.12, back: 0.1 } as const
export const THICK = 0.36
export const HIGHEST = 1.36
export const BELLY = 0.55

/* Where her legs stand, by her own measure, and the one that gives way under a hard landing. */
export const FEET = [[0.42, 0.34], [0.42, -0.34], [-0.5, 0.52], [-0.5, -0.52]] as const
export const SPREAD = { u: 1.28, v: 1.34 } as const
export const BENT = 3

/* The lines between her plates: so many plates along her and across, and how wide and how dark a line is. */
export const SEAM = { along: 6, across: 7, wide: 0.009, dark: 0.2 } as const

export const SCORCH: RGB = [200, 112, 72]
export const LAMP: RGB = [255, 200, 120]
/* Her window with a light in it, from low to full. */
export const HOME_INKS: readonly RGB[] = [[96, 62, 58], [170, 104, 62], [230, 156, 76], [255, 206, 118], [255, 244, 200]]
export const PANE: RGB = [130, 230, 225]
export const BEACON: RGB = [255, 110, 80]
export const GLOW_IN: RGB = [255, 140, 60]
export const SPARK: RGB = [255, 176, 96]
export const FIRE: RGB = [255, 170, 80]
export const MIST: RGB = [190, 220, 255]
export const SHADE: RGB = [26, 20, 36]

/* Moss on her, dark to light, and how it creeps: in blotches so wide, the low parts first, and never over all of her. */
export const MOSS_INKS: readonly RGB[] = [[30, 48, 34], [44, 74, 44], [64, 104, 54], [92, 138, 66], [132, 174, 86]]
export const MOSSY = { u: 3.1, v: 3.1, blotch: 1, grain: 0.22, low: 0.34, most: 0.78 } as const
