import { hash } from '../base/math'
import type { StorySystem } from '../system/storySystem'

/* The planet a dark station goes round, by its slot: one without a ring, if there is one, and always the same. Null where there are no worlds. */
export function stationSlot({ worlds, facts }: StorySystem): number | null {
  const planets = worlds.filter((w) => w.moon < 0)
  const clear = planets.filter((w) => !(w.ring > 0))
  const from = clear.length > 0 ? clear : planets
  return from.length === 0 ? null : facts.planets[from[Math.floor(hash(facts.sysId, 611) * from.length)].planet].slot
}
