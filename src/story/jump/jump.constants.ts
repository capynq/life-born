import type { RGB } from '../base/math'

/* How long one holds until she leaps, and how much longer with an empty tank; let go, the light runs out of her again so much faster. Space follows the light so eagerly, and let go it is a spring that tires, reckoned in steps no longer than `stepS`, until it moves less than `rest`. */
export const CHARGE = { holdS: 1.5, dryS: 1.6, sinks: 2.4, follows: 14, springs: 125, tires: 6.4, stepS: 1 / 120, rest: 0.008 } as const

/* Full, she holds her breath so many seconds, still on the map, and then nothing calls her back. */
export const BREATH_S = 0.6

/* While she fills the view comes to her: how eagerly, how much larger she stands then at the `most`, how far in from the edges, in shares of the picture, and how far the star she goes to keeps from the edge and the dashboard, in cells. Below `rest` the view is back; until then the star that was held stays the one pointed at, unless the pointer has gone farther than `lets` since the hold began. */
export const NEARER = { eager: 4, most: 2, third: 1 / 3, edge: 30, dash: 74, rest: 0.05, lets: 8 } as const

/* What a leap takes from the tank: something always, more for a far star. It never takes the last of it, for there must be a way home, and to the sun that fills it. */
export const FUEL = { least: 0.1, far: 0.14, units: 260, keeps: 0.2 } as const

/* The old clock while she looks at a star and while the years run: how wide its fan of light stands for so many years, and how many years one turn of the long hand is. */
export const CLOCK = { from: 12, more: 60, years: 20_000, turn: 1000, most: 8, calm: 0.25, eager: 6, slow: 0.5 } as const

/* The leap, in seconds: how long it lasts; for how long one sees what stayed behind at her star; when space opens at the other and she is out of it. The years must be over at `waits`, a share of it. Then how many cells go by, how near the view may come to the stars it passes, how long she is, and how far before her the new star stands at the end. */
export const LEAP = { lastsS: 4.3, calmS: 1.2, trailsS: 1.1, opensS: 2.7, outS: 3.35, waits: 0.62, cells: 1500, least: 8000, most: 15000, length: 22, before: 100, gas: 1.15, dark: 0.3 } as const

/* How her speed runs while she is under way, in shares of that time: `thrown` off, from the `first` speed it `climbs` to the most, and it `brakes`. */
export const TRACK = { thrown: 0.07, first: 0.24, climbs: 1.7, brakes: 0.86 } as const

/* What happens in which part of the leap, from and to, in seconds: the view leaves her old place and `settles` on the middle; it `closes` in and `opens` again; the picture is the leap's own while it `parts` and until it `rests`; the map's stars come up again; the hands of the clock turn. */
export const PARTS = { settles: [0, 0.6], grows: [0, 0.1], closes: [0, 1.2], opens: [2.5, 3.35], parts: [0, 0.55], rests: [2.65, 3.35], stars: [2.7, 3.4], clock: [0, 3.7], fires: [0.1, 0.5], cools: [2.7, 4] } as const

/* Where the view has her, in cells before its middle along her way: she is so far ahead when it comes after her, and it catches up so fast; the faster she goes, the more she runs ahead. She comes out a little `behind` the middle and glides on, slower and slower. */
export const LEAD = { first: 210, catches: 5.2, pace: 34, behind: 26, glides: 62, slows: 3.2 } as const

/* What she runs toward turns blue, what she leaves turns red. */
export const AHEAD: RGB = [150, 192, 255]
export const BEHIND: RGB = [255, 74, 42]

/* The space between, as it goes by her. Both suns stand `edge` cells within the picture, `dash` over the dashboard. So much of the way is `seen` before her; the farther off a star, the slower it goes by. None comes closer than `gap` cells; one farther off than `wide` ways is left out. Toward both ends all closes in on the way, and past `ends` it is out of sight. */
export const PASSING = { edge: 62, dash: 88, near: 0.45, gap: 20, wide: 12, least: 900, rim: 1.05, slow: 1.5, seen: 0.3, closes: 0.5, ends: 2, shifts: 0.6 } as const

/* The faint ones each of the nearest stars stands for: of how many stars, how many each, how far off the way, in ways. */
export const FAINT = { of: 24, each: 18, off: 2.4, bright: 0.85 } as const

/* A star's light drawn long by her pace: so much of the way, at most so many cells; the tail of a real one is so many cells thick. */
export const TAIL = { way: 0.17, most: 260, thick: 3 } as const

/* Her own sun shrinks behind her, the new one grows out of a point before her: the size of a body in cells, and of its light. As she slows down, from `rests` on, it draws in again to what the sky shows of it. */
export const OLD_SUN = { from: 1.6, to: 0.9, light: 34, fades: 0.45 } as const
export const NEW_SUN = { from: 0.9, by: 2.6, light: 15, grows: 62, whitens: 0.55, rests: 0.82 } as const

/* How far the gas gives way on both sides of her, in cells. */
export const LANE = { from: 14, to: 92 } as const

/* The fall into the new system, in seconds. Where no world is, she comes to rest so many of the sun's radii off, just out of its heat, and so far round from its side that the picture holds it. */
export const LAND = { lastsS: 5.5, bare: 2.85, round: 0.4 } as const
