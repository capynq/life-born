import { looksOf } from './looks'
import type { WorldState } from './types'

const REGION_COLUMNS = ['owner', 'culture', 'settled', 'city', 'member', 'pop', 'devast', 'takenAt', 'joinedAt', 'sickAt', 'hungerAt', 'fedAt'] as const

/* What a history needs of an ended world once its last ruin has faded (LB-132 slice B): its log, its pictures and the rows of its country table (looks.ts: colour, name roots and form, so a past map keeps its true colours and names) stay, as freezeWorld left them. The per-region arrays, countries, cities, wars and blights go. A pure function of the world, applied at a civ year the script fixes, so every schedule reaches the same state. */
export function compactWorld(world: WorldState): void {
  const w = world as unknown as Record<string, unknown>
  for (const key of REGION_COLUMNS) {
    const old = w[key] as { constructor: new (n: number) => unknown }
    w[key] = new old.constructor(0)
  }
  world.looks = looksOf(world)
  world.countries = []
  world.cities = []
  world.wars = []
  world.blights = []
  world.queue = []
}
