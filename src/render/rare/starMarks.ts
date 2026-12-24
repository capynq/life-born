import { GAME_MASS_PER_SUN } from '../../systems/star'
import type { Framebuffer } from '../framebuffer'
import { starTime } from '../starTime'
import { BOW_BRUSH, type BowWay } from './bowShock'
import { GAS_DISC_BRUSH } from './gasDisc'
import { starMarks, type StarMarks } from './markBook'
import { drawMark } from './markLayer'
import { shownAt, type MarkPlace } from './markPlace'
import { BOW_HOT, BOW_LOOK, GAS_DISC, SHELLS, WORLD_DUST } from './rare.constants'
import { SOOT_BRUSH, type Partner } from './sootShells'
import { DUST_BRUSH, dustDim } from './worldDust'

/* What a rare star wears, drawn round it by the map, the system view, the close-up and the card alike: soot under both stars of a pair, a bow and the far half of a disc behind the star, the near half and a dead world's dust before it. */

const place: MarkPlace = { x: 0, y: 0, r: 0, id: 0, dim: 1, open: 1 }

/* One place, written again at each call. */
export function placeAt(x: number, y: number, r: number, id: number, dim = 1, open = 1): MarkPlace {
  place.x = x
  place.y = y
  place.r = r
  place.id = id
  place.dim = dim
  place.open = open
  return place
}

const partly: MarkPlace = { ...place }
const way: BowWay = { x: 1, y: 0, hot: false }

/* The same place for a mark that shows only in part, written again at each call. */
function dimmed(at: MarkPlace, share: number): MarkPlace {
  Object.assign(partly, at)
  partly.dim = at.dim * share
  return partly
}

/* How far the marks of a star stand out from its middle, in its radii. */
export function marksReach(marks: Readonly<StarMarks>): number {
  return Math.max(marks.soot > 0 ? SHELLS.to * SHELLS.wide : 0, marks.bow > 0 ? BOW_LOOK.reach : 0, marks.disc > 0 ? GAS_DISC.outer : 0, marks.dust > 0 ? WORLD_DUST.span / 2 : 0)
}

/* `partner` is where the other star of a pair is on screen. */
export function drawSoot(fb: Framebuffer, at: MarkPlace, marks: Readonly<StarMarks> | undefined, realTime: number, partner: Partner | null = null): void {
  if (marks !== undefined && marks.soot > 0 && shownAt(at.r) > 0) {
    drawMark(fb, SOOT_BRUSH, dimmed(at, marks.soot * shownAt(at.r)), partner, starTime(realTime))
  }
}

/* The soot of either star of a pair, from their middles and radii. */
export function drawPairSoot(fb: Framebuffer, at: { ax: number; ay: number; bx: number; by: number }, ids: readonly [number, number], radii: readonly [number, number], realTime: number, dim = 1, open = 1): void {
  const [a, b] = [starMarks.of(ids[0]), starMarks.of(ids[1])]
  if (a !== undefined && a.soot > 0) {
    drawSoot(fb, placeAt(at.ax, at.ay, radii[0], ids[0], dim, open), a, realTime, { dx: at.bx - at.ax, dy: at.by - at.ay })
  }
  if (b !== undefined && b.soot > 0) {
    drawSoot(fb, placeAt(at.bx, at.by, radii[1], ids[1], dim, open), b, realTime, { dx: at.ax - at.bx, dy: at.ay - at.by })
  }
}

/* A heavy star lights the gas within its bow; a giant is too cool, whatever it weighs. */
export function drawMarksUnder(fb: Framebuffer, at: MarkPlace, marks: Readonly<StarMarks> | undefined, mass: number, giant: boolean, realTime: number): void {
  const share = marks === undefined ? 0 : shownAt(at.r)
  if (marks === undefined || share === 0) {
    return
  }
  const time = starTime(realTime)
  if (marks.bow > 0) {
    way.x = marks.bowX
    way.y = marks.bowY
    way.hot = !giant && mass >= BOW_HOT.fromSuns * GAME_MASS_PER_SUN
    drawMark(fb, BOW_BRUSH, dimmed(at, marks.bow * share), way, time)
  }
  if (marks.disc > 0) {
    drawMark(fb, GAS_DISC_BRUSH.far, dimmed(at, marks.disc * share), false, time)
  }
}

export function drawMarksOver(fb: Framebuffer, at: MarkPlace, marks: Readonly<StarMarks> | undefined, realTime: number): void {
  const share = marks === undefined ? 0 : shownAt(at.r)
  if (marks === undefined || share === 0) {
    return
  }
  const time = starTime(realTime)
  if (marks.disc > 0) {
    drawMark(fb, GAS_DISC_BRUSH.near, dimmed(at, marks.disc * share), true, time)
  }
  if (marks.dust > 0) {
    drawMark(fb, DUST_BRUSH, dimmed(at, marks.dust * share), null, time)
  }
}

/* The share of a star's light that gets past the dust before it. */
export function litThrough(id: number, marks: Readonly<StarMarks> | undefined, realTime: number): number {
  return marks === undefined || marks.dust === 0 ? 1 : 1 - dustDim(id, marks.dust, starTime(realTime))
}
