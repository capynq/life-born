import { hash32 } from '../../sim/rng'
import { smoothstep } from '../flight'
import { coverAt, passOver, type Cover } from '../craftDiscs'
import { drawCraft, type Berth, type Craft } from '../craftDraw'
import type { End, Lay } from '../craftWay'
import type { Framebuffer } from '../framebuffer'
import { EASE_S } from '../guard/guard.constants'
import { KEEP_RIGHT } from '../sceneTraffic.constants'
import { familyOf } from '../ships/family'
import { cutsBegin, putPieces } from '../ships/polyPicture'
import { shipPx } from '../ships/shipSize'
import { PURPOSE } from '../ships/ships.constants'
import { shownOver } from '../stations/stationSize'
import type { TagDisc } from '../systemTag'
import { forgetHulls, hullPicture } from './hullPicture'
import { forgetYardPlans, layoutOf, yardPicture, type Layout, type Shares } from './yardPlan'
import type { Slip, YardSite } from './yardRule'
import { BIG_FORE, LAMP_GLOW, LAMP_PERIOD, LEAST_PX, RAIL_AFT, SLIPS, STANDS, TUG_AHEAD, TUG_BURN, TUG_FROM_PX, TUG_LEAST_PX, TUG_REST, TUG_ROUND_S, TUG_SHARE, TUGS, TUG_SIDE, WARM } from './yards.constants'

/* A yard with what stands in it (LB-143, step 9), drawn with the craft of its system before they are, so a ship that leaves lies over its slip. */

export interface YardView {
  /* The universe's seed. */
  seed: number
  sysId: number
  /* The world it hangs by, as drawn, and its first slip: where that ship's middle lies and where its bow points (berthOf). */
  world: End
  x: number
  y: number
  heading: number
  /* The bearing of the star. */
  light: number
  zoom: number
  alpha: number
  /* The seconds the stations go by. */
  clock: number
  /* The builders' slips (SlipBook), empty for a yard with none. */
  slips: readonly Slip[]
}

/* Whose yard it is, where, and which of its parts still stand: one that goes or gives way keeps its people's name and no trade. */
export interface YardFacts {
  sysId: number
  slot: number
  civ: number
  swarm: boolean
  big: boolean
}

/* Something of a yard in the last draws, for the hover, tests and lab sheets; `k` is the number of a hull's slip or of a tug. */
export interface YardMark {
  kind: 'yard' | 'hull' | 'tug'
  k: number
  of: YardFacts
  x: number
  y: number
  len: number
  built: number
  cover: Cover
}

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const marks: YardMark[] = []
const discs: TagDisc[] = []
const craft: Craft = { purpose: PURPOSE.shuttle, family: familyOf(0, 0, 0), len: 0, light: 0, burn: 0 }

export const yardMarks = (): readonly YardMark[] => marks

/* The room each yard drawn last takes, for the names beside it. */
export const yardDiscs = (): readonly TagDisc[] => discs

export function clearYards(): void {
  marks.length = 0
  discs.length = 0
  cutsBegin()
}

/* Everything kept is let go, as when the universe changes. */
export function forgetYards(): void {
  clearYards()
  forgetHulls()
  forgetYardPlans()
}

/* A builder's drawn length over a yard's world, which its scaffold is measured by. */
export const yardPx = (zoom: number, world: number): number => shipPx(PURPOSE.builder, zoom) * shownOver(world)

/* The first slip of the yard on a builders' lane as laid now: the end of the round at its world, to the right of the way as every craft on it keeps. */
export function berthOf(lay: Lay, zoom: number): { x: number; y: number; heading: number } {
  const out = lay.a.r * lay.outA
  const side = KEEP_RIGHT * shipPx(PURPOSE.builder, zoom)
  const hx = Math.cos(lay.bearA)
  const hy = Math.sin(lay.bearA)
  return { x: lay.a.x + out * hx - side * hy, y: lay.a.y + out * hy + side * hx, heading: lay.bearA }
}

const stands = (part: YardSite['swarm']): boolean => part !== null && part.left === Infinity

const factsOf = ({ slot, civ, swarm, big }: YardSite, sysId: number, stays: boolean): YardFacts => ({ sysId, slot, civ, swarm: stays && stands(swarm), big: stays && stands(big) })

function mark(kind: YardMark['kind'], k: number, of: YardFacts, x: number, y: number, len: number, built = 0): void {
  marks.push({ kind, k, of, x, y, len, built, cover: coverAt(x, y, len) })
}

type Parts = Pick<YardSite, 'swarm' | 'big'>

const come = (part: Parts['swarm'], clock: number): number => (part === null ? 0 : smoothstep((clock - part.came) / (part.over ?? EASE_S)) * smoothstep((part.left - clock) / EASE_S + 1))

/* How much of a yard is there, and how far each part of it has come in beside the rest. */
export function sharesOf(site: Parts, slips: readonly Slip[], clock: number): Shares & { share: number } {
  const swarm = come(site.swarm, clock)
  const big = come(site.big, clock)
  const share = Math.max(swarm, big)
  const over = share > 0 ? 1 / share : 0
  return { share, big: big * over, slips: Array.from({ length: SLIPS }, (_, k) => swarm * over * (k === 0 ? 1 : (slips[k]?.share ?? 0))) }
}

/* Where the builder of slip `k` sets out from beside its lane, into `out`; `back` for one that comes home, which goes small as it lands. Without a yard it comes in from a speck at the same place as from the first slip. */
export function startOf(yard: { site: Parts; view: YardView } | undefined, lay: Lay, k: number, zoom: number, back: boolean, out: Berth): Berth {
  let side = KEEP_RIGHT * shipPx(PURPOSE.builder, zoom)
  out.over = STANDS * shipPx(PURPOSE.builder, zoom)
  out.share = 0
  out.slip = 1
  if (yard !== undefined) {
    const { slips, clock, world, alpha } = yard.view
    const shares = sharesOf(yard.site, slips, clock)
    side += layoutOf(shares, 0).slips[k] * yardPx(zoom, world.r) * shares.share * alpha
    out.share = back ? 0 : shares.share * shownOver(world.r)
    out.slip = shares.slips[k]
  }
  out.x = -Math.sin(lay.bearA) * side
  out.y = Math.cos(lay.bearA) * side
  return out
}

const ratioOf = (zoom: number): number => shipPx(PURPOSE.colony, zoom) / shipPx(PURPOSE.builder, zoom)

const THERE: Parts['big'] = { came: -Infinity, left: Infinity }

/* Where a colony ship's middle lies on the big slip once that is all there, and its bow. */
export function bigBerth(site: Parts, v: Pick<YardView, 'x' | 'y' | 'heading' | 'slips' | 'zoom' | 'world' | 'clock'>): { x: number; y: number; heading: number } {
  const len = yardPx(v.zoom, v.world.r)
  const ratio = ratioOf(v.zoom)
  return put(v, len, 1 - ratio / 2, layoutOf(sharesOf({ swarm: site.swarm, big: THERE }, v.slips, v.clock), ratio).big)
}

/* The point `x` along (0 a builder's bow, 1 its stern) and `y` to the right of the first slip. */
function put(v: Pick<YardView, 'x' | 'y' | 'heading'>, len: number, x: number, y: number): { x: number; y: number; heading: number } {
  const hx = Math.cos(v.heading)
  const hy = Math.sin(v.heading)
  return { x: v.x + ((0.5 - x) * hx - y * hy) * len, y: v.y + ((0.5 - x) * hy + y * hx) * len, heading: v.heading }
}

function drawHulls(fb: Framebuffer, of: YardFacts, shares: Shares, v: YardView, share: number, len: number, at: Layout): number {
  let n = 0
  for (let k = 0; k < SLIPS; k++) {
    const slip = v.slips[k]
    if (slip === undefined || slip.built <= 0 || !(slip.len > 0)) {
      continue
    }
    const own = slip.len * shownOver(v.world.r) * share * shares.slips[k]
    if (own < LEAST_PX) {
      continue
    }
    const { x, y } = put(v, len, 0.5, at.slips[k])
    mark('hull', k, of, x, y, own, slip.built)
    if (slip.built < 1) {
      n += putPieces(fb, hullPicture(craft.family, slip.purpose, own, v.heading, v.light, slip.built), x, y)
    } else {
      craft.purpose = slip.purpose
      craft.len = own
      craft.burn = WARM
      n += drawCraft(fb, craft, x, y, v.heading, false)
    }
  }
  return n
}

/* The tugs go up and down outside the rails between the stores at the stern and the bow, and turn while they lie still. */
function drawTugs(fb: Framebuffer, of: YardFacts, v: YardView, len: number, at: Layout): number {
  let n = 0
  craft.purpose = PURPOSE.shuttle
  craft.len = Math.max(TUG_LEAST_PX, TUG_SHARE * len) * smoothstep((len - TUG_FROM_PX) / 3)
  for (let k = 0; k < TUGS; k++) {
    const round = v.clock / TUG_ROUND_S + k / TUGS + hash32(v.sysId, k) * UNIT * 0.2
    const half = (round - Math.floor(round)) * 2
    const leg = half - Math.floor(half)
    const run = smoothstep((leg - TUG_REST) / (1 - TUG_REST))
    const turn = smoothstep(leg / TUG_REST)
    const out = half < 1
    const along = out ? run : 1 - run
    const { x, y } = put(v, len, RAIL_AFT - (RAIL_AFT + TUG_AHEAD) * along, k === 0 ? at.right + TUG_SIDE : at.left - TUG_SIDE)
    craft.burn = leg > TUG_REST && leg < 0.8 ? TUG_BURN : 0
    mark('tug', k, of, x, y, craft.len)
    n += drawCraft(fb, craft, x, y, v.heading + Math.PI * (out ? 1 + turn : turn), false)
  }
  return n
}

/* Draws one yard; `stays` is false for one that gives way. Returns the pixels written. */
export function drawYard(fb: Framebuffer, site: YardSite, v: YardView, stays = true): number {
  const shares = sharesOf(site, v.slips, v.clock)
  const share = shares.share * v.alpha
  const len = yardPx(v.zoom, v.world.r) * share
  if (len < LEAST_PX) {
    return 0
  }
  const ratio = ratioOf(v.zoom)
  const at = layoutOf(shares, ratio)
  const fore = shares.big > 0 ? 1 - (1 + BIG_FORE) * ratio : -0.1
  const mid = put(v, len, (fore + RAIL_AFT + 0.3) / 2, (at.left + at.right) / 2)
  discs.push({ x: mid.x, y: mid.y, r: Math.hypot((RAIL_AFT + 0.3 - fore) / 2, (at.right - at.left) / 2 + TUG_SIDE + TUG_SHARE) * len })
  craft.family = familyOf(v.seed, site.civ, site.hue)
  craft.light = v.light
  passOver(-1)
  const of = factsOf(site, v.sysId, stays)
  mark('yard', 0, of, mid.x, mid.y, len)
  let n = putPieces(fb, yardPicture(craft.family, shares, len, len * ratio, v.heading, v.light), v.x, v.y, LAMP_GLOW * (0.7 + 0.3 * Math.sin((TAU * v.clock) / LAMP_PERIOD)))
  if (shares.slips[0] > 0) {
    n += drawHulls(fb, of, shares, v, share, len, at)
    if (len > TUG_FROM_PX) {
      n += drawTugs(fb, of, v, len, at)
    }
  }
  return n
}
