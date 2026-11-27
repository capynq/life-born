import { hash32 } from '../../sim/rng'
import { ERA, PURPOSE } from '../../systems/world/config'
import { districtKind } from './districtKind'
import { KIND } from './kinds'
import { DISTRICT } from './layers'
import { FAMILY } from './types'

/* The building grammar (design 5.5): grammar(family, era, district, lot seed) gives a kind of building, its footprint, height and window rhythm. The kinds are each family's vocabulary from camps to megastructures (design 5.1); purposes add their own in their district (landmarks.ts). Heights follow design 5.2: era max x gravity x (0.6 + 0.6 x closeness to the centre) x a lot draw. */
export { KIND } from './kinds'

export interface Spec {
  kind: number
  x: number
  y: number
  w: number
  d: number
  h: number
  era: number
  seed: number
  /* Window rhythm on the front wall, and the share lit at night. */
  sx: number
  sy: number
  lit: number
  /* Seconds of animation (smoke, glints). */
  time: number
}

/* Max height per era at normal gravity (design 5.2), in pixels. */
export const ERA_HEIGHT: readonly (readonly [number, number])[] = [
  [1, 2],
  [2, 3],
  [3, 6],
  [4, 7],
  [6, 12],
  [10, 18],
  [16, 28],
  [24, 40],
]

/* The share of windows lit at night by era: fires and a few lamps early, most windows late. */
export const LIT_SHARE = [0, 0.18, 0.25, 0.32, 0.45, 0.55, 0.62, 0.68]

/* Early eras: one vocabulary per family and era, with a keyed variant. */
function earlyKind(family: number, era: number, u: number): number {
  switch (family) {
    case FAMILY.sandcourt:
      return [KIND.tent, KIND.court, u < 0.18 ? KIND.windtower : u < 0.6 ? KIND.domehouse : KIND.court, u < 0.22 ? KIND.windtower : KIND.domehouse][era]
    case FAMILY.frostholm:
      return [KIND.turf, KIND.stave, u < 0.5 ? KIND.burgh : KIND.stave, KIND.burgh][era]
    case FAMILY.tidewright:
      return [KIND.stilt, u < 0.5 ? KIND.raft : KIND.stilt, KIND.house, KIND.townhouse][era]
    default:
      return [KIND.hut, u < 0.7 ? KIND.longhouse : KIND.hut, KIND.house, KIND.townhouse][era]
  }
}

/* From the industrial age a lot is tall, middling or low by its closeness to the centre (a skyline that peaks downtown, low-rise and parks at the edge). Rows: tall, mid, low per era E4 to E7. */
const LATE: Record<number, readonly (readonly [number, number, number])[]> = {
  [FAMILY.riverstone]: [
    [KIND.tenement, KIND.row, KIND.row],
    [KIND.tower, KIND.midrise, KIND.lowrise],
    [KIND.arcology, KIND.lowrise, KIND.park],
    [KIND.spire, KIND.sprawl, KIND.park],
  ],
  [FAMILY.sandcourt]: [
    [KIND.stack, KIND.court, KIND.court],
    [KIND.tower, KIND.canopy, KIND.court],
    [KIND.arcology, KIND.canopy, KIND.park],
    [KIND.spire, KIND.canopy, KIND.mirror],
  ],
  [FAMILY.frostholm]: [
    [KIND.stack, KIND.tenement, KIND.burgh],
    [KIND.midrise, KIND.dome, KIND.dome],
    [KIND.arcology, KIND.dome, KIND.park],
    [KIND.spire, KIND.sprawl, KIND.dome],
  ],
  [FAMILY.tidewright]: [
    [KIND.tenement, KIND.warehouse, KIND.house],
    [KIND.tower, KIND.platform, KIND.platform],
    [KIND.arcology, KIND.platform, KIND.raft],
    [KIND.spire, KIND.sprawl, KIND.platform],
  ],
}

export const TIER = { tall: 0, mid: 1, low: 2 } as const

function tierOf(u: number, c: number, era: number): number {
  const tall = Math.min(0.8, (era >= ERA.mega ? 0.03 : 0.05) + 0.6 * c * c)
  return u < tall ? TIER.tall : u < tall + 0.45 * (1 - c * 0.5) ? TIER.mid : TIER.low
}

function lateKind(family: number, era: number, tier: number, gravity: number, u: number): number {
  const kind = LATE[family][era - ERA.industrial][tier]
  if (gravity < 0.8 && (kind === KIND.spire || kind === KIND.tower || kind === KIND.arcology)) {
    return KIND.stepped
  }
  if (gravity > 1.2 && era >= ERA.space && tier !== TIER.low && u < 0.6) {
    return KIND.spire
  }
  return kind
}

/* The footprint inside its 6 x 4 lot: early buildings are small and set loosely (organic lanes), later ones fill the lot (a grid of streets). Heavy worlds build broad, light worlds thin. */
function footprint(kind: number, era: number, gravity: number, u: number, v: number): [number, number, number, number] {
  if (era <= ERA.earlyModern) {
    const w = kind === KIND.longhouse ? 5 : kind === KIND.court || kind === KIND.burgh ? 5 : kind === KIND.hut || kind === KIND.tent || kind === KIND.turf ? 3 : 4
    const d = kind === KIND.court ? 4 : kind === KIND.hut || kind === KIND.tent || kind === KIND.turf ? 2 : 3
    return [Math.floor(u * (7 - w)), Math.floor(v * (5 - d)), Math.min(6, w), Math.min(4, d)]
  }
  if (kind === KIND.spire || kind === KIND.tower) {
    const w = gravity > 1.2 ? 3 : gravity < 0.8 ? 6 : 4
    return [Math.floor((6 - w) / 2), 0, w, gravity < 0.8 ? 4 : 3]
  }
  if (kind === KIND.midrise || kind === KIND.lowrise || kind === KIND.tenement || kind === KIND.row) {
    const w = gravity < 0.8 ? 6 : 5
    return [Math.floor(u * (7 - w)), Math.floor(v * 2), w, 3]
  }
  return [0, 0, 6, 4]
}

export function specOf(family: number, era: number, district: number, purpose: number, lotSeed: number, x: number, y: number, closeness: number, gravity: number): Spec {
  const u = (hash32(lotSeed, 1) >>> 8) / 16777216
  const v = (hash32(lotSeed, 2) >>> 8) / 16777216
  const q = (hash32(lotSeed, 3) >>> 8) / 16777216
  const c = district === DISTRICT.core ? Math.max(0.85, closeness) : closeness
  const tier = era >= ERA.industrial ? tierOf(u, c, era) : TIER.mid
  let kind = era >= ERA.industrial ? lateKind(family, era, tier, gravity, v) : earlyKind(family, era, u)
  if (era === ERA.industrial && (district === DISTRICT.purpose || u > 0.9) && family !== FAMILY.tidewright) {
    kind = KIND.factory
  }
  const own = district === DISTRICT.purpose || (district === DISTRICT.core && purpose === PURPOSE.capital && era >= ERA.kingdoms) ? districtKind(purpose, era, q) : -1
  if (own >= 0) {
    kind = own
  }
  const [fx, fy, w, d] = footprint(kind, era, gravity, v, q)
  const [lo, hi] = ERA_HEIGHT[era]
  const dense = purpose === PURPOSE.capital ? 1.15 : purpose === PURPOSE.farming ? 0.8 : 1
  const scale = era < ERA.industrial ? (0.6 + 0.6 * closeness) * (0.5 + 0.5 * q) : tier === TIER.tall ? 0.7 + 0.3 * q : 0
  let h = tier === TIER.mid && era >= ERA.industrial ? (era - 1 + 3 * q) * gravity : hi * gravity * scale * dense
  if (kind === KIND.spire) {
    h *= 1.2
  } else if (kind === KIND.dome || kind === KIND.canopy || kind === KIND.platform || kind === KIND.warehouse || kind === KIND.factory || kind >= KIND.shed) {
    h *= kind === KIND.civic ? 0.8 : kind === KIND.greenhouse && era >= ERA.space ? 1 : 0.45
  } else if (kind === KIND.stepped) {
    h *= 0.75
  }
  const floor = era < ERA.industrial || tier === TIER.tall ? lo * Math.min(1, gravity) : tier === TIER.mid ? 3 : 2
  h = Math.max(Math.round(floor), Math.round(h))
  if (era >= ERA.mega && kind === KIND.spire) {
    h = Math.min(48, h)
  }
  return { kind, x: x + fx, y: y + fy, w, d, h, era, seed: lotSeed, sx: era >= ERA.space ? 1 : 2, sy: era >= ERA.industrial ? 2 : 3, lit: LIT_SHARE[era], time: 0 }
}
