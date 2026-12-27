import { hash } from '../../base/math'
import type { Beast } from '../../beasts/herd/beast'
import type { Herd } from '../../beasts/herd/herd'
import { apart } from '../../village/lay/lie'
import { NIGHTS } from '../hunters.constants'
import type { Field, Hunt } from './field'
import type { Pack } from './pack'
import { Prowl } from './prowl'
import { Raid, raided } from './raid'
import { Stalk } from './stalk'

/* What a hunt does to others, once it is told. */
export interface Ends {
  takes(): void
  kills(herd: Herd, who: Beast): void
}

/* While he is aboard and there is nothing else to go after they do not make up their mind yet. */
export const waits = ({ him, herds, homes }: Field, pack: Pack): boolean => him === null && pack.rests === 0 && homes.length === 0 && raided(herds, pack.den).length === 0

/* What they go after this night, by lot among what is there; null: they stay in. The first night they always come out. */
export function huntOf({ him, herds, homes }: Field, pack: Pack, { world, nights }: { readonly world: number; readonly nights: number }, ends: Ends): Hunt | null {
  const seed = world * 3 + pack.spot + nights * 101
  if (pack.rests > 0) {
    pack.rests--
    return null
  }
  if (nights > 1 && hash(seed, 401) < NIGHTS.none) {
    return null
  }
  if (pack.friend !== null && pack.beasts.length === 1) {
    return null
  }
  const herd = raided(herds, pack.den)[0]
  const home = [...homes].sort((a, b) => apart(a.hearth, pack.den) - apart(b.hearth, pack.den))[0]
  const lots: readonly (readonly [number, () => Hunt])[] = [
    ...(pack.friend === null && him !== null ? [[NIGHTS.him, () => new Stalk(seed, ends.takes)] as const] : []),
    ...(herd === undefined ? [] : [[NIGHTS.herd, () => new Raid(herd, seed, ends.kills)] as const]),
    ...(home === undefined ? [] : [[NIGHTS.village, () => new Prowl(home, seed)] as const]),
  ]
  let left = hash(seed, 409) * lots.reduce((a, [k]) => a + k, 0)
  for (const [k, make] of lots) {
    left -= k
    if (left <= 0) {
      return make()
    }
  }
  return null
}
