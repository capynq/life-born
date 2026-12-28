import type { Cue } from '../hints/cue'
import type { Body } from '../hints/near/clear'
import { isScan } from '../hints/echo/holds'
import { MAP_CUE } from '../hints/hints.constants'
import { readable } from './stars/pointed'
import type { Light } from './stars/reach'
import { nextOf, type Spot } from './stars/room'
import type { Standing } from './stars/standing'
import { KEYS } from '../flight/keys.constants'

const { room, high } = MAP_CUE
const LEAPS: ReadonlySet<string> = new Set(['Left', ...KEYS.hop])

/* Of the stars in reach the nearest with room about it for a hint, else the first. */
function roomy(standing: Standing, w: number, h: number): Spot | null {
  const { all, shown, x, y } = standing
  let first = -1
  for (const k of shown) {
    if (all[k].open && x[k] > 0 && y[k] > 0 && x[k] < w && y[k] < h) {
      first = first < 0 ? k : first
      if (y[k] > high && nextOf(standing.near(k, room, room)) > room) {
        return { x: x[k], y: y[k] }
      }
    }
  }
  return first < 0 ? null : { x: x[first], y: y[first] }
}

/* Over the star, or under one that is so near the top; never on it, nor on what is `told` of it. */
function beside({ x, y }: Spot, told: readonly Body[] = []): Pick<Cue, 'x' | 'y' | 'hang' | 'clear'> {
  const { over, under, star } = MAP_CUE
  const clear = [{ x, y: y + over - 1, half: star, high: 2 * over - 2 }, ...told]
  return y > high ? { x, y: y - over, clear } : { x, y: y + under, hang: y + star, clear }
}

/* What the pointer is on. */
export interface Pointed {
  light: Light
  at: Spot
  /* Nothing is known of it. */
  unread: boolean
}

/* A key that was only tapped on the star pointed at, where it is to be held. `told`: what stands there already, an answer or a word. */
export function mapHolds(code: string, on: Omit<Pointed, 'unread'> | null, told: readonly Body[] = []): Cue | null {
  if (on === null) {
    return null
  }
  return isScan(code) ? (readable(on.light) ? { act: 'read', ...beside(on.at, told) } : null) : on.light.open && LEAPS.has(code) ? { act: 'leap', ...beside(on.at, told) } : null
}

/* That one can hold on to a star: by the one pointed at, or by one that may be. Of one nothing is known of, first that its light can be read: one looks before one leaps. */
export function mapCues(on: Pointed | null, standing: Standing, { w, h }: { w: number; h: number }, told: readonly Body[] = []): readonly Cue[] {
  if (on === null) {
    const spot = roomy(standing, w, h)
    return spot === null ? [] : [{ act: 'leap', ...beside(spot, told) }]
  }
  const spot = beside(on.at, told)
  if (!on.light.open) {
    return on.unread && readable(on.light) ? [{ act: 'read', ...spot }] : []
  }
  return on.unread ? [{ act: 'read', ...spot }, { act: 'leap', ...spot }] : [{ act: 'leap', ...spot }]
}
