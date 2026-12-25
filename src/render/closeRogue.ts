import { loneDiscOf, loneRingShare } from './birthDisc/loneBook'
import type { CloseBodyRig, RigPrep } from './closeBodyRig'
import type { Light } from './closeFrame'
import { CloseRigs } from './closeRigs'
import { lookFor } from './planets'
import { lostPxOf } from './smallBodies'
import type { CloseActor } from './closeTypes'
import type { SelfRogue } from './closeSelfTypes'
import type { PlanetClass } from '../systems/types'

/* A rogue planet is the globe of a planet with no sun: it is drawn dark all over, so what shows is its night side: a faint rim from the background, and any heat of its own. Water on it is frozen, so a wet rock is ice. */

export const ROGUE_TEMP_K = 60
export const LAYER_ROGUE = 2
export const ROGUE_AMBIENT = 0.18

export function rogueClassOf(spec: SelfRogue['spec']): PlanetClass {
  if (spec.composition === 'gasGiant' || spec.composition === 'hotJupiter') {
    return 'gas-giant'
  }
  if (spec.composition === 'iceGiant' || spec.composition === 'subNeptune') {
    return 'ice-giant'
  }
  return spec.wet || spec.composition === 'icy' ? 'frozen' : 'barren'
}

export const rogueKey = (id: number): string => `rogue${id}`

/* The globe of the lost world `id`, the same one on the map and close up. */
export function rogueRig(globes: CloseRigs, id: number, urgent: boolean, { spec, starSeed, index }: Pick<SelfRogue, 'spec' | 'starSeed' | 'index'>, light: Light, time: number): CloseBodyRig | null {
  return globes.acquire(rogueKey(id), urgent, (): RigPrep => ({ planet: spec, cls: rogueClassOf(spec), starSeed, seedIndex: index, tempK: ROGUE_TEMP_K }), light, time)
}

export interface RogueActorInput {
  rogue: SelfRogue
  starId: number
  cx: number
  cy: number
  zoom: number
  time: number
  viewLon: number
}

export function rogueActor(globes: CloseRigs, input: RogueActorInput): CloseActor {
  const { rogue } = input
  /* One just torn away from its star still has some of its light. */
  const young = loneDiscOf(input.starId)
  const starlit = young === null ? 0 : 1 - young.turned
  const light = starlit > 0 && young !== null ? young.light : rogue.light
  return {
    layer: LAYER_ROGUE,
    sx: input.cx,
    sy: input.cy,
    r: lostPxOf(rogue.system, rogue.spec, input.zoom),
    planetIndex: rogue.index,
    moonIndex: null,
    rig: rogueRig(globes, input.starId, true, rogue, light, input.time),
    fallback: lookFor(rogueClassOf(rogue.spec)),
    light,
    time: input.time,
    ringShare: loneRingShare(input.starId),
    draw: { viewLon: input.viewLon, clouds: false, ambient: ROGUE_AMBIENT + (1 - ROGUE_AMBIENT) * starlit },
  }
}
