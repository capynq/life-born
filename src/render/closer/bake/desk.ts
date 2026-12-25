import type { BakeAsk, TownKey } from './ask'
import { guideOf, type TownGuide } from './guide'
import { makeClouds } from '../scene/clouds'
import type { Plate } from './plate'
import { TownBake } from './townBake'

/* One errand for the baker: a town by its number and its key, so that any baker can fill it, a new one too; and the picture wanted of it with a plate to put it on, or none, and then the town's guide comes back. */
export interface Order {
  town: number
  key: TownKey
  ask: BakeAsk | null
  plate: Plate | null
}

/* What went wrong with an order: the bake threw, the baker broke down or fell silent over it, or there is no baker any more. */
export interface BakeFault {
  kind: 'threw' | 'broke' | 'silent' | 'none'
  why: string
}

export interface Delivery {
  town: number
  guide: TownGuide | null
  plate: Plate | null
  /* The clouds' own shape, once, with the first town. */
  clouds: Uint8Array | null
  /* Why the town could not be baked, not even from its key anew; null when it was. The plate comes back as it was sent, or not at all from a baker who broke down. */
  fault: BakeFault | null
  /* What it took, in ms. */
  ms: number
}

/* Towns kept baked, the last asked for last. */
export const BAKES_KEPT = 4

export const failedOrder = (town: number, plate: Plate | null, fault: BakeFault): Delivery => ({ town, guide: null, plate, clouds: null, fault, ms: 0 })

/* Fills orders one after another; it is the same in the worker, in a test and in the lab. A town let go of is baked again from its key. A bake that throws is thrown away and made once more from the key; if that throws too the delivery says why, and the next order starts clean. */
export class BakeDesk {
  private readonly bakes = new Map<number, TownBake>()
  private clouded = false

  constructor(private readonly makeBake: (key: TownKey) => TownBake = (key) => new TownBake(key)) {}

  fill(order: Order): Delivery {
    try {
      return this.make(order)
    } catch {
      this.bakes.delete(order.town)
    }
    try {
      return this.make(order)
    } catch (error) {
      this.bakes.delete(order.town)
      return failedOrder(order.town, order.plate, { kind: 'threw', why: error instanceof Error ? (error.stack ?? error.message) : String(error) })
    }
  }

  private make({ town, key, ask, plate }: Order): Delivery {
    const t0 = performance.now()
    const bake = this.bakes.get(town) ?? this.makeBake(key)
    this.bakes.delete(town)
    this.bakes.set(town, bake)
    if (this.bakes.size > BAKES_KEPT) {
      this.bakes.delete(this.bakes.keys().next().value as number)
    }
    if (ask !== null && plate !== null) {
      bake.stand(ask.town, ask.frame)
      bake.light(ask.light, plate)
    }
    const guide = ask === null ? guideOf(bake, key.site) : null
    const clouds = this.clouded ? null : makeClouds()
    this.clouded = true
    return { town, guide, plate, clouds, fault: null, ms: performance.now() - t0 }
  }
}
