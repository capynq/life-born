import type { CloudLevel } from '../cloudLayer'

/* The event's clock, in seconds from the burst at tempo 1. */
export const BANG_END_S = 14
export const BANG_RATE = { least: 1, most: 1.5 } as const
/* From this age only the last embers and the ripples are left to fade, and the show may keep up better with a fast clock, so the first star is not born among them. */
export const LATE_RATE = { fromS: 9, most: 6 } as const
export const BANG_STEP_CAP_S = 0.1

/* How space opens: the pattern's size is exp(-depth e^(-t / settle)) of its last, so it races first and comes to rest. */
export const STRETCH = { depth: 4.5, settle: 1.1, restAt: 9 } as const

/* The front: its reach in boxes on top of the stretch, how it starts and when it has left every view behind. */
export const FRONT = {
  reach: 2.5,
  riseS: 0.35,
  goneFrom: 1.5,
  goneTo: 2.1,
  edge: 0.05,
  fringe: 0.5,
  fringeCool: 0.74,
  fringeTear: 0.35,
  lobeScale: 0.11,
  fingerScale: 0.31,
  fingerPower: 2.4,
  curl: 0.42,
  curlScale: 0.3,
  lobe: 0.24,
  finger: 0.6,
  drift: 0.05,
  tear: 0.09,
  tearScale: 1.3,
  least: 0.55,
  sure: 3,
  slack: 0.3,
} as const

/* Threads thrown ahead of the front: thin, long and gone at uneven lengths. */
export const THROWN = { scale: 0.55, along: 0.035, from: 0.8, to: 1.75, ragged: 0.45, never: 2.5, clear: 0.2, under: 0.12, bend: 0.5, power: 5, share: 3.2, ends: 0.35, cool: 0.78, thread: 0.42 } as const
/* The light of the burst on the dark round it, fading over `reach` of the front's own size. */
export const HALO = { strength: 0.34, reach: 0.22, heat: 0.42 } as const

/* Heat over time as points of (second, heat), 1 the hottest of the ramp. */
export const HEAT_CURVE: readonly (readonly [number, number])[] = [
  [0, 0.95],
  [0.9, 0.86],
  [1.8, 0.69],
  [3, 0.6],
  [4.5, 0.5],
  [6, 0.4],
  [7.5, 0.34],
  [9, 0.28],
  [10.5, 0.2],
  [12, 0.13],
  [14, 0.05],
]

/* How much of the unevenness is the plasma's own and how much the matter's, from the burst to the ripples. */
export const UNEVEN = {
  /* While the gas streams out fast its cells are flatter, so nothing on the way past an eye flashes. */
  calmFrom: 1.2,
  calmTo: 3.2,
  calmShare: 0.6,
  cellsFrom: 0.15,
  cellsTo: 0.055,
  cellsFadeFrom: 2.4,
  cellsFadeTo: 9,
  threadsFrom: 0.17,
  threadsTo: 0.08,
  matterFrom: 0.01,
  matterTo: 0.09,
  matterRiseFrom: 2.2,
  matterRiseTo: 5,
  matterEnd: 0.035,
  matterFallFrom: 8,
  matterFallTo: 12.5,
} as const

/* The fog clears where the plasma is thinnest first: a level rises through its unevenness, in spreads of it, and what lies under the level by `soft` is clear. */
export const FOG = { from: 5, thinBy: 1, cells: 0.38, cellsLate: 0.06, matter: 1, soft: 1, dark: 0.22, tear: 0.7 } as const
export const FOG_LEVEL: readonly (readonly [number, number])[] = [
  [5, -3.2],
  [7, -1],
  [9, 0.05],
  [11, 0.75],
  [12.5, 1.35],
  [14, 3.6],
]

/* Heat over `from` is pressed by `by`, so the hottest gas still shows its cells. */
export const PRESS = { from: 0.78, by: 0.5 } as const

export const CELLS = { perTile: 9, bendOver: 6, levels: 6 } as const
export const THREADS = { perTile: 32, sizePx: 15, aloneUnder: 0.03 } as const
export const CHURN = { early: 0.55, settle: 4, late: 0.012, bend: 0.32, threadShare: 0.5, driftX: 0.21, driftY: 0.15 } as const

/* One slow bend across the whole box once space rests, in boxes, so no two copies of a pattern in one view look alike. */
export const WIDE_BEND = { amount: 0.055, fromStretch: 0.6 } as const

/* Soft light over the dither, by heat, and what is left as ripples. */
export const SOFT = { alpha: 0.08, coolAlpha: 0.22, bloomFrom: 0.5, bloom: 0.2 } as const
export const RIPPLE = { rgb: [0.62, 0.2, 0.13], lateRgb: [0.36, 0.2, 0.34], alpha: 0.27, from: 6, full: 10.5, turnFrom: 10, turnTo: 15, fadeFrom: 15, fadeTo: 40, least: -0.4, most: 2.4 } as const
export const SOFT_GAIN: Readonly<Record<CloudLevel, number>> = { low: 0.6, normal: 1, vivid: 1.35 }

/* The calm version under reduced motion: no front, no stretch, no churn; the light comes up whole and slowly. */
export const CALM = { riseS: 3, heatMost: 0.62, spread: 0.55, uneven: 0.09 } as const

/* The matter's map of the box: cells a side, blur in cells, how far ahead along their own drift the bodies are read, and the contrast kept. */
export const MATTER = { cells: 96, sigma: 1.5, reach: 5, aheadS: 45, least: -2, most: 3.2 } as const

/* Once the burst is over the coarse field is worked out only at moments `stepS` apart, a share of its rows a frame, and the frames between are blends. `ahead` is how much faster than needed, `lead` how many steps before the deep plasma they begin, `least` and `most` the share a frame. A view that moves by more than `still` art pixels a frame is worked out whole. */
export const KEYS = { stepS: 1 / 15, ahead: 1.3, lead: 3, least: 0.1, most: 2, still: 0.15 } as const
