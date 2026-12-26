import { BODY } from '../../../render/ships/ships.constants'
import { Dice } from './kit/dice'
import { Draft } from './kit/draft'
import { dressOf, type Tiling } from './kit/dress'
import type { Make } from './make'
import { PURPOSES, type Purpose, type Shipwrights } from './people'
import { beads } from './ways/beads'
import { discs } from './ways/discs'
import { lattice } from './ways/lattice'
import { ring } from './ways/ring'
import { shell } from './ways/shell'
import { spindle } from './ways/spindle'
import { twin } from './ways/twin'
import { whale } from './ways/whale'

type Way = (d: Draft, purpose: Purpose) => Make

/* The ways of building there are, and how the plates lie in each. */
export const WAYS = { spindle: [spindle, 'plank'], whale: [whale, 'scale'], lattice: [lattice, 'tile'], ring: [ring, 'hoop'], shell: [shell, 'shell'], discs: [discs, 'hoop'], beads: [beads, 'hex'], twin: [twin, 'hoop'] } as const satisfies Record<string, readonly [Way, Tiling]>
export type WayName = keyof typeof WAYS

/* Which way a people builds, by the body Explore draws its ships with. */
const OF_BODY: Record<number, WayName> = {
  [BODY.needle]: 'spindle', [BODY.blade]: 'spindle', [BODY.pod]: 'whale', [BODY.slab]: 'lattice', [BODY.twin]: 'twin', [BODY.horns]: 'twin', [BODY.leaf]: 'shell', [BODY.beads]: 'beads', [BODY.hammer]: 'discs', [BODY.hoop]: 'ring',
}
export const wayOf = ({ family: { body } }: Shipwrights): WayName => OF_BODY[body] ?? 'spindle'

/* A ship of a people: the same people, purpose and number always give the same one. */
export function shipOf(who: Shipwrights, purpose: Purpose, no = 0, way: WayName = wayOf(who)): Make {
  const [build, tiling] = WAYS[way]
  const dice = new Dice(who.seed * 64 + PURPOSES.indexOf(purpose), no)
  return build(new Draft(dressOf(who, tiling), new Dice(who.seed, 5), dice), purpose)
}
