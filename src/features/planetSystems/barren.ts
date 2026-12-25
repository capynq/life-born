import type { Region } from '../../engine/region'
import { pairOf } from '../../systems/binary'
import { barrenMask, clampCeiling, wideForms } from '../../systems/formation'
import { systemOfStar } from '../../systems/seed'
import { METALS } from '../metals/state'
import { neverFields } from './forming'
import type { SystemRecord } from './types'

/* A new star's record keeps its birth Z/Z☉ and the slots its metals cannot build. Those slots take LB-64's never-formed path: hidden from the sim like a binary's orbits and carried in `never`, so the page leaves them out everywhere and nothing counts them as lost. */
export function birthFields(region: Region, id: number, record: SystemRecord): Partial<SystemRecord> {
  const { bodies } = region
  const index = bodies.indexOf(id)
  const mass = bodies.mass[index]
  const bornZ = mass > 0 ? bodies.metal[index] / mass / METALS.solar : 0
  const pair = pairOf(region.seed, id, mass)
  /* Planets of a wider pair circle A alone; a close pair's circle both. */
  const host = pair.binary && pair.regime !== 'close' ? pair.mA : mass
  const { planets } = systemOfStar(region.seed, id)
  const barren = barrenMask(region.seed, id, planets, bornZ, host)
  const outer = planets[planets.length - 1]
  const never = outer?.wide === true && !wideForms(region.seed, id, host) ? (barren | (1 << outer.index)) >>> 0 : barren
  const ceiling = clampCeiling(planets, never, host)
  return { bornZ, barren, ...neverFields(record, never), ...(ceiling === undefined ? {} : { ceiling }) }
}
