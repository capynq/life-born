import { closeFrameFor, bodyRadiusPx, shiftFrame } from './closeup'
import { sunsFor } from './closeSceneDraw'
import { lightTowardStarInto } from './closeFrame'
import { capDetail, pushNeighbours } from './closeNeighbours'
import { cometBasePx } from './cometBody'
import { DETAIL_CAP } from './lod'
import type { ImpactItem } from './impactTypes'
import type { CloseActor, CloseInput, CloseRing, CloseScene } from './closeTypes'
import type { CloseRigs } from './closeRigs'
import type { Light } from './closeFrame'

const light: Light = { x: 0, y: 0 }

export interface CometSceneInput {
  input: CloseInput
  item: ImpactItem
  rigs: CloseRigs
  shiftX: number
  shiftY: number
}

/* The close-up scene around an impactor (LB-129 P2): the comet at the centre of the view at its size by the moons' rule, the host's sun in the sky on the light side, and the worlds of its system around it where the system puts them, as a star's own scene does. Not a planet's scene: it has no globe subject and no planet index. */
export function buildCometScene(a: CometSceneInput): CloseScene {
  const { input, item } = a
  const frame = closeFrameFor(0, 0, { dx: item.dx, dy: item.dy }, input.zoom, input.viewW, input.viewH)
  shiftFrame(frame, input.viewW, input.viewH, a.shiftX, a.shiftY)
  const r = bodyRadiusPx(cometBasePx(item.sizeKm), input.zoom)
  lightTowardStarInto(light, item.dx, item.dy)
  const toStar = { x: light.x, y: light.y }
  const actors: CloseActor[] = []
  const rings: CloseRing[] = []
  const drawnPlanets = pushNeighbours(actors, rings, a.rigs, input, frame, -1)
  if (drawnPlanets !== 0) {
    capDetail(actors, [], input.viewW, input.viewH, DETAIL_CAP - 1)
  }
  const suns = sunsFor(input, frame.viewCx, frame.viewCy, r, toStar, item.rAU)
  const comet = { key: item.key, cx: frame.viewCx, cy: frame.viewCy, r, look: { shape: item.shape, sizeKm: item.sizeKm, rAU: item.rAU, tailX: item.tx, tailY: item.ty, tier: item.tier }, light: toStar }
  return { starId: input.starId, planetIndex: null, moonIndex: -1, frame, actors, rings, suns, comet, drawnPlanets }
}
