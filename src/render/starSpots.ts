import { hash32 } from '../sim/rng'
import { BRIGHT_TO, COVER_STEPS, isSwollen, FOLLOWER, GOLDEN, GROUPS, GROUPS_MOST, MAP_H, MAP_W, MARK_BRIGHT, MARK_INKS, SPOT_EDGE, STAR_KINDS, STAR_SALT, THIRD } from './closeStar.constants'
import type { StarSurfaceLook } from './closeStarLook'

/* Where a star has its spot groups: a leading spot, a smaller one behind it and sometimes a third between. The same groups carry its arches of gas (starArches.ts). A star with more spots has more and larger groups; the ones it had stay where they were. */

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296

export interface SpotGroup {
  lat: number
  lon: number
  r: number
}

export interface Spot extends SpotGroup {
  /* The turn of its ragged edge. */
  turn: number
}

const part = (seed: number, salt: number): number => hash32(seed, salt) * UNIT

export function groupsOf(look: Pick<StarSurfaceLook, 'kind' | 'spots' | 'seed'>): SpotGroup[] {
  const { kind, spots, seed } = look
  if (STAR_KINDS[kind].arch === null) {
    return []
  }
  const share = spots / COVER_STEPS
  const count = isSwollen(kind) ? GROUPS.giant : Math.min(GROUPS_MOST, GROUPS.least + Math.round(share * share * (GROUPS_MOST - GROUPS.least)))
  return Array.from({ length: count }, (_, i) => {
    const [from, span] = i < GROUPS.nearCount ? GROUPS.near : GROUPS.far
    return {
      lat: (i % 2 === 1 ? -1 : 1) * (from + span * part(seed, STAR_SALT.lat + i)),
      lon: ((i * GOLDEN + part(seed, STAR_SALT.lon)) % 1) * TAU,
      r: (GROUPS.size + GROUPS.vary * part(seed, STAR_SALT.size + i)) * (1 + GROUPS.swell * share * share),
    }
  })
}

export function spotsOfLook(look: Pick<StarSurfaceLook, 'kind' | 'spots' | 'seed'>): Spot[] {
  if (look.spots === 0 || STAR_KINDS[look.kind].spot === null) {
    return []
  }
  return groupsOf(look).flatMap(({ lat, lon, r }, i) => {
    const along = r / Math.cos(lat)
    const pair = [
      { lat, lon, r, turn: i },
      { lat: lat * FOLLOWER.lat, lon: lon + along * FOLLOWER.apart, r: r * FOLLOWER.size, turn: i + FOLLOWER.turn },
    ]
    return part(look.seed, STAR_SALT.third + i) > THIRD.without ? [...pair, { lat: lat * THIRD.lat, lon: lon + along * THIRD.apart, r: r * THIRD.size, turn: i + THIRD.turn }] : pair
  })
}

/* The mark a spot leaves at a place: 1 its core, 2 and 3 the ring round it, more for the bright ground beyond, 0 none. */
export function markOf(spot: Spot, lat: number, lon: number): number {
  const east = Math.sin(lon - spot.lon) * Math.cos(lat)
  const d = Math.acos(Math.min(1, Math.sin(lat) * Math.sin(spot.lat) + Math.cos(lat) * Math.cos(spot.lat) * Math.cos(lon - spot.lon)))
  if (d > BRIGHT_TO * SPOT_EDGE.slack * spot.r) {
    return 0
  }
  const a = Math.atan2(lat - spot.lat, east)
  const e = d / (spot.r * (1 + SPOT_EDGE.slow * Math.sin(2 * a + spot.turn) + SPOT_EDGE.quick * Math.sin(5 * a + spot.turn * SPOT_EDGE.quickTurn)))
  if (e < SPOT_EDGE.core) {
    return 1
  }
  if (e < 1) {
    return e < SPOT_EDGE.ring || Math.sin(a * SPOT_EDGE.teeth + spot.turn) > SPOT_EDGE.cut ? 2 : 3
  }
  const bright = Math.round(MARK_BRIGHT * (1 - (e - 1) / (BRIGHT_TO - 1)))
  return bright > 0 ? MARK_INKS + bright : 0
}

/* Of two marks at one place: a spot over bright ground, the darker spot, the brighter ground. */
export function overMark(a: number, b: number): number {
  if (a === 0 || b === 0) {
    return a + b
  }
  return a <= MARK_INKS || b <= MARK_INKS ? Math.min(a, b) : Math.max(a, b)
}

/* `w` and `h`: the size of the sheet, the close-up's own unless told. */
export function paintSpot(marks: Uint8Array, spot: Spot, w: number = MAP_W, h: number = MAP_H): void {
  const reach = BRIGHT_TO * SPOT_EDGE.slack * spot.r
  const y0 = Math.max(0, Math.floor(((spot.lat - reach) / Math.PI + 0.5) * h))
  const y1 = Math.min(h - 1, Math.ceil(((spot.lat + reach) / Math.PI + 0.5) * h))
  const middle = Math.round((spot.lon / TAU) * w)
  for (let y = y0; y <= y1; y++) {
    const lat = ((y + 0.5) / h - 0.5) * Math.PI
    const span = Math.min(w / 2 - 1, Math.ceil((reach / Math.max(SPOT_EDGE.poleLeast, Math.cos(lat)) / TAU) * w))
    for (let q = -span; q <= span; q++) {
      const x = (middle + q) & (w - 1)
      const o = y * w + x
      marks[o] = overMark(marks[o], markOf(spot, lat, ((x + 0.5) / w) * TAU))
    }
  }
}
