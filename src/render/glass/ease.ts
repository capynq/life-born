import { hash32 } from '../../sim/rng'
import { smoothstep } from '../bangFx'
import { GOLDEN, SHOWN_ZOOM } from './glass.constants'

const UINT32 = 4294967296

export const over = (range: readonly [number, number], x: number): number => smoothstep(range[0], range[1], x)

/* A fixed 0 to 1 for a pair of numbers. */
export const chance = (a: number, b: number): number => hash32(a, b) / UINT32

/* A thing comes in at its own fixed zoom as its galaxy opens, so none of a kind appear together. */
export const shownAt = (id: number, zoom: number): boolean => (id * GOLDEN) % 1 < over(SHOWN_ZOOM, zoom)
