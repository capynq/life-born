import { hash32 } from '../../sim/rng'
import type { PlanetSpec } from '../../systems'
import type { BeltSpec } from '../../systems/types'
import { closeAlpha } from '../closeup'
import type { End } from '../craftWay'
import type { Framebuffer } from '../framebuffer'
import { familyOf } from '../ships/family'
import type { StationSeat } from '../stations/stationHomes'
import type { TagDisc } from '../systemTag'
import { drawRigs } from './beltRigs'
import { drawScoop, type MineMark } from './gasScoop'
import { BELT_SALT, GIANT_SALT } from './mining.constants'
import { rigsOf, scoopSites } from './miningRule'
import { scoopReach, scoopShown } from './miningSize'

/* All that a people mines in the system of its seat (LB-143): the scoops of its giants and the rigs of its belts, drawn with the craft. The bases on its moons are ground, and belong to the moons' globes (moonBaseOf). */

export interface MiningView {
  /* The universe's seed. */
  seed: number
  sysId: number
  /* The star, and the worlds that are shown. */
  sx: number
  sy: number
  planets: readonly PlanetSpec[]
  /* The belts that are drawn, each with the seed it is laid from. */
  belts: readonly { belt: BeltSpec; seed: number }[]
  zoom: number
  alpha: number
  /* The seconds the system turns by, and those the miners go by. */
  t: number
  clock: number
  /* Where a world is drawn, and its disc among the craft's. */
  placeOf: (p: PlanetSpec) => End
  discOf: (slot: number) => number
}

const marks: MineMark[] = []
const discs: TagDisc[] = []

/* The works of the last draw, for tests and lab sheets. */
export const miningMarks = (): readonly MineMark[] => marks

/* The room each giant with a scoop takes, for the names beside it. */
export const miningDiscs = (): readonly TagDisc[] => discs

export function clearMining(): void {
  marks.length = 0
  discs.length = 0
}

/* Draws one seat's miners. Returns the pixels written. */
export function drawMining(fb: Framebuffer, seat: Pick<StationSeat, 'civ' | 'hue' | 'slot' | 'looks'>, v: MiningView): number {
  const [works] = seat.looks
  if (works === undefined || v.alpha <= 0) {
    return 0
  }
  const family = familyOf(v.seed, seat.civ, seat.hue)
  const own = hash32(hash32(v.seed, seat.civ), v.sysId)
  const { grown, state } = works
  let n = 0
  const near = v.alpha * closeAlpha(v.zoom)
  for (const [k, { belt, seed }] of v.belts.entries()) {
    n += drawRigs(fb, { seed: hash32(own, BELT_SALT + k), family, state, count: rigsOf(works, belt.kind) }, { seed, belt, sx: v.sx, sy: v.sy, zoom: v.zoom, alpha: near, t: v.t, clock: v.clock }, marks)
  }
  for (const { planet, ships } of scoopSites(works, seat.slot, v.planets)) {
    const at = v.placeOf(planet)
    const shown = scoopShown(at.r)
    if (shown <= 0) {
      continue
    }
    const { up, side } = scoopReach(grown)
    discs.push({ x: at.x, y: at.y, r: at.r * (1 + (up - 1) * shown), side: at.r * (1 + (side - 1) * shown) })
    n += drawScoop(fb, { civ: seat.civ, seed: hash32(own, GIANT_SALT + planet.index), family, grown, state, ships, at, disc: v.discOf(planet.index), light: Math.atan2(v.sy - at.y, v.sx - at.x), zoom: v.zoom, alpha: v.alpha, clock: v.clock }, marks)
  }
  return n
}
