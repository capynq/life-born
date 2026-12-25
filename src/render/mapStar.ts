import { ACCRETION } from '../config'
import { Kind } from '../sim/bodies'
import { DAY_S, rotationNow, starTempK } from '../systems/spin'
import { livingIsB, type PairDisplay } from '../systems/pairDisplay'
import { drawnShapeOf, farthestOf } from '../systems/pairOrbit'
import { spotCoverOf } from './closeStarLook'
import { lodGrow } from './closeup'
import type { Framebuffer } from './framebuffer'
import { drawPairStars } from './pairDraw'
import { newPairNow, pairOpenAt, pairStarsOf, placePair } from './pairNow'
import { COMPANION_SALT, drawPairDot } from './pairs'
import { SYSTEM_PAIR_MIN_ALPHA } from './sceneMath'
import { drawRogue, lostKindOf, lostWorldPx } from './smallBodies'
import { BOOK_MAX, DRESSED_FROM_PX, HALO_TABLE_PX, RAYS_ZOOM, SPOTS_FROM, SPOTS_READ_S } from './star.constants'
import { starMarks, type StarMarks } from './rare/markBook'
import { openAt } from './rare/markPlace'
import { drawMarksOver, drawMarksUnder, drawSoot, litThrough, marksReach, placeAt } from './rare/starMarks'
import { starDiscs } from './starDisc'
import { gatheredOf } from './starSize'
import { blit } from './starSprite'
import { drawGiant, drawStar, type StarDress } from './stars'
import type { BodyView } from './view'
import { youngDisc } from './youngDisc'

const RAYS_SPAN = Math.log(RAYS_ZOOM[1] / RAYS_ZOOM[0])

/* One star of the map or the system view as the scene asks for it. */
export interface MapStar {
  seed: number
  id: number
  sx: number
  sy: number
  zoom: number
  pair: PairDisplay | null
  dim: number
  haloDim: number
  lift: number
  realTime: number
  systemTime: number
  systemAlpha: number
}

interface SpotReading {
  rot: number
  rotAge: number
  mass: number
  age: number
  spots: number
}

const readings = new Map<number, SpotReading>()

/* The size of a star's spots, 0 to 2, by the same cover its close-up shows. It is read again when the star's turning is noted anew or it has aged by SPOTS_READ_S. */
export function spotsOf(view: BodyView, i: number, id: number, mass: number): number {
  if (view.rot === undefined || view.rotAge === undefined) {
    return 0
  }
  const rot = view.rot[i]
  const rotAge = view.rotAge[i]
  const age = view.age?.[i] ?? 0
  const had = readings.get(id)
  if (had !== undefined && had.rot === rot && had.rotAge === rotAge && had.mass === mass && age >= had.age && age < had.age + SPOTS_READ_S) {
    return had.spots
  }
  const { omega } = rotationNow(Kind.Star, mass, age, view.life?.[i] ?? 0, rot, rotAge)
  const cover = omega === 0 ? 0 : spotCoverOf(starTempK(mass), (2 * Math.PI) / Math.abs(omega) / DAY_S)
  const spots = cover > SPOTS_FROM[1] ? 2 : cover > SPOTS_FROM[0] ? 1 : 0
  if (had === undefined && readings.size >= BOOK_MAX) {
    readings.clear()
  }
  readings.set(id, { rot, rotAge, mass, age, spots })
  return spots
}

const reachOf = (marks: Readonly<StarMarks> | undefined): number => (marks === undefined ? 0 : marksReach(marks))

const dress: StarDress = { spotted: 0, gathered: 1, rays: 1 }

export function drawMapStar(fb: Framebuffer, view: BodyView, i: number, s: MapStar): void {
  const { pair, id, sx, sy, dim, realTime, systemAlpha } = s
  const grow = lodGrow(s.zoom)
  const held = pair === null ? undefined : view.pairs?.of(id)
  /* A pair the book leaves out is one dot, or out of sight. */
  const path = held !== undefined ? held.motion.shape : pair !== null && view.pairs === undefined ? drawnShapeOf(pair) : null
  const marks = starMarks.of(id)
  const marksB = pair === null ? undefined : starMarks.of(id ^ COMPANION_SALT)
  const outX = Math.max(-sx, sx - fb.width)
  const outY = Math.max(-sy, sy - fb.height)
  const out = Math.max(outX, outY) - (path === null ? 0 : farthestOf(path) * s.zoom)
  if (out > HALO_TABLE_PX * grow && marks === undefined && marksB === undefined) {
    return
  }
  const discs = starDiscs(view, i, s.zoom, s.seed, pair)
  if (out > Math.max(HALO_TABLE_PX, reachOf(marks) * discs.a, reachOf(marksB) * discs.b) * grow) {
    return
  }
  const open = openAt(s.zoom)
  if (pair === null && discs.giant) {
    drawSoot(fb, placeAt(sx, sy, discs.a * grow, id, dim, open), marks, realTime)
    drawMarksUnder(fb, placeAt(sx, sy, discs.a * grow, id, dim, open), marks, 0, true, realTime)
    drawGiant(fb, sx, sy, discs.a, realTime, id, dim, grow, litThrough(id, marks, realTime), marks)
    drawMarksOver(fb, placeAt(sx, sy, discs.a * grow, id, dim, open), marks, realTime)
    return
  }
  const mass = pair === null ? (view.mass?.[i] ?? ACCRETION.starMass) : pair.mA
  const age = view.age?.[i]
  dress.gathered = age === undefined ? 1 : gatheredOf(age)
  dress.rays = Math.min(1, Math.max(0, Math.log(s.zoom / RAYS_ZOOM[0]) / RAYS_SPAN))
  dress.spotted = discs.a >= DRESSED_FROM_PX && dress.gathered >= 1 && !(discs.giant || (pair !== null && livingIsB(pair))) ? spotsOf(view, i, id, mass) : 0
  dress.marks = marks
  if (pair !== null) {
    if (discs.b > 0) {
      const now = held ?? newPairNow(id, pair, s.systemTime, pairOpenAt(s.zoom) > 0)
      placePair(now, view, i, s.zoom, s.seed)
      const { motion, places } = now
      drawPairStars(fb, { id, pair: now.pair, motion, places, discs: now.discs, cx: sx - places.cx * s.zoom, cy: sy - places.cy * s.zoom, ppw: s.zoom, stars: pairStarsOf(view, i, now.pair), realTime, dim, dress })
    } else {
      drawPairDot(fb, sx, sy, pair, discs, realTime, id, dim, dim * s.haloDim, s.lift)
    }
    return
  }
  drawMarksUnder(fb, placeAt(sx, sy, discs.a * grow, id, dim, open), marks, mass, false, realTime)
  drawStar(fb, sx, sy, discs.a, mass, realTime, id, dim, mass, grow, dim * s.haloDim * litThrough(id, marks, realTime), s.lift, 1, dress)
  drawMarksOver(fb, placeAt(sx, sy, discs.a * grow, id, dim, open), marks, realTime)
  if (dress.gathered < 1 && discs.a >= DRESSED_FROM_PX) {
    /* In the system view the ring its worlds form in is drawn itself. */
    blit(fb, sx, sy, youngDisc(id), dim * (1 - dress.gathered) * (1 - Math.min(1, systemAlpha / SYSTEM_PAIR_MIN_ALPHA)))
  }
}

/* A planet thrown out of its system, on its own in the dark. */
export function drawLostWorld(fb: Framebuffer, view: BodyView, i: number, id: number, sx: number, sy: number, zoom: number, worldSeed: number, light: { x: number; y: number }): void {
  drawRogue(fb, sx, sy, lostKindOf(view, i, id, worldSeed), lostWorldPx(view, i, id, worldSeed, zoom), light)
}
