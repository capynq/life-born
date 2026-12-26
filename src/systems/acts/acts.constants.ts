import { MAP_COLS, MAP_ROWS } from '../../surface/types'

/* What the pilot may do to a world, by code (the index). Only 'seed' does anything yet. */
export const ACT_KINDS = ['seed', 'burn', 'water', 'warmth', 'stone', 'sickness', 'gift', 'taken'] as const
/* What came of an act, by code: the first two took; 'replaced' joined simple life that was there, which goes on from as far as it had come. */
export const ACT_WHY = ['took', 'replaced', 'noWorld', 'ice', 'dead', 'higher', 'people', 'carried'] as const
export const ACT_CELLS = MAP_COLS * MAP_ROWS
export const ACT_STRENGTH_MAX = 1000
/* The oldest refused act goes first, then the oldest. */
export const ACTS_MAX = 128
export const ACT_COLUMNS = 10
/* Radians of great circle round the seeded cell that show green, by the rung of the life there (0: none). From land life the whole world is green. */
export const SEED_REACH = [0, 0.12, 0.25, 0.45, 0.8, 1.6] as const
