import { hex, type RGB } from '../../../base/math'
import { HOOP } from '../../../leap/leap.constants'
import { INKS } from '../../pilot/pilot.constants'
import { stuffOf } from './stuff'

/* How far a step toward the viewer lowers a place in the picture. */
export const SLANT = 0.24

/* From how much light the ink steps up, and how far the dither reaches. */
export const TONE = { k: 2.9, from: 1.35, dither: 0.8 } as const

/* A part this many cells before another darkens its rim to `keeps` of 256; the lines are so many cells wide. */
export const CREASE = { deep: 0.8, wide: 0.2, keeps: 176, edge: 0.34 } as const

/* The figure takes over from the small drawing between these. */
export const TAKES = { from: 2.05, to: 2.8 } as const

/* The sheet: so many cells to each side of him, over his soles and under them; `over`: with the cloak spread over him. */
export const ROOM = { wide: 15, high: 29, over: 36, low: 5 } as const

const { w, s, g, G, l, r, y, p, P, b } = INKS
const DEEP: RGB = hex('#6a6f95')

export const STUFF = {
  suit: stuffOf([DEEP, hex('#8d94b8'), s, hex('#dcdfe9'), w]),
  joint: stuffOf([hex('#4e5478'), P, p, s, hex('#dcdfe9')]),
  pack: stuffOf([hex('#3a4060'), P, hex('#747ca0'), p, hex('#a9b0cc')]),
  boot: stuffOf([hex('#2e2430'), hex('#46384a'), b, hex('#7a6674'), hex('#9a8794')]),
  band: stuffOf([hex('#8a3a26'), hex('#bd5630'), r, hex('#f39256'), hex('#ffb27c')]),
  rim: stuffOf([hex('#3a4060'), P, p, s, w]),
  glass: stuffOf([hex('#123f52'), hex('#17566a'), G, hex('#2b8896'), g]),
  shine: stuffOf([g, hex('#7fd6d6'), l, l, hex('#ffffff')]),
  low: stuffOf([hex('#0f3345'), hex('#144a5c'), hex('#1a5b6c'), G, hex('#267a88')]),
  fog: stuffOf([hex('#93a7b2'), hex('#a9bcc6'), hex('#c4d2da'), hex('#d6e1e7'), hex('#eaf1f4')]),
  lamp: stuffOf([hex('#f0b048'), y, y, hex('#fff0c0'), hex('#ffffff')]),
  steel: stuffOf([hex('#22283e'), hex('#3a4260'), hex('#5a6484'), hex('#8791b0'), hex('#c3cae0')]),
  copper: stuffOf([hex('#7c3c2a'), hex('#b05c3a'), hex('#e88e52'), hex('#ffb478'), hex('#ffdcae')]),
  cyan: stuffOf([hex('#4fb4c8'), hex('#7fd8e6'), hex('#96ecf6'), hex('#c8f8fc'), hex('#ffffff')]),
  raw: stuffOf([hex('#8c1026'), hex('#b8182e'), hex('#e0203c'), hex('#f0405a'), hex('#ff7a8c')]),
  white: stuffOf([hex('#c8f8fc'), hex('#ffffff'), hex('#ffffff'), hex('#ffffff'), hex('#ffffff')]),
  rope: stuffOf([hex('#5e4c3a'), hex('#76624a'), hex('#a48c68'), hex('#c2ac80'), hex('#d6c496')]),
  drum: stuffOf([hex('#1c1a28'), hex('#24222f'), hex('#2c283a'), hex('#3a3650'), hex('#4a4664')]),
  wound: stuffOf([hex('#d99a3e'), hex('#f0b850'), hex('#ffce70'), hex('#ffe09c'), hex('#fff3d0')]),
  hoop: stuffOf([hex('#a8702c'), hex('#d99a3e'), HOOP, hex('#ffdc98'), hex('#fff3d0')]),
} as const

/* His helmet's glass, by how far to his side and how far up it leans: its middle and its halves, and how much wider the frame is. */
export const VISOR = { u: -0.04, side: 0.8, up: 0.6, frame: 1.32, from: 0.12 } as const
/* What shines in it: the sky over the ground, and the sun's own spot. */
export const SHINE = { x: -0.42, u: 0.34, r: 0.17, low: -0.2 } as const

/* His measures, in cells over his soles. */
export const BUILT = { hip: 5.1, hips: 1.5, shoulder: 9.3, shoulders: 3.1, collar: 10.5, head: 14.4, helmet: 4.45, flat: 0.88, leg: 1.5, arm: 1.3, hand: 1.25, boot: 1.15 } as const

/* How he walks: a stride's half, how high a boot is lifted, how far an arm swings, how he goes up and down; how soon he falls into it and out of it. */
export const GAIT = { stride: 2.7, lift: 1.7, arm: 2.1, bob: 0.55, sway: 0.09, eager: 12 } as const

/* How soon he turns; his breath; how far and how often he looks about when he stands. */
export const EASE = { turn: 11, breath: 1.7, deep: 0.13, looks: 0.55, every: 3.1 } as const

/* Where his hand is with a flame and with the glove, in cells from between his boots. */
export const AT_FLAME = { x: 6, up: 9, flame: true, palm: false } as const
export const AT_GLOVE = { x: 5, up: 9, flame: false, palm: false } as const

/* His shadow: how far a cell of him throws it, how much of him does, and how wide his body's and his helmet's are; `flat` as it lies on the ground. */
export const CAST = { x: 1.1, y: 0.7, long: 16, body: 2.2, head: 3.7, flat: 0.5 } as const
