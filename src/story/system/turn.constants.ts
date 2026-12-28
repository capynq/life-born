import { LIFE } from '../../config'
import { YEARS_PER_GAME_SECOND } from '../../systems/star'
import type { PlanetClass } from '../../systems/types'

/* How far ahead a living world's end is looked for, in years, in what strides, and how nearly it is told. */
export const AHEAD = { reach: 1.1e10, step: 5e7, fine: 1e6 } as const

/* In so many years life that he brought has mostly come to a people. */
export const RIPENS = (LIFE.carriedMinds.build + LIFE.carriedMinds.mean) * YEARS_PER_GAME_SECOND

/* What the star makes of a world that no village outlives. */
export const BURNT: readonly PlanetClass[] = ['lava', 'greenhouse']
