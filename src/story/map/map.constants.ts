import type { RGB } from '../base/math'

/* How many years light needs for one of the universe's own units: from a star to its next neighbour it is some 1,600. */
export const YEARS_PER_UNIT = 36

/* A star so many units off is in reach, and however empty it is round her, the few nearest are. */
export const REACH = { units: 260, nearest: 3 } as const

/* The dotted ring that far about her: so many cells from dot to dot, each with a soft light about it; how clear where she can leap, where she cannot yet, and for so many seconds after one clicked a star out of reach. A thinner row (`spur`) goes on to an open star beyond it and ends `clear` of that. Beside her stands what bars the leap: so far off her, so far apart. */
export const BOUNDS = { gap: 7, spur: 0.7, clear: 9, least: 16, soft: 2, halo: 0.35, bright: 0.6, dull: 0.36, asked: 1, stays: 2.6, eager: 8, row: 0.8, off: 26, between: 5, arrow: 0.7, edge: 10, back: 6, shut: [196, 158, 150] as RGB } as const

/* About the place of the piece she lacks a mark for each find it takes: so far from its middle, and so far everything of it reaches. A find she made since she last looked lights its mark: the first after `waits` seconds, the next `next` later, each coming in `comes` and glowing for `lasts`. `act`: under this name it is kept how many she saw lit. */
export const FINDS = { r: 11, reach: 13, waits: 0.5, next: 0.4, comes: 0.25, lasts: 1.3, glow: 7, dull: 0.7, act: 'heart/mark' } as const

/* What a turn of the wheel does on the map, and a `key` that does the same, at `most` at once; and how the view follows. Up to `stars` the system closes to a point, from there on the universe draws in; below `home` she is there again. */
export const DRAW = { notch: 0.09, key: 2, most: 3, eager: 12.5, stars: 0.5, home: 0.006 } as const

/* The first view of the map: so many stars stand in it, clear of the edge and of the dashboard, in cells; drawing in from there one can set the nearest one so far `apart` from her. The box is never larger than `most`. */
export const FIRST = { stars: 11, edge: 36, dash: 84, apart: 44, most: 9000 } as const

/* The key of the star map, the one that leads back to her from everywhere, and the two that do what the wheel does. */
export const KEYS = { map: 'KeyM', home: 'Escape', out: 'Minus', near: 'Equal' } as const

/* How large the whole box is against the picture when one is farthest out. */
export const WHOLE = 1.04

/* Where she flies in a leap, down the picture; how long the ship is and how fast she turns. */
export const PLACE = { down: 0.47, length: 15, turns: 7, keys: 2.4 } as const

/* The ship lies beside her sun, so many cells off, on the freest of so many sides: `enough` cells clear is as good as any, and she stays where she is unless it is so much better elsewhere. The `middle` between them is hers as well. */
export const BERTH = { gap: 27, sides: 16, enough: 26, stays: 5, first: 2.75, eager: 2.5, middle: 0.6 } as const

/* From here on in the way out her star is one of the sky's, no longer the sun of a system. */
export const POINT_FROM = 0.86

/* On the way out her own time slows down until `slows`; from `known` on what the map knows of the stars comes up, and up to `sun` hers is still the sun of a system. */
export const OUT = { slows: 0.08, known: 0.55, sun: 0.8, berths: 0.1 } as const

/* In so many steps the sky behind goes over to the map's ground. */
export const SKY_STEPS = 100

/* What a mouse calls one line of its wheel, and one notch, in cells of the page. */
export const WHEEL = { line: 16, notch: 100 } as const

/* The stars on the picture and so many cells off its edge are sorted into squares so wide. */
export const SQUARES = { side: 32, edge: 20 } as const

/* The gas under the map: a faint ground for the stars. */
export const GROUND_GAS = 0.36

/* A star's body on the map, in cells, by its mass in suns; how white it is within; how much smaller and duller one out of reach stands; how wide the light of her own is, and how far that may spill against the way to the next star. */
export const SUN = { from: 0.95, by: 1.05, least: 1.4, most: 4.6, hole: 3, white: 0.85, vivid: 0.45, shut: 0.52, dim: 0.66, bare: 0.7, home: 34, spills: 1.6, far: 0.6 } as const

/* A star in reach breathes: once in so many seconds, its light between two strengths and so many cells wider. */
export const BREATH = { lastsS: 3.6, from: 0.34, to: 0.62, wide: 4, rays: 2.4 } as const

/* How small her system stands on the map. */
export const SMALL = 0.0008

/* A star answers a pointer this near, in cells; a nose turned by keys finds one within so many radians. */
export const POINTED = { cells: 13, cone: 0.32 } as const

/* The answer: a soft ring on the star itself. It comes in from `opens` cells farther out, grows brighter by `full` as one holds, and is gone below `least`. */
export const RING = { r: 13, wide: 3, eager: 12, bright: 0.62, full: 0.38, opens: 4, least: 0.02 } as const
export const RING_INK: RGB = [196, 222, 255]
export const READ_INK: RGB = [130, 232, 255]

/* Held on a star so long, her light has read it: how many worlds it has. It sees farther than she can jump. */
export const READING = { holdS: 0.8, far: 2.4 } as const

/* The worlds of a star she has read stand about it as grains on one faint round. Round and light draw in, down to `least`, so as to stay `clear` of the next star. */
export const GRAINS = { r: 11, least: 6, clear: 6, step: 0.62, bright: 0.95, round: 0.3 } as const

/* What she knows of a star pales with the years since she was there, down to `least`. */
export const PALE = { years: 3e9, least: 0.5 } as const

/* The ground one stands on, drawn together to a point: gone at this share of the way out. */
export const GROUND = { gone: 0.92, edge: 0.94, round: 0.2 } as const

/* The signs stand beside their star, in cells: their size, how far apart, how far from the star, and how clear of any other. */
/* A word on the map: how long it stays after a click, how fast it comes, how far over its place and from the picture's edge; how bright the ring about its star is; how much of the picture's height the broken glass takes; and what the signs and stars are called. */
export const TOLD = { stays: 1.8, eager: 12, over: 22, edge: 12, ring: 0.45, crack: 0.16, ink: [232, 238, 255] as RGB } as const
export const WORDS = { home: 'home', far: 'too far', bare: 'no worlds', ship: 'ship first', water: 'water', leaf: 'life', wreck: 'wreck', people: 'people', dead: 'dead star' } as const

export const SIGNS = { size: 13, apart: 16, gap: 13, clear: 5 } as const

/* A chart found on a dark station: how old it is, in shares of all the years so far; how many stars it has, out of so many that are looked at; and how often a star has lost a world since. */
export const OLD = { least: 0.08, most: 0.2, stars: 14, among: 40, lost: 0.3 } as const
