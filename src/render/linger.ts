import { hash32 } from '../sim/rng'
import { clamp01, smoothstep } from './bangFx'
import {
  AS_BACKDROP,
  AS_MARK,
  BACKDROP_PART,
  BACKDROP_PX,
  FLOOR_PX,
  GALAXY_CAP,
  GALAXY_PART,
  KEEP_EDGE,
  LIFE,
  LIFE_SALT,
  LIFE_WALL_S,
  MARK_PX,
  ON_MAP,
  SETTLE,
  SETTLE_INSIDE,
  SIZE_SALT,
  THIN_FROM,
  TINY_PX,
  TOTAL_CAP,
  type SettledLook,
} from './linger.constants'

export interface Linger {
  /* How long the cloud stands, in the sim's seconds since the death. */
  lifeS: number
  floorPx: number
}

const UINT32 = 4294967296

/* A cloud's life and size on the map, from its star's seed alone. */
export function lingerOf(seed: number): Linger {
  const u = hash32(seed, LIFE_SALT) / UINT32
  const size = hash32(seed, SIZE_SALT) / UINT32
  if (u < LIFE.largeShare) {
    return { lifeS: LIFE.largeFrom + (LIFE.largeSpan * u) / LIFE.largeShare, floorPx: FLOOR_PX.largeFrom + FLOOR_PX.largeSpan * size }
  }
  return { lifeS: LIFE.from + (LIFE.span * (u - LIFE.largeShare)) / (1 - LIFE.largeShare), floorPx: FLOOR_PX.from + FLOOR_PX.span * size }
}

/* How much older a cloud gets: as the sim does, but never so fast that its life takes less than LIFE_WALL_S to watch. */
export function ageStep(simS: number, wallS: number, lifeS: number): number {
  return Math.max(0, Math.min(simS, (lifeS * wallS) / LIFE_WALL_S))
}

/* 0 while the shell is lively, 1 once it has settled; `outgrown` is how far it has swept past the view. */
export function settledShare(livelyAge: number, outgrown = 0): number {
  return Math.max(smoothstep(SETTLE[0], SETTLE[1], livelyAge), outgrown * smoothstep(SETTLE_INSIDE[0], SETTLE_INSIDE[1], livelyAge))
}

/* The cloud's half span in art pixels: its real size, held between the size its shape can be read at and the size that stands round its star inside the view. */
export function heldRadius(realPx: number, settled: number, floorPx: number, galaxyPx: number, halfDiagonal: number): number {
  const floor = Math.min(floorPx, GALAXY_PART * galaxyPx)
  const grown = realPx < floor ? realPx + (floor - realPx) * settled : realPx
  return Math.min(grown, BACKDROP_PART * halfDiagonal)
}

/* How far a settled cloud shows for its size: one too small to read as a shape is not drawn as a speck. */
export function readShare(radiusPx: number): number {
  return smoothstep(TINY_PX[0], TINY_PX[1], radiusPx)
}

const mixed = (a: SettledLook, b: SettledLook, t: number): SettledLook => ({ tone: a.tone + (b.tone - a.tone) * t, worn: a.worn + (b.worn - a.worn) * t, body: a.body + (b.body - a.body) * t })

/* From a small mark that must read as a shape, over a cloud on the map, to the quiet backdrop round a star. */
export function settledLook(radiusPx: number): SettledLook {
  const near = smoothstep(MARK_PX[0], MARK_PX[1], radiusPx)
  return near < 1 ? mixed(AS_MARK, ON_MAP, near) : mixed(ON_MAP, AS_BACKDROP, smoothstep(BACKDROP_PX[0], BACKDROP_PX[1], radiusPx))
}

/* What is left of a cloud at a share of its life, 1 down to 0. */
export function leftAt(lived: number): number {
  return 1 - clamp01((lived - THIN_FROM) / (1 - THIN_FROM))
}

interface Contender {
  lived: number
  home: number
  id: number
  standing: boolean
}

/* Which clouds stand: the freshest, at most GALAXY_CAP in one galaxy and TOTAL_CAP in all. `home` is -1 for a cloud in no known galaxy. */
export function chooseStanding(clouds: readonly Contender[]): Set<number> {
  const rank = (c: Contender): number => c.lived - (c.standing ? KEEP_EDGE : 0)
  const order = clouds.map((_, i) => i).sort((a, b) => rank(clouds[a]) - rank(clouds[b]) || clouds[a].id - clouds[b].id)
  const perHome = new Map<number, number>()
  const chosen = new Set<number>()
  for (const i of order) {
    const { home } = clouds[i]
    const taken = perHome.get(home) ?? 0
    if (chosen.size >= TOTAL_CAP) {
      break
    }
    if (home >= 0 && taken >= GALAXY_CAP) {
      continue
    }
    perHome.set(home, taken + 1)
    chosen.add(i)
  }
  return chosen
}
