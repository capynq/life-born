/* What each start draws for itself. Every pair of ends was looked at with the others at theirs, so no draw is ugly. */
export const ROLL_RANGE = {
  tempo: [0.92, 1.12],
  lopsided: [0.06, 0.42],
  lobes: [0.35, 0.95],
  fingers: [0.35, 1.05],
  thrown: [0.35, 1],
  cellPx: [46, 122],
  energy: [0.35, 1.05],
  flow: [0, 0.7],
  churn: [0.7, 1.5],
  contrast: [0.85, 1.25],
  threads: [0.8, 1.25],
  second: [0.1, 0.6],
  gatherS: [0.95, 1.25],
  darkS: [0.25, 0.4],
} as const satisfies Record<string, readonly [number, number]>

export type RareName = 'twin' | 'swirl' | 'rift' | 'echo' | 'embers'
export const RARE_NAMES: readonly RareName[] = ['twin', 'swirl', 'rift', 'echo', 'embers']
/* Chances of one rare feature and of a second on top. */
export const RARE_ODDS = { one: 0.6, two: 0.15 } as const

export const TWIN = { away: 0.62, size: 0.62, lateS: 0.12 } as const
export const SWIRL = { turns: [0.9, 1.7], power: 0.9, fall: 1.6 } as const
export const RIFT = { width: 0.1, depth: 0.2, bend: 0.16, from: 0.9, to: 8.5 } as const
export const ECHO = { knots: 5, radius: [0.062, 0.085], width: 0.012, gain: 0.95, apart: 0.12 } as const
export const EMBERS = { from: 1.2, gain: 0.1 } as const

/* The fixed draw for tests and pictures. */
export const FIXED_ROLL = 1387
