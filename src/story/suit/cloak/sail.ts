import type { Push } from '../../leap/leap'
import type { Pilot } from '../../land/pilot/pilot'
import type { Suit } from '../suit'
import { SAIL } from './cloak.constants'

/* How he goes through the air just now. */
interface Falls {
  /* How fast he rises. */
  readonly vz: number
  /* How the world pulls at him. */
  readonly pull: number
}

/* How fast he sinks under it. */
export function sinkOf(pull: number, { patches, torn, storm }: Pick<Suit, 'patches' | 'torn' | 'storm'>): number {
  return SAIL.sink * (pull / SAIL.pull) ** SAIL.power * (1 - SAIL.patch * patches.length) * (1 + SAIL.rent * torn) * (1 - SAIL.storm * storm)
}

/* Whether he may open it: he wears it and there is air. */
export const canSail = ({ suit }: Pilot): boolean => suit !== null && suit.wears('cloak') && suit.air

/* One step under the open cloak: it holds him up, and the wind takes him along with where he pushes. How fast he rises after it; never more than he did. */
export function sails(dt: number, falls: Falls, push: Push, pilot: Pilot): number {
  const { suit } = pilot
  const { vz, pull } = falls
  if (suit === null) {
    return vz
  }
  suit.sailing = true
  const sink = sinkOf(pull, suit)
  const k = 1 - Math.exp(-dt * SAIL.follows)
  const still = push.x === 0 && push.y === 0
  const [x, y] = still ? [pilot.vx * 0.6, pilot.vy * 0.6] : [push.x * SAIL.glides, push.y * SAIL.glides]
  pilot.vx += (x + suit.wind.x - pilot.vx) * k
  pilot.vy += (y + suit.wind.y - pilot.vy) * k
  const v = Math.hypot(pilot.vx, pilot.vy)
  if (v > SAIL.most) {
    pilot.vx *= SAIL.most / v
    pilot.vy *= SAIL.most / v
  }
  if (vz > -sink) {
    return vz
  }
  /* The cloth bears what the world pulled at him in this step. */
  const was = Math.min(-sink, vz + pull * dt)
  return was + (-sink - was) * (1 - Math.exp(-dt * SAIL.eases))
}
