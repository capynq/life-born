import { ARRIVE } from '../start/start.constants'
import { globeTime, moveWorlds, type StorySystem, type World } from '../system/storySystem'
import type { Facing } from './messages'

export const wetWorldOf = ({ worlds, facts }: StorySystem, slot: number): World | undefined => worlds.find((w) => w.moon < 0 && facts.planets[w.planet].slot === slot)

/* Her first world in the light it has when she comes to rest there. */
export function facingOf(system: StorySystem, slot: number, since: number, turn: number | null): Facing | null {
  const world = wetWorldOf(system, slot)
  if (world === undefined) {
    return null
  }
  moveWorlds(system, ARRIVE.lastsS)
  const far = Math.hypot(world.x, world.y)
  return { id: world.id, lx: -world.x / far, ly: -world.y / far, time: globeTime(since, ARRIVE.lastsS), turn }
}
