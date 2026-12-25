import type { Finds } from '../hands/finds'
import type { StorySystem, World } from '../system/storySystem'

/* The world the old ship lies on, among those of this star. */
export function oldWorldOf({ worlds, facts }: StorySystem, { place }: Pick<Finds, 'place'>): World | null {
  return place === null ? null : (worlds.find((w) => w.moon === place.moon && facts.planets[w.planet].slot === place.slot) ?? null)
}
