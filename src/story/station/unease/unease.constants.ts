import { hex } from '../../base/math'
import type { Kind } from '../plans/plan'

/* What may stir in a dead station: something that goes by where the light is not, a pipe that something runs along until a joint of it blows, dust from a ceiling, a lamp that goes out. */
export type Stirs = 'thing' | 'pipe' | 'dust' | 'lamp'

/* The quiet: before the first of them once he is in, and between two, from so long to so much longer. Seconds. */
export const QUIET = { first: 6, least: 7, more: 5 } as const
/* How long each goes on. A lamp goes out, is dark and comes again, slowly each time. */
export const LASTS = { thing: 9, pipe: 4.4, dust: 1.4, lamp: 8 } as const
export const OUT = { goesS: 1.6, comesS: 2.4 } as const

/* It keeps so far from him, creeps so fast, stops as often to listen, and is off as fast as that once his light comes to it: within `sees` of him and no steeper than `wide` before his face. `stares`: how long it stands caught before that. `within`: how far from a wall it goes. `hangs`, `long`, `high`: how far it hangs under the ceiling, and half of its body. */
export const THING = { far: 52, pace: 15, steps: 0.27, bolts: 74, sees: 96, wide: 0.75, fades: 0.7, stares: 0.75, within: 12, hangs: 9, long: 7, high: 4, c: hex('#11162a'), rim: hex('#4c5c88'), eye: hex('#ffb056') } as const
/* Its legs, the same on both sides, from its middle: the steep ones near its body, the long ones bent under it. */
export const LEGS = [{ hip: 3, knee: { x: 5, y: -5 }, foot: 4 }, { hip: 5, knee: { x: 12, y: -3 }, foot: 13 }, { hip: 6, knee: { x: 16, y: 6 }, foot: 22 }] as const
/* Something runs along inside a pipe, a bulge so wide and so high that comes from so far off and is there after so many seconds: a joint so far ahead of him, and there the pipe blows for as long, `many` clouds that go so far and grow so large, away from him. `sheds`: how much dust falls from it on the way. */
export const PIPE = { ahead: 40, half: 7, high: 2, from: 120, comesS: 1.5, blowsS: 1.9, many: 60, goes: 50, grows: 7, livesS: 1, sheds: 12, dust: 20, a: 0.42, c: hex('#c6d8ee') } as const
export const SHED = { ahead: 26, half: 9, many: 22 } as const

/* The pipes along the walls of a room: its number, and the rows of cells they lie in. */
export interface Rows { y0: number; y1: number }
export const PIPES: Partial<Record<Kind, readonly (Rows & { room: number })[]>> = {
  watch: [{ room: 1, y0: -50, y1: -39 }, { room: 2, y0: 44, y1: 50 }],
}
