/* The fold: the first heart's way to jump. All lengths are in lengths of her, all times in seconds, unless they are said to be in cells. */

/* How space gathers about her while she fills with light: how far the bend reaches, empty and full; how wide the ring stands about her, and in the held breath; how much nearer the stars come and how far they wind round her; how much of the light about her is drawn away, and how much more in the breath. */
export const BEND = { least: 4, reach: 9, ring: 1.05, breath: 1.55, draws: 1.9, turns: 0.6, dims: 0.62, darker: 0.2 } as const

/* The last seconds before she goes: space comes to stand still for a breath, then her bow is drawn out into a line and the rest of her follows. First she draws back a little. The line is so thick at its `root`, in cells, `thins` as she goes, and shoots away at the last moment. */
export const PULL = { breathS: 0.6, stillS: 0.3, lastsS: 0.24, back: 0.3, ahead: 1.3, runs: 3, line: 2.2, root: 2, thins: 0.4, shoots: 4, bright: 1.6 } as const

/* Let go, space swings about its rest, and it grows light again so much sooner; a ripple begins so far `from` her, runs out so many lengths a second, so many cells `high`, and dies; space bends `past` it. */
export const SWING = { dies: 3.4, clears: 1.6, beats: 11, restS: 1, ring: 2.6, draws: 1.6, from: 1.5, ripple: 34, past: 2, high: 9, rippleS: 0.62 } as const

/* Light that comes in to her on a bent way: how many streaks, how many times each comes, from how far, the nearest from so much of that; how far round, `falls` faster and faster, and gone so near her. How long they are, how bright, a little brighter near her, and in what share of the way they come up. The latest begin at `late` of the charge. */
export const INFLOW = { many: 46, rounds: 2.3, reach: 9.5, near: 0.55, winds: 1.87, falls: 1.45, ends: 0.3, long: 0.16, bright: 1.1, far: 0.45, nears: 0.75, comes: 0.25, late: 0.245, dots: 1.6 } as const

/* A streak has the colour of the picture where it begins, made as bright as light is, and so much of the star's; what is darker than `least`, of 255, stays dim. */
export const TINT = { star: 0.45, least: 40 } as const

/* The ring in which the stars behind her stand: how wide, and how it grows with the light and in the breath, in which it also burns brighter. Bows of light lie on it: before her bow, behind her, and knots that creep round it. */
export const RIM = {
  r: 1.15, grows: 0.35, breath: 0.95,
  comes: 1.6, lit: 0.62, brighter: 0.6,
  bow: { open: 0.75, opens: 0.55, thick: 0.17, bright: 1.25 },
  stern: { r: 0.86, open: 0.5, opens: 0.7, bright: 0.7 },
  knots: { many: 3, apart: 2.1, creeps: 0.5, faster: 0.3, open: 0.2, bright: 0.8 },
} as const

/* The light in her as she fills. */
export const HEART = { wide: 0.7, grows: 1.5, bright: 0.65, shades: 6 } as const

/* The flash, and what stays behind when she is gone. */
export const FLASH = { lastsS: 0.42, size: 3.1, thread: 30, threadS: 1 } as const

/* A shell of light runs out behind her: two bows, the second `inner` of the first. */
export const SHELL = {
  lastsS: 0.7, from: 1.6, r: 7,
  outer: { leans: 0.1, open: 1.25, closes: 0.4, thick: 4, bright: 1.1 },
  inner: { r: 0.76, leans: -0.25, open: 0.8, bright: 0.7 },
  fades: 1.4,
} as const

/* Between the stars: she comes together out of a line of light, and wears a small fold of her own. */
export const WORN = { fromS: 0.1, wholeS: 0.55, line: 11, root: 2, bright: 1.5, reach: 4.6, ring: 1.05, dims: 0.35, lit: 0.18 } as const

/* Light stands before her bow in two bows, the outer one trembling. */
export const STANDS = {
  inner: { r: 0.92, open: 0.95, thick: 2.4, bright: 1.15 },
  outer: { r: 1.2, open: 0.6, sways: 0.08, beats: 9, bright: 0.6 },
} as const

/* And it slips off behind her in grains: how many, how far off her way and how far they part, from where and how far back, and how long they are, in cells. */
export const STRANDS = { many: 9, wide: 0.42, parts: 0.3, from: 0.3, trail: 6, least: 2, long: 9, often: 0.9, oftener: 0.8 } as const

/* She comes out: a point that was not there, space opening round it, then she, white from the way. */
export const OUT = { opensS: 0.65, goesS: 0.3, cutS: 0.4, ring: 1.9, swing: 2.1, reach: 6.3, coolS: 1.7, thread: 18 } as const

/* The point: the light about it and its four arms, how large at first and how much they grow, and how it trembles. */
export const POINT = { wide: 0.4, grows: 1.3, glow: 0.8, shades: 6, arm: 0.3, arms: 0.9, bright: 1.4, trembles: 0.15, beats: 21 } as const

/* The last of the point is drawn out into a line as she comes. */
export const COMES = { long: 0.5, grows: 7, root: 2, bright: 1.5 } as const

/* The bows about the point draw in on it as space opens. */
export const OPENS = {
  from: 2.6, closes: 1.3,
  bow: { open: 0.9, opens: 0.4, thick: 2 },
  stern: { r: 0.9, open: 0.8, sways: 0.3, beats: 5, bright: 0.7 },
} as const

/* Her light runs on before her in two bows, and a short one goes back. */
export const RUNS = {
  lastsS: 0.8, r: 15,
  outer: { leans: 0.08, open: 0.62, closes: 0.22, thick: 6, bright: 1.3, fades: 1.3 },
  inner: { r: 0.8, leans: -0.12, open: 0.36, bright: 0.7, fades: 1.3 },
  stern: { from: 1.2, r: 4, open: 1.1, thick: 2, bright: 0.8, fades: 1.5 },
} as const

/* The rest of it runs off her hull from bow to stern in strands: for how long in all, each for so much of that; so far back, close to her sides at first and then apart; so long, in cells, and longer by a share of her. */
export const SHEDS = { strands: 26, lastsS: 2.1, each: 0.38, back: 3.4, near: 0.1, sides: 0.32, parts: 0.5, long: 3, longer: 0.3, bright: 1.3 } as const
