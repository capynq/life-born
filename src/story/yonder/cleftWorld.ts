import { worldAt } from '../glint/oldWorld'
import { rigPrepsOf } from '../globes/rigPreps'
import { FACE } from '../grow/grow.constants'
import type { FindsState } from '../hands/finds'
import { canLand } from '../land/ground/groundWorld'
import { cellOn, hangOf } from '../land/spot'
import { pullOf } from '../leap/gravity'
import { ARRIVE } from '../start/start.constants'
import { globeTime, moveWorlds, type StorySystem } from '../system/storySystem'
import type { CleftPlace } from './yonder'

/* The world the cleft runs on: the bare one of her first star that pulls the least, but not where the old ship lies. Where there is no other, it is that one, and the cleft runs on the far side of the landing. */
export function cleftWorldOf(system: StorySystem, wreck: { slot: number; moon: number }): CleftPlace {
  const preps = rigPrepsOf(system)
  const { planets } = system.facts
  const bare = system.worlds
    .map((w) => ({ slot: planets[w.planet].slot, moon: w.moon, prep: preps[w.id].prep }))
    .filter((w) => canLand(w.prep) && (w.moon >= 0 || w.prep.cls === 'barren') && !(w.slot === wreck.slot && w.moon === wreck.moon))
    .sort((a, b) => pullOf(a.prep) - pullOf(b.prep))
  const { slot, moon } = bare.at(0) ?? wreck
  return { slot, moon, south: bare.length === 0, spot: -1 }
}

/* The cell of a world that faces her as it hangs when she comes to her star, whenever it is asked for. The worlds are moved to that time. */
function facesHer(system: StorySystem, place: CleftPlace, since: number): number {
  const w = worldAt(system, place)
  if (w === null) {
    return -1
  }
  moveWorlds(system, ARRIVE.lastsS)
  const far = Math.hypot(w.x, w.y) || 1
  return cellOn(hangOf(rigPrepsOf(system)[w.id].prep, { x: -w.x / far, y: -w.y / far }, globeTime(since, ARRIVE.lastsS)), ...FACE)
}

/* What she found so far, with the cleft and its place: a story of before it was there gets it now, and one whose world of the cleft is lost gets another. Only the star of the old ship has one. On the world of that ship it waits until she has a place, and shares it. */
export function withCleft(found: FindsState, system: StorySystem, since: number): FindsState {
  const { wreck } = found
  if (wreck === null) {
    return found
  }
  const cleft = found.cleft !== undefined && worldAt(system, found.cleft) !== null ? found.cleft : cleftWorldOf(system, wreck)
  if (cleft.spot >= 0) {
    return found
  }
  const shared = cleft.slot === wreck.slot && cleft.moon === wreck.moon
  return { ...found, cleft: { ...cleft, spot: shared ? wreck.spot : facesHer(system, cleft, since) } }
}
