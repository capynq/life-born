import { hash32 } from '../../sim/rng'
import { whole, type Slices } from '../../surface/slices'
import type { Climate, Surface } from '../../surface/types'
import { PLACES, PLAN, SITE_SALT } from './colonies.constants'
import { carries, groundSlices, isWet, planFor, worldUnder, type ColonyWorld } from './colonyGround'
import { cellUnder, placesOn, type Place } from './colonyPlace'
import { partsOf, type Part } from './colonyPlans'

export interface ColonySite {
  place: Place
  plan: number
  parts: readonly Part[]
  /* Its place, its plan and every part of it: two sites with the same name are the same. */
  name: string
}

type Sites = readonly ColonySite[]

const NONE: Sites = []
/* A world's sites by what else they turn on: frozen over or not, one face to its star or not. */
const kept = new WeakMap<Surface, Map<string, Sites>>()

const caseOf = ({ frozen }: ColonyWorld, locked: boolean): string => `${frozen}|${locked}`

/* The sites of a world laid out before, or null. `locked` is a world that keeps one face to its star. */
export function sitesLaid(surface: Surface, climate: Climate | undefined, locked = false): Sites | null {
  const world = worldUnder(surface, climate)
  return world === null ? NONE : (kept.get(world.surface)?.get(caseOf(world, locked)) ?? null)
}

export const colonySitesOf = (surface: Surface, climate: Climate | undefined, locked = false): Sites => whole(siteSlices(surface, climate, locked))

/* Everything a world's colony will ever be, laid out once: how much of it stands is asked at drawing. The same world gives the same sites in any season, on every picture of it and after a reload. */
export function* siteSlices(surface: Surface, climate: Climate | undefined, locked = false): Slices<Sites> {
  const laid = sitesLaid(surface, climate, locked)
  const world = worldUnder(surface, climate)
  if (laid !== null || world === null) {
    return laid ?? NONE
  }
  const ground = yield* groundSlices(world, locked)
  yield
  const { cols, rows, seed } = world.surface
  const places = yield* placesOn(ground)
  const sites: ColonySite[] = []
  for (const [k, place] of places.entries()) {
    yield
    const plan = planFor(ground, place.cell)
    const under = plan === PLAN.raft ? isWet : carries
    const parts = partsOf(plan, hash32(seed, SITE_SALT + k), (a, b) => under(ground, cellUnder(place, a, b, cols, rows)))
    sites.push({ place, plan, parts, name: `${place.cell}|${plan}|${parts.map((p) => `${p.kind}:${p.a.toFixed(3)}:${p.b.toFixed(3)}`).join()}` })
  }
  const all = kept.get(world.surface) ?? new Map<string, Sites>()
  kept.set(world.surface, all.set(caseOf(world, locked), sites))
  return sites
}

export const sameSites = (a: Sites, b: Sites): boolean => a === b || (a.length === b.length && a.every((site, k) => site.name === b[k].name))

/* How grown the k-th place is when the whole is `grown`; below 0 it has not been begun. */
export function grownAt(k: number, grown: number): number {
  const { from, most } = PLACES[k]
  return grown < from ? -1 : (most * (grown - from)) / (1 - from)
}
