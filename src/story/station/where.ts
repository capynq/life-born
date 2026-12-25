import { hash } from '../base/math'
import type { StorySystem } from '../system/storySystem'

/* No moon may come through it, in the radii of its world. */
const CLEAR = 2.6

/* The planet a dark station goes round, by its slot: one no moon goes close about, if there is one, and always the same. Null where there are no worlds. */
export function stationSlot({ worlds, facts }: StorySystem): number | null {
  const planets = worlds.filter((w) => w.moon < 0)
  const clear = planets.filter((w) => !worlds.some((m) => m.parent === w && m.orbit < w.r * CLEAR))
  const from = clear.length > 0 ? clear : planets
  return from.length === 0 ? null : facts.planets[from[Math.floor(hash(facts.sysId, 611) * from.length)].planet].slot
}
