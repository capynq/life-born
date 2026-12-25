import { ramp } from '../../base/math'

/* The clouds the universe gathers into, seen softly: how many nodes a side of the box, how often they are smoothed, how much wider the thin gas about them lies and how much of all it is, how softly a picture follows the last one, and what counts. */
export const HAZE = { nodes: 64, smooths: 3, wider: 14, about: 0.62, eager: 1.6, dust: 1, dark: 0.35, star: 2.4, halo: 3 } as const
/* A picture of them serves until the view has moved so many cells, and at most so many seconds: they change slowly. */
export const SERVES = { moved: 1, forS: 0.07 } as const
/* So much more than the even spread shows, so much of it is half the light, and more light than this there is not. */
export const THICK = { from: 0.8, half: 3, most: 0.94, tones: 18 } as const
export const CLOUDS = ramp('#04050c', '#0a0a1c', '#130f2c', '#1f153f', '#301d52', '#472862', '#663868', '#8a4d68', '#ae6c6c')

/* The smoke that tears them: its side in points, two to the power `bits`, and how many of them lie across the box; its coarsest grains, how far it is bent and bends a cloud (in nodes), and how many rows are made a frame. A cloud keeps `thin` of itself where the smoke is thinnest and `much` more where it is thickest, and loses `eats` there. */
export const TORN = { side: 256, bits: 8, across: 512, coarse: 6, bends: 0.16, rows: 4, bent: 3.4, thin: 0.35, much: 1.1, eats: 0.07 } as const
