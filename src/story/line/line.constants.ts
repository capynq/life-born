import type { RGB } from '../base/math'

/* Its row in the table of pieces, and the place it goes to. */
export const LINE = 'line'
export const LINE_PLACE = 'belt2'

/* The hook: how fast it flies out and comes home, in cells a second, and for how long it bites before the rope takes hold. */
export const SHOT = { pace: 760, home: 620, biteS: 0.06 } as const

/* The reel winds itself full again in so many seconds: soon after it held something, later after a miss. A press before that only clicks, for so long. */
export const WINDS = { hit: 0.85, miss: 1.5, click: 0.22 } as const

/* The rope between two bodies. `turns`: up to this share of its speed what runs outward is only the circle it is on, and is kept; more than that is a slack rope that snaps tight, and is lost. `stall`: harder than this the reel cannot draw, in cells a second each second, and `tires`: how fast their round tires where it stalls. `slack`: so much of a cell is no strain. */
export const ROPE = { turns: 0.3, stall: 900, tires: 1.1, slack: 0.05, gives: 0.5 } as const

/* The rope as it is seen: so many points, how much of their way they keep, how often they are drawn together, how it whips when it is shot, and how fast it comes to lie straight once it is tight. */
export const SEEN = { points: 18, keeps: 0.97, passes: 7, whip: 9, draws: 26 } as const

/* It lies round a corner: so far off the corner, no farther than `wide`, so many of them at most and so many in one step. With hull across it for `slipsS` the hook comes off. */
export const WRAP = { off: 1.2, wide: 12, most: 28, turns: 4, halves: 7, slipsS: 0.2 } as const

export const INK = {
  rope: [214, 196, 150],
  shade: [118, 98, 74],
  taut: [255, 240, 204],
  hook: [206, 214, 232],
  dark: [44, 40, 58],
  /* The colour of all that is the line's: the ring, the lamp on the reel, the share of it that is wound. */
  own: [255, 206, 112],
  spark: [255, 236, 190],
} as const satisfies Record<string, RGB>
