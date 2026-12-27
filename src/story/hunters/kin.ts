import { hash, type RGB } from '../base/math'
import type { Kind } from '../beasts/body/kind'
import { kindOf, tonesOf } from '../beasts/body/kinds'
import { kindsOf } from '../beasts/herd/place'
import type { Stuff } from '../land/near/figure/stuff'
import { EYES, KIN, LOTS } from './hunters.constants'

/* The hunters of a world: their build, how many go together, and the light in their eyes. */
export interface Kin {
  readonly kind: Kind
  readonly many: number
  readonly eyes: RGB
}

const inkOf = (stuff: Stuff): RGB => {
  const c = stuff[2]
  return [c & 255, (c >>> 8) & 255, (c >>> 16) & 255]
}

const darker = (stuff: Stuff, by: number): Stuff => {
  const [r, g, b] = inkOf(stuff)
  const much = Math.min(by, KIN.most / Math.max(r, g, b))
  return tonesOf([r * much * 0.92, g * much * 0.96, b * much * 1.08])
}

/* Null where the world has none. They wear the colours of those they live on, gone dark. */
export function kinOf(world: number, sure = false): Kin | null {
  if (!sure && hash(world, 311) >= LOTS.some) {
    return null
  }
  const alone = hash(world, 313) < LOTS.alone
  const own = kindOf(Math.floor(hash(world, 317) * 1e9), alone ? 'cat' : 'hound')
  const [prey] = kindsOf(world)
  const { built } = own
  return {
    many: alone ? 1 : 2 + Math.floor(hash(world, 331) * 2),
    eyes: EYES[Math.floor(hash(world, 337) * EYES.length)],
    kind: {
      ...own, glow: null, quirk: 'keen', tail: alone ? 'long' : 'thick', coat: own.coat === 'plain' ? prey.coat : own.coat,
      built: { ...built, leg: built.leg * KIN.low, long: built.long * KIN.long, neck: built.neck * KIN.neck, hind: built.hind * KIN.slim, fore: built.fore * KIN.deep, thin: built.thin * KIN.thin, ear: built.ear * KIN.ear },
      stuffs: { ...own.stuffs, coat: darker(prey.stuffs.coat, KIN.dark), belly: darker(prey.stuffs.belly, KIN.belly), mark: darker(prey.stuffs.mark, KIN.mark), horn: prey.stuffs.horn },
    },
  }
}
