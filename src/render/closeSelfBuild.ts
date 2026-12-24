import type { Offset } from '../systems/types'
import { CLOSE_FADE_TO, bodyRadiusPx, closeAlpha, closeFrameFor, closeFrameZoom, closeScreenInto, shiftFrame } from './closeup'
import { selfTarget } from './closeSelfSize'
import { framedWithDisc } from './birthDisc/loneBook'
import { rogueActor } from './closeRogue'
import type { CloseRigs } from './closeRigs'
import type { CloseActor, CloseInput, CloseRing, CloseScene } from './closeTypes'
import { capDetail, pushNeighbours } from './closeNeighbours'
import { DETAIL_CAP } from './lod'
import type { SelfFocus, SelfScene } from './closeSelfTypes'
import type { SelfRigs } from './closeSelfRigs'
import { sunOffsetInto, sunsOnScreen } from './closeSuns'
import type { PairNow } from './pairNow'
import { ghostSuns } from './closeGhosts'
import type { Stray } from './strays'
import { swarmRadiusPx } from './swarmSize'

export interface SelfBuildInput {
  focus: SelfFocus
  starId: number
  zoom: number
  viewW: number
  viewH: number
  freeH?: number
  shiftX: number
  shiftY: number
  realTime: number
  time: number
  rigs: SelfRigs
  globes: CloseRigs
  viewLon: number
  system?: CloseInput
  /* The body's pair as the map draws it now. */
  now?: PairNow | undefined
  /* The body is what a pair left, and is not yet where the sim has it. */
  stray?: Stray | undefined
}

const offset: Offset = { dx: 0, dy: 0 }

/* The plates round the body, or round A when the view is on the far star of its pair. */
function platesPx(focus: SelfFocus, base: number, input: SelfBuildInput): number {
  const suns = focus.pair?.plated === true ? focus.pair.suns : null
  if (focus.swarm === undefined && suns === null) {
    return 0
  }
  return swarmRadiusPx({ radius: 0, base: suns === null ? base : suns[0].base, spec: input.system?.spec ?? null, pair: focus.pair?.pair ?? focus.swarm?.pair ?? null }, input.zoom, 1)
}

export function buildSelfScene(input: SelfBuildInput): CloseScene {
  const { focus, zoom } = input
  const target = framedWithDisc(selfTarget(focus), focus.id)
  const { stray } = input
  offset.dx = stray?.dx ?? 0
  offset.dy = stray?.dy ?? 0
  const now = focus.pair === undefined ? null : sunOffsetInto(offset, focus.pair, input.starId, input.now, zoom, input.time)
  const frame = closeFrameFor(0, 0, offset, zoom, input.viewW, input.viewH)
  shiftFrame(frame, input.viewW, input.viewH, input.shiftX, input.shiftY)
  const rogue = focus.rogue === null ? null : rogueActor(input.globes, { rogue: focus.rogue, starId: input.starId, cx: frame.viewCx, cy: frame.viewCy, zoom, time: input.time, viewLon: input.viewLon })
  const r = rogue === null ? bodyRadiusPx(target.basePx, zoom) : rogue.r
  const fade = rogue === null ? closeAlpha((zoom * CLOSE_FADE_TO) / closeFrameZoom(target, input.viewW, input.freeH ?? input.viewH)) : closeAlpha(zoom)
  const suns = focus.pair === undefined || now === null ? undefined : sunsOnScreen(focus.pair, now, frame)
  const plates = platesPx(focus, target.basePx, input)
  const heart = suns === undefined && stray === undefined ? undefined : closeScreenInto({ x: 0, y: 0 }, frame, 0, 0)
  const self: SelfScene = { focus, cx: frame.viewCx, cy: frame.viewCy, r, realTime: input.realTime, rigs: input.rigs, fade, viewLon: input.viewLon, ...(plates > 0 ? { plates } : {}), ...(suns === undefined ? {} : { suns }), ...(heart === undefined ? {} : { heart }), ...(stray === undefined || stray.ghosts.length === 0 ? {} : { ghosts: ghostSuns(stray, frame, focus.kind) }) }
  const actors: CloseActor[] = rogue === null ? [] : [rogue]
  /* The worlds of the body's own system keep their own tiers around it: the body takes the first place of the detail cap. */
  const rings: CloseRing[] = []
  const drawnPlanets = rogue === null && input.system !== undefined ? pushNeighbours(actors, rings, input.globes, input.system, frame, -1) : 0
  if (drawnPlanets !== 0) {
    capDetail(actors, [], input.viewW, input.freeH ?? input.viewH, DETAIL_CAP - 1)
  }
  return { starId: input.starId, planetIndex: null, moonIndex: -1, frame, actors, rings, self, drawnPlanets }
}
