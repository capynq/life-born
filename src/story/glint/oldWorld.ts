import type { Finds } from '../hands/finds'
import type { StorySystem, World } from '../system/storySystem'

/* The world of this star a place is on; null where it has none, or that world is gone. */
export function worldAt({ worlds, facts }: StorySystem, place: { slot: number; moon: number } | null): World | null {
  return place === null ? null : (worlds.find((w) => w.moon === place.moon && facts.planets[w.planet].slot === place.slot) ?? null)
}

/* The world the old ship lies on. */
export const oldWorldOf = (system: StorySystem, { place }: Pick<Finds, 'place'>): World | null => worldAt(system, place)
