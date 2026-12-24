import { loneRingShare } from './birthDisc/loneBook'
import { bodyRadiusPx } from './closeup'
import { CloseRigs } from './closeRigs'
import { lookFor } from './planets'
import { rogueBasePx } from './smallBodies'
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
  const cls = rogueClassOf(rogue.spec)
  const light = rogue.light
  return {
    layer: LAYER_ROGUE,
    sx: input.cx,
    sy: input.cy,
    r: bodyRadiusPx(rogueBasePx(rogue.spec), input.zoom),
    planetIndex: rogue.index,
    moonIndex: null,
    rig: globes.acquire(`rogue${input.starId}`, true, () => ({ planet: rogue.spec, cls, starSeed: rogue.starSeed, seedIndex: rogue.index, tempK: ROGUE_TEMP_K }), light, input.time),
    fallback: lookFor(cls),
    light,
    time: input.time,
    ringShare: loneRingShare(input.starId),
    draw: { viewLon: input.viewLon, clouds: false, ambient: ROGUE_AMBIENT },
  }
}
