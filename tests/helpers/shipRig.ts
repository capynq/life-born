import { familyOf } from '../../src/render/ships/family'
import { hash } from '../../src/story/base/math'
import { PURPOSES, type Purpose, type Shipwrights } from '../../src/story/station/ships/people'
import { shipOf, WAYS, type WayName } from '../../src/story/station/ships/shipwright'
import type { Make } from '../../src/story/station/ships/make'
import { dyeOf } from '../../src/story/village/dyes'
import { chargeRowsOf } from '../../src/ui/shieldPixels'

const NATURES = ['land', 'sea', 'ice', 'desert'] as const
const CHARGES = ['whale', 'sun', 'tree', 'moon', 'cactus'] as const

/* A people like any other. */
export function peopleOf(seed: number): Shipwrights {
  const hue = Math.floor(hash(seed, 3) * 40)
  return { seed, family: familyOf(seed, seed % 9, hue), nature: NATURES[seed % 4], dye: dyeOf({ hue }), sign: chargeRowsOf(CHARGES[seed % 5], true), warlike: seed % 3 === 0, era: hash(seed, 4) }
}

export const EVERY_WAY = Object.keys(WAYS) as WayName[]

/* One ship of each way and purpose for each of so many peoples, another one of their row each time. */
export function* fleet(peoples: number, from = 1): Generator<{ name: string; who: Shipwrights; way: WayName; purpose: Purpose; make: Make }> {
  for (let seed = from; seed < from + peoples; seed++) {
    const who = peopleOf(seed)
    for (const way of EVERY_WAY) {
      for (const purpose of PURPOSES) {
        yield { name: `${way} ${purpose} of ${seed}`, who, way, purpose, make: shipOf(who, purpose, seed % 4, way) }
      }
    }
  }
}
