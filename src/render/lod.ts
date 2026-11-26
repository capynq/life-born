import { HANDOFF_GLOBE_MIN_PX } from './closeFrame'
import { PLANET_MIN_PX } from './planetGeometry'
import { LENS_BAND } from './closeHoleLadder'
import { GIANT_CORE_CAP_PX, STAR_CORE_CAP_PX } from './stars'

export type LodKind = 'planet' | 'moon' | 'star' | 'giant' | 'whiteDwarf' | 'neutron' | 'hole' | 'rogue'

export type Tier = 'dot' | 'disc' | 'detail'

export interface LodTable {
  disc: number
  detail: number
}

/* One table per kind: the radius on screen, in art px, where a body stops being a dot and becomes a disc, and where the disc may become its detailed surface (a globe, a star's cells, a remnant's own look, a hole's lens and jets). Planets and moons are tiered per actor by `capDetail`, selected or not; a star, remnant or rogue gets its detailed rig only as the wheel's subject (held or selected, one at a time), and any other grows as a disc. A hole is one renderer at every size: its shadow and ring at any radius, its lens look (disc and jets) from the detail size, for the subject and for the map holes the cap leaves room for (`MapHoles`). */
export const LOD_TABLES: Readonly<Record<LodKind, LodTable>> = {
  planet: { disc: PLANET_MIN_PX, detail: HANDOFF_GLOBE_MIN_PX },
  moon: { disc: PLANET_MIN_PX, detail: HANDOFF_GLOBE_MIN_PX },
  rogue: { disc: PLANET_MIN_PX, detail: HANDOFF_GLOBE_MIN_PX },
  star: { disc: 2, detail: STAR_CORE_CAP_PX },
  giant: { disc: 2, detail: GIANT_CORE_CAP_PX },
  whiteDwarf: { disc: 1.5, detail: 3 },
  neutron: { disc: 1.5, detail: 3 },
  hole: { disc: LENS_BAND[0] / 2, detail: LENS_BAND[0] },
}

export const DETAIL_CAP = 3

/* The close-scene layer of the worlds drawn around the subject; drawn over a body's own close-up, so a click there takes the world. */
export const LAYER_NEIGHBOUR = 1

export function tierOf(kind: LodKind, radiusPx: number): Tier {
  const table = LOD_TABLES[kind]
  return radiusPx >= table.detail ? 'detail' : radiusPx >= table.disc ? 'disc' : 'dot'
}

export interface DetailCandidate {
  r: number
  dist: number
  subject: boolean
}

/* Which bodies past the detail threshold get the detailed tier: the subject first, then by size on screen over distance from the centre, at most `cap`; the rest stay discs. */
export function detailRanks<T extends DetailCandidate>(candidates: readonly T[], viewMin: number, cap = DETAIL_CAP): Set<T> {
  const score = (c: T): number => (c.subject ? Number.POSITIVE_INFINITY : c.r / (1 + c.dist / Math.max(1, viewMin)))
  const chosen = new Set<T>()
  for (const c of [...candidates].sort((a, b) => score(b) - score(a))) {
    if (chosen.size >= cap) {
      break
    }
    chosen.add(c)
  }
  return chosen
}
