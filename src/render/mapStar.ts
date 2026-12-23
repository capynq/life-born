import { ACCRETION } from '../config'
import { Kind } from '../sim/bodies'
import { DAY_S, rotationNow, starTempK } from '../systems/spin'
import { companionRadius, livingIsB, type PairDisplay } from '../systems/pairDisplay'
import { spotCoverOf } from './closeStarLook'
import { lodGrow } from './closeup'
import type { Framebuffer } from './framebuffer'
import { drawPairDot, drawPairSuns } from './pairs'
import { SYSTEM_PAIR_MIN_ALPHA } from './sceneMath'
import { drawRogue, lostKindOf } from './smallBodies'
import { BOOK_MAX, DRESSED_FROM_PX, HALO_TABLE_PX, RAYS_ZOOM, SPOTS_FROM, SPOTS_READ_S } from './star.constants'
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

const dress: StarDress = { spotted: 0, gathered: 1, rays: 1 }

export function drawMapStar(fb: Framebuffer, view: BodyView, i: number, s: MapStar): void {
  const { pair, id, sx, sy, dim, realTime, systemAlpha } = s
  const grow = lodGrow(s.zoom)
  const reach = HALO_TABLE_PX * grow + (pair === null ? 0 : (pair.regime === 'close' ? pair.sep : companionRadius(pair)) * s.zoom)
  if (sx < -reach || sy < -reach || sx > fb.width + reach || sy > fb.height + reach) {
    return
  }
  const discs = starDiscs(view, i, s.zoom, s.seed, pair)
  if (pair === null && discs.giant) {
    drawGiant(fb, sx, sy, discs.a, realTime, id, dim, grow)
    return
  }
  const mass = pair === null ? (view.mass?.[i] ?? ACCRETION.starMass) : pair.mA
  const age = view.age?.[i]
  dress.gathered = age === undefined ? 1 : gatheredOf(age)
  dress.rays = Math.min(1, Math.max(0, Math.log(s.zoom / RAYS_ZOOM[0]) / RAYS_SPAN))
  dress.spotted = discs.a >= DRESSED_FROM_PX && dress.gathered >= 1 && !(discs.giant || (pair !== null && livingIsB(pair))) ? spotsOf(view, i, id, mass) : 0
  if (pair !== null) {
    if (systemAlpha >= SYSTEM_PAIR_MIN_ALPHA) {
      drawPairSuns(fb, sx, sy, s.zoom, pair, discs, dress, realTime, id, s.systemTime, dim, grow)
    } else {
      drawPairDot(fb, sx, sy, s.zoom, pair, discs, dress, realTime, id, s.systemTime, systemAlpha / SYSTEM_PAIR_MIN_ALPHA, dim, dim * s.haloDim, s.lift)
    }
    return
  }
  drawStar(fb, sx, sy, discs.a, mass, realTime, id, dim, mass, grow, dim * s.haloDim, s.lift, 1, dress)
  if (dress.gathered < 1 && discs.a >= DRESSED_FROM_PX) {
    /* In the system view the ring its worlds form in is drawn itself. */
    blit(fb, sx, sy, youngDisc(id), dim * (1 - dress.gathered) * (1 - Math.min(1, systemAlpha / SYSTEM_PAIR_MIN_ALPHA)))
  }
}

/* A planet thrown out of its system, on its own in the dark. */
export function drawLostWorld(fb: Framebuffer, view: BodyView, i: number, id: number, sx: number, sy: number, zoom: number, worldSeed: number, light: { x: number; y: number }): void {
  drawRogue(fb, sx, sy, lostKindOf(view, i, id, worldSeed), lodGrow(zoom), light)
}
