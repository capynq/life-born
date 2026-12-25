import type { RGB } from '../base/math'

/* How long one holds until she leaps, and how much longer with an empty tank; let go, the light runs out of her again so much faster. */
export const CHARGE = { holdS: 1.5, dryS: 1.6, sinks: 2.4 } as const

/* What a leap takes from the tank: something always, more for a far star. It never takes the last of it, for there must be a way home, and to the sun that fills it. */
export const FUEL = { least: 0.1, far: 0.14, units: 260, keeps: 0.2 } as const

/* The old clock while she looks at a star and while the years run: how wide its fan of light stands for so many years, and how many years one turn of the long hand is. */
export const CLOCK = { from: 12, more: 60, years: 20_000, turn: 1000, most: 8, calm: 0.25, eager: 6, slow: 0.5 } as const

/* The leap: how long it lasts, how much of it is over before she moves, how many cells go by, how near the view may come to the stars it passes, and where the years must be over. */
export const LEAP = { lastsS: 4.6, calmS: 1.2, starts: 0.16, ends: 0.92, cells: 1500, least: 8000, most: 15000, waits: 0.78, length: 22, before: 30, gas: 1.15, dark: 0.3 } as const

/* What happens in which part of the leap, from and to, in shares of it: she grows `quick` and `slows`; the hands of the clock turn; she `settles` in the middle; the view `closes` in and `opens` again; the picture is the leap's own while it `parts` and until it `rests`; the map's stars come up again; the light that `gathered` goes out. */
export const PARTS = { quick: [0.06, 0.4], slows: [0.68, 0.97], clock: [0.05, 0.95], settles: [0, 0.3], closes: [0, 0.34], opens: [0.66, 1], parts: [0.03, 0.3], rests: [0.8, 0.99], stars: [0.84, 1], gathered: [0, 0.22] } as const

/* What she runs toward turns blue, what she leaves turns red. */
export const AHEAD: RGB = [150, 192, 255]
export const BEHIND: RGB = [255, 74, 42]

/* The space between, as it goes by her. Both suns stand `edge` cells within the picture, `dash` over the dashboard. So much of the way is `seen` before her; the farther off a star, the slower it goes by. None comes closer than `gap` cells; one farther off than `wide` ways is left out. Toward both ends all closes in on the way, and past `ends` it is out of sight. */
export const PASSING = { edge: 62, dash: 88, near: 0.45, gap: 20, wide: 12, least: 900, rim: 1.05, slow: 1.5, seen: 0.3, closes: 0.5, ends: 2, shifts: 0.6 } as const

/* The faint ones each of the nearest stars stands for: of how many stars, how many each, how far off the way, in ways. */
export const FAINT = { of: 24, each: 12, off: 1.6, bright: 0.7 } as const

/* A star's light drawn long by her pace: so much of the way, at most so many cells; the tail of a real one is so many cells thick. */
export const TAIL = { way: 0.075, most: 120, thick: 3 } as const

/* Her own sun shrinks behind her, the new one grows out of a point before her: the size of a body in cells, and of its light. As she slows down, from `rests` on, it draws in again to what the sky shows of it. */
export const OLD_SUN = { from: 1.6, to: 0.9, light: 34, fades: 0.45 } as const
export const NEW_SUN = { from: 0.9, by: 2.6, light: 15, grows: 62, whitens: 0.55, rests: 0.82 } as const

/* How far the gas gives way on both sides of her, in cells. */
export const LANE = { from: 14, to: 92 } as const

/* The light that gathers in her while she charges. */
export const GATHER = { grains: 64, reach: 78, turns: 0.55, pace: 0.62, glow: 15 } as const
export const GATHER_INK: RGB = [176, 208, 255]

/* The fall into the new system, in seconds. Where no world is, she comes to rest so many of the sun's radii off, just out of its heat, and so far round from its side that the picture holds it. */
export const LAND = { lastsS: 5.5, bare: 2.85, round: 0.4 } as const
