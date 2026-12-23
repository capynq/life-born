import { hash32 } from '../sim/rng'
import { clamp01, smoothstep } from './bangFx'
import {
  AS_MARK,
  FROM_INSIDE,
  GALAXY_CAP,
  INSIDE,
  KEEP_EDGE,
  LIFE,
  LIFE_SALT,
  LIFE_WALL_S,
  MARK_PX,
  ON_MAP,
  SETTLE,
  SETTLE_INSIDE,
  THIN_FROM,
  TINY_PX,
  TOTAL_CAP,
  type SettledLook,
} from './linger.constants'

const UINT32 = 4294967296

/* How long a star's cloud stands, in the sim's seconds since the death, from its seed alone. */
export function lifeOf(seed: number): number {
  const u = hash32(seed, LIFE_SALT) / UINT32
  if (u < LIFE.largeShare) {
    return LIFE.largeFrom + (LIFE.largeSpan * u) / LIFE.largeShare
  }
  return LIFE.from + (LIFE.span * (u - LIFE.largeShare)) / (1 - LIFE.largeShare)
}

/* How much older a cloud gets: as the sim does, but never so fast that its life takes less than LIFE_WALL_S to watch. */
export function ageStep(simS: number, wallS: number, lifeS: number): number {
  return Math.max(0, Math.min(simS, (lifeS * wallS) / LIFE_WALL_S))
}

/* 0 while the shell is lively, 1 once it has settled; `outgrown` is how far it has swept past the view. */
export function settledShare(livelyAge: number, outgrown = 0): number {
  return Math.max(smoothstep(SETTLE[0], SETTLE[1], livelyAge), outgrown * smoothstep(SETTLE_INSIDE[0], SETTLE_INSIDE[1], livelyAge))
}

/* How far a settled cloud shows for its size: one too small to read as a shape is not drawn as a speck. */
export function readShare(radiusPx: number): number {
  return smoothstep(TINY_PX[0], TINY_PX[1], radiusPx)
}

const mixed = (a: SettledLook, b: SettledLook, t: number): SettledLook => ({ tone: a.tone + (b.tone - a.tone) * t, worn: a.worn + (b.worn - a.worn) * t, body: a.body + (b.body - a.body) * t })

/* From a small mark that must read as a shape, over a cloud on the map, to the faint gas round a view that is inside it. */
export function settledLook(radiusPx: number, halfDiagonal: number): SettledLook {
  const near = smoothstep(MARK_PX[0], MARK_PX[1], radiusPx)
  return near < 1 ? mixed(AS_MARK, ON_MAP, near) : mixed(ON_MAP, FROM_INSIDE, smoothstep(INSIDE[0], INSIDE[1], radiusPx / halfDiagonal))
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
