import type { Cradle } from '../../../features/acts/cradle'
import { CRADLE_STAGE } from '../../../features/acts/cradle.constants'
import { LAND_RUNG } from '../../../surface/lifeGate'
import { planetSeed } from '../../../surface/seed'
import { rigPrepsOf } from '../../globes/rigPreps'
import type { WreckPlace } from '../../hands/finds'
import { kinOf } from '../../hunters/kin'
import { canLand, isClouded } from '../../land/ground/groundWorld'
import type { StorySystem, World } from '../../system/storySystem'
import { FIRST_WORLDS, type MaskPlace } from './offer.constants'

/* What he can come to at a star without a leap: the places of a mask, and people who may sew. */
export interface Reach {
  readonly places: readonly MaskPlace[]
  readonly people: boolean
}

type First = Pick<Cradle, 'wet' | 'stage'>

/* The worlds with ground he comes to first: his own green one, then those next to it, a planet before its moons. */
export function firstWorlds(system: StorySystem, { wet }: Pick<First, 'wet'>): World[] {
  const preps = rigPrepsOf(system)
  const { planets } = system.facts
  const orbit = (w: World): number => (w.parent ?? w).orbit
  const from = system.worlds.find((w) => w.moon < 0 && planets[w.planet].slot === wet)
  const far = (w: World): number => (from === undefined ? orbit(w) : Math.abs(orbit(w) - orbit(from)))
  return system.worlds
    .filter((w) => canLand(preps[w.id].prep) && !isClouded(preps[w.id].prep))
    .sort((a, b) => far(a) - far(b) || a.moon - b.moon)
    .slice(0, FIRST_WORLDS)
}

/* Only where life is, or his own boots bring it, are there hunters and people; a staff may stand on dead ground where there is nothing else. */
export function reachOf(system: StorySystem, cradle: First, wreck: Readonly<WreckPlace> | null): Reach {
  const { planets, starSeed } = system.facts
  const worlds = firstWorlds(system, cradle)
  const green = worlds.filter((w) => {
    const { slot, look } = planets[w.planet]
    return w.moon < 0 && ((slot === cradle.wet && cradle.stage < CRADLE_STAGE.anyWorld) || (look.life ?? 0) >= LAND_RUNG)
  })
  const lies = wreck !== null && worlds.some((w) => planets[w.planet].slot === wreck.slot && w.moon === wreck.moon)
  const hunted = green.some((w) => kinOf(planetSeed(starSeed, planets[w.planet].slot)) !== null)
  return { people: green.length > 0, places: [...(hunted ? ['den'] as const : []), ...(lies ? ['wreck'] as const : []), ...(worlds.length > 0 ? ['staff'] as const : [])] }
}
