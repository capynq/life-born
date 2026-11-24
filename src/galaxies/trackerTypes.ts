import type { Morphology, SizeClass } from './morphology'

export const RUN_INTERVAL_MS = 2000
export const RUN_WALL_FLOOR_MS = 250
export const RUN_SIM_STEP_S = 16
export const INHERIT_SHARE = 0.5
export const MERGE_SHARE = 0.3
export const MERGE_MIN_MEMBERS = 12
export const MERGE_MIN_AGE_S = 30
export const MERGE_QUIET_S = 60
export const MERGE_MIN_AGE_RUNS = 15
export const ANNOUNCE_RUNS = 3
export const MERGE_QUIET_RUNS = 30
export const HALO_NAME_LIMIT = 256

export interface Galaxy {
  established?: boolean
  uid: number
  key?: number
  name: string
  tag: string
  anchorId: number
  count: number
  members: ReadonlySet<number>
  cx: number
  cy: number
  vx: number
  vy: number
  stellarMass: number
  stars: number
  whiteDwarfs: number
  neutronStars: number
  blackHoles: number
  radius: number
  young?: number
  morph: Morphology
  vOverSigma: number
  oneWay?: number
  bar?: number
  spiral?: number
  barNoise?: number
  spiralNoise?: number
  axisRatio: number
  size: SizeClass
}

export type GalaxyEvent =
  | { type: 'formed'; name: string; batch?: number }
  | { type: 'merged'; into: string; absorbed: string }
  | { type: 'absorbed'; into: string; absorbed: string }
  | { type: 'dispersed'; name: string }
