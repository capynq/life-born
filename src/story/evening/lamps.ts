import type { Works } from '../hands/works'
import type { Cell, Here } from '../land/here'
import { SHIP } from '../land/land.constants'
import type { Lifts } from '../land/view/sky/starless'
import { DOOR } from '../village/village.constants'
import { LAMPS } from './evening.constants'

type Lamp = (typeof LAMPS)[keyof typeof LAMPS]

/* All that gives light of itself on the ground he is on. */
export interface Shining {
  readonly here: Here
  readonly works: Works
  /* He is out on foot. */
  readonly afoot: boolean
  readonly ship: Cell & { readonly z: { readonly x: number } }
  readonly burning: readonly Cell[]
  /* What others bear in their hands. */
  readonly brands: readonly Cell[]
}

/* The lights that hold off the night, in the picture. */
export function lightsOf({ here, works, afoot, ship, burning, brands }: Shining): Lifts[] {
  const { hands: { flame, gear }, bench: { pilot } } = works
  const { view: { z } } = here
  const lit = ({ col, row }: Cell, { r, much, up }: Lamp, high = here.height(col, row)): Lifts => ({ x: here.x(col), y: here.flat(row) - (high + up) * z, r: r * z, much })
  const homes = here.ground?.hamlets ?? []
  return [
    ...(afoot ? [lit(pilot, flame !== null ? LAMPS.torch : gear.suit.wears('mask') ? LAMPS.mask : LAMPS.his, here.height(pilot.col, pilot.row) + pilot.climb)] : []),
    lit(ship, LAMPS.ship, here.height(ship.col, ship.row) + Math.min(ship.z.x, SHIP.hover)),
    ...homes.flatMap((h) => [lit(h.hearth, LAMPS.hearth, h.floor), ...h.huts.filter((k) => k.way.y > DOOR.seen).map((k) => lit(k.door, LAMPS.door, k.floor))]),
    ...burning.map((k) => lit(k, LAMPS.house)),
    ...brands.map((k) => lit(k, LAMPS.brand)),
  ]
}
