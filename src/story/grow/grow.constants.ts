import type { RGB } from '../base/math'
import type { Model } from '../scan/holo/models'

/* A part she can grow: the piece that is missing and has to be welded on, how much has to be found out first, where on her it goes (along her, across her in half lengths, and how high in cells), and how the scanner draws and names it. `old`: the piece lies by the old ship. */
interface Growth {
  piece: string
  finds: number
  at: readonly [number, number, number]
  model: Model
  word: string
  old: boolean
}

export const GROWTHS = {
  eye: { piece: 'lens', finds: 6, at: [0.8, 0, 7], model: 'eye', word: 'eye', old: true },
  jump: { piece: 'gleam', finds: 11, at: [-0.34, 0, 9], model: 'heart', word: 'leap', old: false },
} as const satisfies Record<string, Growth>

/* The number of the old ship's lens among the things on its ground. */
export const LENS_ID = 900

export const GOLD: RGB = [255, 222, 140]
export const EMPTY: RGB = [120, 112, 116]
export const BACK: RGB = [12, 12, 24]

/* The sockets on a bow about the piece: how wide the bow is, how near they may stand, in cells. */
export const BOW = { wide: 2.3, least: 8 } as const

/* A spark's way to her takes so long, the next follows so much later, and the sockets it came to are seen for so long and fade. */
export const SPARK = { lasts: 1.1, next: 0.35, shows: 2.6, fades: 0.5, rises: 34 } as const
export const TAIL: number = 9

/* Over the place they belong to, how wide in cells, how far aside a hint stands, and how clear while he bears the piece, and how near its middle may come to the sides, the top and the foot of the picture; and about the drawing of the part itself. */
export const OVER = { up: 32, r: 17, aside: 42, borne: 0.8, side: 28, top: 20, foot: 34 } as const
/* The dots under a thing that was read: seconds they are seen, come and go, and the new one glows; how far from its rim and at the least and most from its middle. */
export const SEAT = { shows: 3, fades: 0.3, hot: 0.9, off: 8, least: 17, most: 40 } as const
export const ROUND_HOLO = { r: 30, piece: 40 } as const

/* Land that lies this near a mark is it, in cells of the map. Marks of a kind stand so far apart, between these shares of the way from pole to pole; so many places are tried. `beds`: the places the old ship may lie in. */
export const PLACE = { near: 5, apart: 14, from: 0.16, to: 0.84, tries: 160, water: 5, beds: 20 } as const
/* So many places of iron for each lump that lies on an ordinary ground there, and so many more. */
export const VEINS = { each: 2, more: 2 } as const

/* How many more lumps lie where a mark says so. */
export const RICH = 3

/* Marks are seen from this radius of the disc on, what the cleft holds from `gleam` on: its moon is small. So near the rim, so strong, and they come in so many seconds. */
export const DISC = { least: 26, gleam: 13, rim: 0.92, a: 0.9, comes: 1.4 } as const
/* On a disc this large each stands on a round plate; what the cleft holds always does, on a smaller one. */
export const DISH = { from: 110, r: 7, small: 5, a: 0.62 } as const

/* Where the cleft lies on the disc of its world as that hangs when she comes to her star, in radii. */
export const FACE = [0.28, -0.3] as const

export const MARKS = {
  water: { rows: ['..#..', '..#..', '.###.', '#####', '#####', '.###.'], c: [130, 212, 255] },
  iron: { rows: ['..####.', '.######', '#######', '######.', '.####..'], c: [255, 178, 112] },
  gleam: { rows: ['..#..', '..#..', '##.##', '..#..', '..#..'], c: [238, 214, 255] },
  hoops: { rows: ['.##.##.', '#..#..#', '#..#..#', '.##.##.'], c: [150, 226, 232] },
} as const satisfies Record<string, { rows: readonly string[]; c: RGB }>
