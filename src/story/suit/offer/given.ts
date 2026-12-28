import type { RGB } from '../../base/math'
import type { Bench } from '../../hands/bench'
import { seenAt } from '../../hands/bench'
import { GLAD } from '../../hands/things/inks.constants'
import type { Item } from '../../hands/things/load'
import type { Loose } from '../../hands/things/loose'
import type { Cell } from '../../land/here'
import { ringSearch } from '../../village/lay/lie'
import { patchesOf, shapeOf } from '../suit'
import { CLOTHS, GARBS, PATCHES } from '../suit.constants'
import { earnsBy, offered } from './first'
import { isFree } from './found'
import { EARNS, SECOND, SETS } from './offer.constants'

/* A village as it stands to him: its own key, its number, the colour of its people, and how many things of his it has. */
export interface Home {
  readonly key: string
  readonly id: number
  readonly seed: number
  readonly dye: RGB
  readonly gifts: number
}

const off = (a: RGB, b: RGB): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/* Its cloth is the one most like the colour of its people; the villages of one people go on from there. */
export function clothOf({ dye, id }: Pick<Home, 'dye' | 'id'>): number {
  const near = CLOTHS.reduce((best, c, n) => (off(c, dye) < off(CLOTHS[best], dye) ? n : best), 0)
  return (near + id * SECOND) % CLOTHS.length
}

/* What they have sewn for him: the cloak itself, for the deed this universe asks; then from every other village that likes him, while he wears it, one patch. Null where it is not time for that. */
export function sewnFor(bench: Bench, home: Home): Item | null {
  const suit = bench.gear?.suit
  if (suit === undefined || suit.sewnBy(home.key)) {
    return null
  }
  const saved = suit.saved === home.seed
  const cloth = clothOf(home)
  const { id } = GARBS.cloak
  if (suit.owns('cloak')) {
    return suit.wears('cloak') && suit.patches.length < PATCHES && (saved || home.gifts > 0) ? { kind: 'cloak', shape: shapeOf([cloth]), id } : null
  }
  return (saved || home.gifts >= EARNS[earnsBy(suit.seed)]) && offered(bench, suit, 'cloak') ? { kind: 'cloak', shape: shapeOf([cloth, (cloth + SECOND) % CLOTHS.length]), id } : null
}

/* One of them lays it before him: a whole cloak is his from then on, wherever it lies; a patch goes on the one he wears. */
export function takesCloth({ gear, pilot, here, yard: { key, things } }: Bench, loose: Loose, { shape }: Item, at: Cell, by: string): void {
  const suit = gear?.suit
  if (suit === undefined || key === null) {
    return
  }
  const had = suit.owns('cloak')
  patchesOf(shape).forEach((k) => suit.sew(k))
  suit.thanks(by)
  if (had) {
    loose.cheer({ x: pilot.col, y: seenAt(here, pilot) - 9 }, pilot.row + 1, 14, 30, GLAD)
    return
  }
  /* Where he sees it: not behind a stone or on a roof. */
  const open = ringSearch(at, SETS.step, SETS.seek, isFree(here, things)) ?? at
  suit.lay('cloak', key, open)
  loose.toss({ kind: 'cloak', shape, id: GARBS.cloak.id }, open, { z: 5, vc: 0, vr: 0, vz: 0 }, { out: true })
}
