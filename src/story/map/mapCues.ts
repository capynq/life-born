import type { Cue } from '../hints/cue'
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

/* Over the star, or under one that is so near the top. */
const beside = ({ x, y }: Spot): Spot => ({ x, y: y > high ? y - MAP_CUE.over : y + MAP_CUE.under })

/* What the pointer is on. */
export interface Pointed {
  light: Light
  at: Spot
  /* Nothing is known of it. */
  unread: boolean
}

/* A key that was only tapped on the star pointed at, where it is to be held. */
export function mapHolds(code: string, on: Omit<Pointed, 'unread'> | null): Cue | null {
  if (on === null) {
    return null
  }
  return isScan(code) ? (readable(on.light) ? { act: 'read', ...beside(on.at) } : null) : on.light.open && LEAPS.has(code) ? { act: 'leap', ...beside(on.at) } : null
}

/* That one can hold on to a star: by the one pointed at, or by one that may be. Of one nothing is known of, first that its light can be read: one looks before one leaps. */
export function mapCues(on: Pointed | null, standing: Standing, { w, h }: { w: number; h: number }): readonly Cue[] {
  if (on === null) {
    const spot = roomy(standing, w, h)
    return spot === null ? [] : [{ act: 'leap', ...beside(spot) }]
  }
  if (!on.light.open) {
    return []
  }
  const spot = beside(on.at)
  return on.unread ? [{ act: 'read', ...spot, pair: true }, { act: 'leap', ...spot, pair: true }] : [{ act: 'leap', ...spot }]
}
