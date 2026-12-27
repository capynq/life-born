import type { Holder } from '../../scan/glass'
import { NEAREST } from '../near/near.constants'
import type { Trim } from './shuttle'

export type Phase = 'none' | 'down' | 'low' | 'set' | 'foot' | 'in' | 'aboard' | 'hop' | 'up'

/* Who can hold the scanner, and when. */
export const HOLDERS: Partial<Record<Phase, Holder>> = { foot: 'foot', low: 'low' }

/* When he is in her, and her sill is before him. */
export const ABOARD: ReadonlySet<Phase> = new Set(['down', 'low', 'aboard', 'hop', 'up'])
/* Where a held Shift takes her up. */
export const LEAVES: ReadonlySet<Phase> = new Set(['down', 'low', 'aboard', 'hop'])

/* How near one may look at him, or at her. */
export const NEARS: Partial<Record<Phase, number>> = { foot: NEAREST.foot, in: NEAREST.ship, aboard: NEAREST.ship, set: NEAREST.ship, low: NEAREST.ship }

export const STILL: Trim = { high: 0, power: 0, legs: 1, door: 0 }
