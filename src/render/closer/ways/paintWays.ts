import { ERA } from '../../../systems/world/config'
import { cellAt, stampCrown, stampPrism, ROOF, touches } from '../land/field'
import { mix, unitOf } from '../land/noise'
import { dab, nearTown, wayStands } from './dab'
import { layParts } from './paintBroad'
import { M } from '../mats.constants'
import { FAMILY } from '../types'
import { ROAD_HALF, SQUARE_R, WAY, WAY_HALF } from '../plan/streets.constants'
import type { Way } from '../plan/streets'
import { OWNER, type Site } from '../town/stand'

function surface(site: Site, way: Way, inTown: boolean): number {
  const { era, family } = site.town
  if (family === FAMILY.tidewright && era < ERA.space) {
    return era < ERA.industrial ? M.timber : M.paving
  }
  if (era <= ERA.villages) {
    return M.path
  }
  if (!inTown) {
    return era >= ERA.space ? M.asphalt : M.path
  }
  if (era <= ERA.industrial) {
    return family === FAMILY.sandcourt ? M.path : family === FAMILY.frostholm && era < ERA.earlyModern ? M.mud : M.cobble
  }
  return way.kind === WAY.lane ? M.cobble : era === ERA.space ? M.asphalt : M.paving
}

function layWay(site: Site, way: Way): void {
  const { town } = site
  const country = way.kind === WAY.main || way.kind === WAY.grand
  if (way.kind === WAY.ring && town.era < ERA.industrial) {
    return
  }
  const half = town.era >= ERA.earlyModern && way.kind !== WAY.grand && way.kind !== WAY.ring ? WAY_HALF[way.kind] : ROAD_HALF[way.kind] * (town.era <= ERA.villages ? 0.62 : 1)
  for (let k = 0; k + 1 < way.x.length; k++) {
    if (!wayStands(site, way, k) && (!country || site.land.shelf) && way.kind !== WAY.ring) {
      break
    }
    const inTown = nearTown(site, way.x[k], way.y[k])
    if (way.kind === WAY.ring && !inTown) {
      continue
    }
    if (!touches(site.f, way.x[k], way.y[k], half + 3)) {
      continue
    }
    const mat = surface(site, way, inTown)
    for (const t of [0, 0.5]) {
      dab(site, mix(way.x[k], way.x[k + 1], t), mix(way.y[k], way.y[k + 1], t), inTown ? half : Math.min(half, 1.2), mat, way.over[k])
    }
  }
}

export function paintWays(site: Site): void {
  const { plan, town } = site
  for (const kind of [WAY.lane, WAY.street, WAY.ring, WAY.quay, WAY.grand, WAY.main]) {
    plan.ways.filter((w) => w.kind === kind).forEach((w) => layWay(site, w))
  }
  if (town.era >= ERA.industrial) {
    layParts(site)
  }
  const { x, y } = plan.centre
  dab(site, x, y, SQUARE_R * (town.era === ERA.camps ? 0.5 : town.era === ERA.villages ? 0.75 : 1), town.era <= ERA.villages ? M.path : town.family === FAMILY.sandcourt ? M.paving : M.cobble, false)
}

const CLOTHS = [M.peopleA, M.canvas, M.peopleB, M.canvas, M.peopleC] as const

/* What fills the market: stalls under cloths of the people's colours, and later trees round it. */
export function fillMarket(site: Site): void {
  const { f, plan, town } = site
  const { x, y } = plan.centre
  if (town.era === ERA.camps) {
    return
  }
  const stalls = town.era >= ERA.space ? 4 : town.era === ERA.villages ? 4 : town.era === ERA.industrial ? 6 : 9
  for (let k = 0; k < stalls; k++) {
    const row = k % 3
    const [sx, sy] = [x - 6 + Math.floor(k / 3) * 3.4 + row * 0.9 + unitOf(plan.seed, 60 + k), y - 5 + row * 4.6]
    const c = cellAt(f, sx, sy)
    if (c >= 0) {
      stampPrism(f, { x: sx, y: sy, ux: 1, uy: 0, hw: 1.1, hd: 1.2, floor: f.ground[c], wall: 2, roof: ROOF.flat, rise: 0, matWall: M.timberDark, matTop: CLOTHS[k % CLOTHS.length], owner: OWNER.stall + k })
    }
  }
  if (town.era >= ERA.earlyModern && town.family !== FAMILY.tidewright) {
    /* Behind the market only: before it they would hide who comes and goes. */
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (1 + k / 6)
      stampCrown(f, { x: x + Math.cos(a) * (SQUARE_R - 0.4), y: y + Math.sin(a) * (SQUARE_R - 0.4) }, 1.4, 5, town.family === FAMILY.sandcourt ? M.palm : M.leafB, OWNER.stall + 40 + k)
    }
  }
}
