/* A crack of light: a break every so many cells, how many, and how far aside. */
export const ZIG = { step: 6, most: 26, wide: 9, share: 0.17, shakes: 0.7, arms: 4 } as const
export const SPARKS = { n: 3, beats: 13 } as const
/* The rod, from its butt to its tip, in cells: how long, where its coils are, half how wide they and its wood are, and its two prongs. */
export const SHAPE = { long: 24, coils: [11.5, 15, 18.5], coil: 1.05, coilWide: 1.45, wood: 0.62, rim: 0.6, prong: 1.6, prongs: 4, thin: 0.38 } as const
export const CLOUDS = { w: 256, h: 64, dims: 0.34, step: 4 } as const
