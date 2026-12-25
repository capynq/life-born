import type { PairDisplay } from '../systems/pairDisplay'
import type { PairPlaces } from '../systems/pairOrbit'
import { leadSunOf, type PairStar } from '../systems/pairStars'
import type { Framebuffer } from './framebuffer'
import { lodGrow } from './closeup'
import { drawPairEnvelope } from './pairEnvelope'
import { drawPairFlow } from './pairGas'
import { pairMeanAt, pairShapeAt, type PairMotion, type PairReach } from './pairMotion'
import { pairReachInto } from './pairNow'
import { drawPairPaths } from './pairPath'
import { drawTouchingPair, touchingShare } from './touchingPair'
import { COMPANION_SALT, type PairDiscs, type PairPoints } from './pairs'
import { starMarks, type StarMarks } from './rare/markBook'
import { openAt } from './rare/markPlace'
import { drawMarksOver, drawMarksUnder, drawPairSoot, litThrough, placeAt } from './rare/starMarks'
import { starTime } from './starTime'
import { drawGiant, drawStar, drawWhiteDwarf, type StarDress } from './stars'

/* A pair as the map and the system view draw it (LB-137): each star by its own mass, life and death, at the place pairMotion gives it. */

export interface PairPicture {
  id: number
  pair: PairDisplay
  motion: PairMotion
  /* The common centre on screen, and art pixels a world unit. */
  cx: number
  cy: number
  ppw: number
  /* A and B, their discs up to Z0 (starDiscs), and where they are in world units from the common centre. */
  stars: readonly [PairStar, PairStar]
  discs: PairDiscs
  places: PairPlaces
  realTime: number
  dim: number
  /* The share of their glow that gets out, 1 unless plates stand round them. */
  glow?: number
  /* A star's spots and rays: A wears its spots, B the rays alone. */
  dress?: StarDress | undefined
}

const points: PairPoints = { ax: 0, ay: 0, bx: 0, by: 0 }
const reach: PairReach = { a: 0, b: 0 }
const worn: StarDress = { spotted: 0, gathered: 1, rays: 1 }

/* The paths, on the dim ground under the worlds, `cx`, `cy` the common centre on screen. */
export function drawPairGround(fb: Framebuffer, p: Pick<PairPicture, 'pair' | 'motion' | 'cx' | 'cy' | 'ppw' | 'discs'>, alpha: number): void {
  pairReachInto(reach, p.discs, p.pair, p.ppw)
  const shape = pairShapeAt(p.motion, p.ppw, reach)
  drawPairPaths(fb, { cx: p.cx, cy: p.cy, shape, ppw: p.ppw, mean: pairMeanAt(p.motion, shape), discs: reach, run: p.motion.run, alpha: alpha * (1 - p.motion.joined) })
}

export function drawPairStars(fb: Framebuffer, p: PairPicture): void {
  const { places, ppw, pair } = p
  points.ax = p.cx + places.ax * ppw
  points.ay = p.cy + places.ay * ppw
  points.bx = p.cx + places.bx * ppw
  points.by = p.cy + places.by * ppw
  pairReachInto(reach, p.discs, pair, ppw)
  const time = starTime(p.realTime)
  const fed = pair.stage === 'accreting'
  const { joined, depth, shape } = p.motion
  const first = firstOf(points, fed, joined)
  const whole = { id: p.id, pair, giant: p.discs.giant }
  const one = touchingShare(whole, joined, p.stars)
  /* The share of the two stars themselves that shows, under the one body they join into. */
  const lone = 1 - one
  if (starMarks.size > 0 && (p.glow ?? 1) >= 1) {
    const grow = lodGrow(ppw)
    drawPairSoot(fb, points, [p.id, p.id ^ COMPANION_SALT], [p.discs.a * grow, p.discs.b * grow], p.realTime, p.dim * lone, openAt(ppw))
  }
  drawOne(fb, p, first, lone)
  if (fed) {
    drawPairFlow(fb, points, reach, time, p.dim)
  }
  drawOne(fb, p, first === 0 ? 1 : 0, lone)
  if (one > 0) {
    drawTouchingPair(fb, { ...whole, share: one, form: { joined, depth, shareA: shape.shareA }, at: points, reach, realTime: p.realTime, dim: p.dim, glow: p.glow ?? 1, halo: 1 })
  }
  drawPairEnvelope(fb, points, reach, time, p.motion.sunk * p.dim)
}

/* The star to draw first. The one lower on the screen passes in front, where they meet at all, until the two join and lean over, which takes it behind; gas falls from B to A between the two. */
export function firstOf({ ay, by }: PairPoints, fed: boolean, joined: number): 0 | 1 {
  return fed || by < ay !== joined > 0 ? 1 : 0
}

function drawOne(fb: Framebuffer, p: PairPicture, k: 0 | 1, lone: number): void {
  const star = p.stars[k]
  const [x, y, core] = k === 0 ? [points.ax, points.ay, p.discs.a] : [points.bx, points.by, p.discs.b]
  const id = k === 0 ? p.id : p.id ^ COMPANION_SALT
  const grow = lodGrow(p.ppw)
  const open = openAt(p.ppw)
  /* The far star of a mid or wide pair stands outside the plates round A. */
  const glow = k === 1 && p.pair.regime !== 'close' ? 1 : (p.glow ?? 1)
  const marks = star.dwarf || glow < 1 ? undefined : starMarks.of(id)
  if (star.dwarf) {
    drawWhiteDwarf(fb, x, y, star.cooled, grow)
    return
  }
  const giant = p.discs.giant && leadSunOf(p.pair) === k
  drawMarksUnder(fb, placeAt(x, y, core * grow, id, p.dim * lone, open), marks, star.mass, giant, p.realTime)
  if (lone <= 0) {
    /* The one body has taken its place. */
  } else if (giant) {
    drawGiant(fb, x, y, core, p.realTime, id, p.dim, grow, glow * lone * litThrough(id, marks, p.realTime), marks)
  } else {
    drawStar(fb, x, y, core, star.mass, p.realTime, id, p.dim, star.mass, grow, p.dim * lone * litThrough(id, marks, p.realTime), 0, glow, dressOf(p.dress, k, marks, lone))
  }
  drawMarksOver(fb, placeAt(x, y, core * grow, id, p.dim * lone, open), marks, p.realTime)
}

/* The rays draw in as the one body comes over the two. */
function dressOf(dress: StarDress | undefined, k: 0 | 1, marks: Readonly<StarMarks> | undefined, lone: number): StarDress | undefined {
  if (lone >= 1 && (k === 0 || dress === undefined)) {
    return dress
  }
  worn.spotted = k === 0 ? (dress?.spotted ?? 0) : 0
  worn.gathered = dress?.gathered ?? 1
  worn.rays = (dress?.rays ?? 1) * lone
  worn.marks = k === 0 ? dress?.marks : marks
  return worn
}
