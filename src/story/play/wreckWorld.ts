import type { Cradle } from '../../features/acts/cradle'
import type { PlanetClass } from '../../systems/types'
import { rigPrepsOf } from '../globes/rigPreps'
import type { WreckPlace } from '../hands/finds'
import { canLand, isClouded } from '../land/ground/groundWorld'
import type { StorySystem } from '../system/storySystem'

/* From the driest to the wettest: where no dead world and no moon is, the old ship lies on the first of these. */
const DRY: readonly PlanetClass[] = ['barren', 'desert', 'lava', 'super-earth', 'frozen', 'icy-ocean', 'temperate', 'ocean']

/* The world the old ship lies on: the dead one of her first star, or a moon, or the driest she can come down on. */
export function wreckWorldOf(system: StorySystem, { dead }: Pick<Cradle, 'dead'>): WreckPlace | null {
  const preps = rigPrepsOf(system)
  const { planets } = system.facts
  const rankOf = (cls: PlanetClass): number => DRY.length - 1 - DRY.indexOf(cls)
  const worlds = system.worlds
    .filter((w) => canLand(preps[w.id].prep) && !isClouded(preps[w.id].prep))
    .map((w) => ({ slot: planets[w.planet].slot, moon: w.moon, rank: w.moon >= 0 ? DRY.length : planets[w.planet].slot === dead ? DRY.length + 1 : rankOf(w.cls) }))
    .sort((a, b) => b.rank - a.rank)
  return worlds.length === 0 ? null : { slot: worlds[0].slot, moon: worlds[0].moon, spot: -1 }
}
