import { slotStatus, type Offset } from '../systems'
import { habitabilityOf } from '../systems/habitability'
import { pairKeepsPlanet } from '../systems/pairDisplay'
import { DEEP_MAX_PX, bodyRadiusPx, closeScreenInto, fadeIn, moonBasePx, type CloseFrame, type ClosePoint } from './closeup'
import { lightTowardStarInto, moonOffsetInto, planetOffsetInto } from './closeFrame'
import { lookOf, planetKey, pushMoonActor, scratchLight } from './closeSceneDraw'
import type { CloseRigs } from './closeRigs'
import type { CloseActor, CloseInput } from './closeTypes'
import { DETAIL_CAP, LAYER_NEIGHBOUR, LOD_TABLES, detailRanks, tierOf, type DetailCandidate } from './lod'
import { lookFor, planetRadiusPx } from './planets'

const offset: Offset = { dx: 0, dy: 0 }
const point: ClosePoint = { x: 0, y: 0 }

interface Neighbour extends DetailCandidate {
  index: number
  x: number
  y: number
}

/* The other worlds of the focus's system that are past the detail size on screen, drawn where they are with their moons, as the focus is. Only as many as the detail cap leaves room for become actors; the rest stay on the map as discs. Returns the planets drawn here, as bits, so the map skips them. */
export function pushNeighbours(actors: CloseActor[], rigs: CloseRigs, input: CloseInput, frame: CloseFrame, skip: number): number {
  const slots = input.slots
  if (slots === undefined) {
    return 0
  }
  const { spec, zoom, time, viewW, viewH } = input
  const found: Neighbour[] = []
  for (let k = 0; k < spec.planets.length; k++) {
    const p = spec.planets[k]
    if (k === skip || slotStatus(p, slots.mask, slots.cut, slots.forming) !== null || (input.pair && !pairKeepsPlanet(input.pair, p))) {
      continue
    }
    const r = bodyRadiusPx(planetRadiusPx(p.radiusEarth), zoom)
    if (r < LOD_TABLES.planet.detail) {
      continue
    }
    planetOffsetInto(offset, spec, k, time)
    closeScreenInto(point, frame, offset.dx, offset.dy)
    if (point.x + r < 0 || point.x - r > viewW || point.y + r < 0 || point.y - r > viewH) {
      continue
    }
    found.push({ index: k, x: point.x, y: point.y, r, dist: Math.hypot(point.x - viewW / 2, point.y - viewH / 2), subject: false })
  }
  let drawn = 0
  for (const n of detailRanks(found, Math.min(viewW, viewH), DETAIL_CAP - 1)) {
    const p = spec.planets[n.index]
    const base = planetRadiusPx(p.radiusEarth)
    const state = habitabilityOf(p, input.mass, input.pair)
    planetOffsetInto(offset, spec, n.index, time)
    const light = lightTowardStarInto(scratchLight, offset.dx, offset.dy)
    const rig = rigs.acquire(planetKey(input.starId, n.index), false, () => ({ planet: p, cls: state.cls, starSeed: input.starSeed, seedIndex: n.index, tempK: state.tempK, look: lookOf(input, n.index) }), light, time)
    actors.push({ layer: LAYER_NEIGHBOUR, sx: n.x, sy: n.y, r: n.r, planetIndex: n.index, moonIndex: null, rig, fallback: lookFor(state.cls).lit, light: { x: light.x, y: light.y }, time })
    p.moons.forEach((m, j) => {
      moonOffsetInto(offset, spec, n.index, j, time)
      closeScreenInto(point, frame, offset.dx, offset.dy)
      pushMoonActor(actors, rigs, input, n.index, j, offset, point, bodyRadiusPx(moonBasePx(base, m.radiusEarth, p.radiusEarth), zoom), LAYER_NEIGHBOUR, fadeIn(zoom))
    })
    drawn |= 1 << n.index
  }
  return drawn
}

/* The detail cap over every actor of the scene: the focus first, then by size over distance from the centre; any other actor past the detail size is drawn as its disc. A scene whose subject is not an actor (a star, a hole) passes the cap left after it. A body grown past the deepest end size (a giant beside the moon the view is on) is a disc too: its globe sprite would be rendered whole. */
export function capDetail(actors: CloseActor[], focusLayers: readonly number[], viewW: number, viewH: number, cap = DETAIL_CAP): void {
  const big: (DetailCandidate & { actor: CloseActor })[] = []
  for (const a of actors) {
    const tier = a.r > DEEP_MAX_PX ? 'disc' : tierOf(a.moonIndex === null ? 'planet' : 'moon', a.r)
    a.tier = tier
    if (tier === 'detail') {
      big.push({ actor: a, r: a.r, dist: Math.hypot(a.sx - viewW / 2, a.sy - viewH / 2), subject: focusLayers.includes(a.layer) })
    }
  }
  const kept = detailRanks(big, Math.min(viewW, viewH), cap)
  for (const c of big) {
    if (!kept.has(c)) {
      c.actor.tier = 'disc'
    }
  }
}
