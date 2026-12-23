import { CLOSE_FADE_TO, Z0, bodyRadiusPx, closeAlpha, closeFrameFor, closeFrameZoom, shiftFrame, type CloseFrame } from './closeup'
import { SUN_RADIUS_PX, SUN_SKY_GAP_PX } from './closeSceneDraw'
import { selfTarget } from './closeSelfSize'
import { rogueActor } from './closeRogue'
import type { CloseRigs } from './closeRigs'
import type { CloseActor, CloseInput, CloseRing, CloseScene, CloseSun } from './closeTypes'
import { capDetail, pushNeighbours } from './closeNeighbours'
import { DETAIL_CAP } from './lod'
import type { SelfFocus, SelfScene, SelfTwin } from './closeSelfTypes'
import type { SelfRigs } from './closeSelfRigs'
import { pairPoints } from './pairs'
import { swarmedDiscs, swarmRadiusPx } from './swarmSize'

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

/* The companion stands inside the plates of a swarmed close pair, as in the system view. */
function twinOf(focus: SelfFocus, frame: CloseFrame, input: SelfBuildInput): SelfTwin | undefined {
  const pair = focus.swarm?.pair ?? null
  if (pair === null || pair.regime !== 'close') {
    return undefined
  }
  const discs = swarmedDiscs(pair, Z0, Infinity, focus.giant)
  const at = pairPoints(pair, frame.viewCx, frame.viewCy, input.zoom, input.time, discs)
  return { ...at, r: bodyRadiusPx(discs.b, input.zoom), mass: pair.mB, accreting: pair.stage === 'accreting' }
}

/* Any other companion is a sun toward the edge of the view, clear of the body and of its plates (`r` holds both). */
function companionSun(focus: SelfFocus, cx: number, cy: number, r: number, input: SelfBuildInput): CloseSun[] {
  const c = focus.companion
  if (c === null) {
    return []
  }
  const edge = Math.min(input.viewW, input.viewH) / 2
  const reach = r + Math.max(SUN_SKY_GAP_PX, (edge - r) / 2)
  return [{ x: cx + Math.cos(c.angle) * reach, y: cy + Math.sin(c.angle) * reach, mass: c.mass, dwarf: c.dwarf, id: input.starId ^ SUN_COMPANION_SALT, radius: SUN_RADIUS_PX }]
}

export function buildSelfScene(input: SelfBuildInput): CloseScene {
  const { focus, zoom } = input
  const target = selfTarget(focus)
  const frame = closeFrameFor(0, 0, { dx: 0, dy: 0 }, zoom, input.viewW, input.viewH)
  shiftFrame(frame, input.viewW, input.viewH, input.shiftX, input.shiftY)
  const rogue = focus.rogue === null ? null : rogueActor(input.globes, { rogue: focus.rogue, starId: input.starId, cx: frame.viewCx, cy: frame.viewCy, zoom, time: input.time, viewLon: input.viewLon })
  const r = rogue === null ? bodyRadiusPx(target.basePx, zoom) : rogue.r
  const fade = rogue === null ? closeAlpha((zoom * CLOSE_FADE_TO) / closeFrameZoom(target, input.viewW, input.viewH)) : closeAlpha(zoom)
  const plates = focus.swarm === undefined ? 0 : swarmRadiusPx({ radius: 0, base: target.basePx, spec: input.system?.spec ?? null, pair: focus.swarm.pair }, zoom, 1)
  const twin = twinOf(focus, frame, input)
  const self: SelfScene = { focus, cx: frame.viewCx, cy: frame.viewCy, r, realTime: input.realTime, rigs: input.rigs, fade, viewLon: input.viewLon, ...(plates > 0 ? { plates } : {}), ...(twin === undefined ? {} : { twin }) }
  const actors: CloseActor[] = rogue === null ? [] : [rogue]
  /* The worlds of the body's own system keep their own tiers around it: the body takes the first place of the detail cap. */
  const rings: CloseRing[] = []
  const drawnPlanets = rogue === null && input.system !== undefined ? pushNeighbours(actors, rings, input.globes, input.system, frame, -1) : 0
  if (drawnPlanets !== 0) {
    capDetail(actors, [], input.viewW, input.viewH, DETAIL_CAP - 1)
  }
  return { starId: input.starId, planetIndex: null, moonIndex: -1, frame, actors, rings, suns: twin === undefined ? companionSun(focus, frame.viewCx, frame.viewCy, Math.max(r, plates), input) : [], self, drawnPlanets }
}
