import { CLOSE_FADE_TO, bodyRadiusPx, closeAlpha, closeFrameFor, closeFrameZoom, shiftFrame } from './closeup'
import { SUN_RADIUS_PX, SUN_SKY_GAP_PX } from './closeSceneDraw'
import { selfTarget } from './closeSelfSize'
import { rogueActor } from './closeRogue'
import type { CloseRigs } from './closeRigs'
import type { CloseActor, CloseInput, CloseScene, CloseSun } from './closeTypes'
import { capDetail, pushNeighbours } from './closeNeighbours'
import { DETAIL_CAP } from './lod'
import type { SelfFocus, SelfScene } from './closeSelfTypes'
import type { SelfRigs } from './closeSelfRigs'

const SUN_COMPANION_SALT = 0x3b9a

export interface SelfBuildInput {
  focus: SelfFocus
  starId: number
  zoom: number
  viewW: number
  viewH: number
  shiftX: number
  shiftY: number
  realTime: number
  time: number
  rigs: SelfRigs
  globes: CloseRigs
  viewLon: number
  system?: CloseInput
}

function companionSun(focus: SelfFocus, cx: number, cy: number, r: number, input: SelfBuildInput): CloseSun[] {
  const c = focus.companion
  if (c === null) {
    return []
  }
  const edge = Math.min(input.viewW, input.viewH) / 2
  const reach = r + Math.max(SUN_SKY_GAP_PX, (edge - r) / 2)
  return [{ x: cx + Math.cos(c.angle) * reach, y: cy + Math.sin(c.angle) * reach, mass: c.mass, dwarf: c.dwarf, id: input.starId ^ SUN_COMPANION_SALT, time: input.time, radius: SUN_RADIUS_PX }]
}

export function buildSelfScene(input: SelfBuildInput): CloseScene {
  const { focus, zoom } = input
  const target = selfTarget(focus)
  const frame = closeFrameFor(0, 0, { dx: 0, dy: 0 }, zoom, input.viewW, input.viewH)
  shiftFrame(frame, input.viewW, input.viewH, input.shiftX, input.shiftY)
  const rogue = focus.rogue === null ? null : rogueActor(input.globes, { rogue: focus.rogue, starId: input.starId, cx: frame.viewCx, cy: frame.viewCy, zoom, time: input.time, viewLon: input.viewLon })
  const r = rogue === null ? bodyRadiusPx(target.basePx, zoom) : rogue.r
  const fade = rogue === null ? closeAlpha((zoom * CLOSE_FADE_TO) / closeFrameZoom(target, input.viewW, input.viewH)) : closeAlpha(zoom)
  const self: SelfScene = { focus, cx: frame.viewCx, cy: frame.viewCy, r, realTime: input.realTime, rigs: input.rigs, fade, viewLon: input.viewLon }
  const actors: CloseActor[] = rogue === null ? [] : [rogue]
  /* The worlds of the body's own system keep their own tiers around it: the body takes the first place of the detail cap. */
  const drawnPlanets = rogue === null && input.system !== undefined ? pushNeighbours(actors, input.globes, input.system, frame, -1) : 0
  if (drawnPlanets !== 0) {
    capDetail(actors, [], input.viewW, input.viewH, DETAIL_CAP - 1)
  }
  return { starId: input.starId, planetIndex: null, moonIndex: -1, frame, actors, rings: [], suns: companionSun(focus, frame.viewCx, frame.viewCy, r, input), self, drawnPlanets }
}
