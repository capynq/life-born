import { WORLD } from '../systems/world/config'
import type { War } from '../systems/world/types'
import type { WorldMap } from './worldMap'
import { siteOf } from './worldSite'

/* What a war on the watched home world shows (LB-133), pure functions of the map the page built from the sim's rows. A war's place is the front region the sim says it is fought over now (`fought`); with none (-1), the region it last took (`push`) or, before it has taken one, the middle of the two sides' front. */
export interface WarMark {
  a: number
  b: number
  /* The two sides in order: the one that opened the war, and the other (a, b when the war names no attacker). */
  sides: [number, number]
  /* The region the war is fought over and the cell its mark stands on (battleCell, on the edge with the enemy); `fought` when the sim names it as the region fought over now, else it is the page's own guess. */
  region: number
  cell: number
  fought: boolean
  /* 0 newest: from BRIGHT_WARS on, dim. */
  rank: number
  /* 1 while the war is fought, down to 0 as its mark fades. */
  alpha: number
}

export interface WarLook {
  marks: WarMark[]
  /* Moves whenever what is drawn moves: folded into the globe's sprite key. */
  key: number
}

export const NO_WAR: WarLook = { marks: [], key: 0 }

export function hasWarMarks(look: WarLook | null | undefined): boolean {
  return look !== null && look !== undefined && look.marks.length > 0
}

/* Whether region r of `side` borders `other` by land, or by sea within the era's reach: the sim's front rule (systems/world/wars.ts facesEnemy), read on the page's map. */
function faces(map: WorldMap, r: number, other: number): boolean {
  const { land, owner } = map
  for (let e = land.eStart[r]; e < land.eStart[r + 1]; e++) {
    if (owner[land.eTo[e]] === other) {
      return true
    }
  }
  const sea = WORLD.seaReach[map.era] ?? 0
  for (let e = land.sStart[r]; e < land.sStart[r + 1]; e++) {
    if (land.sDist[e] <= sea && owner[land.sTo[e]] === other) {
      return true
    }
  }
  return false
}

/* The regions on one war's front: each side's regions that face the other. */
export function pairFront(map: WorldMap, a: number, b: number): number[] {
  const out: number[] = []
  for (const r of map.land.habList) {
    const o = map.owner[r]
    if ((o === a && faces(map, r, b)) || (o === b && faces(map, r, a))) {
      out.push(r)
    }
  }
  return out
}

/* A land cell's centre as a unit vector, z to the north. */
export function unitOf(cell: number, cols: number, rows: number, out: number[]): number[] {
  const lon = (((cell % cols) + 0.5) / cols) * Math.PI * 2
  const lat = Math.PI / 2 - ((Math.floor(cell / cols) + 0.5) / rows) * Math.PI
  out[0] = Math.cos(lat) * Math.cos(lon)
  out[1] = Math.cos(lat) * Math.sin(lon)
  out[2] = Math.sin(lat)
  return out
}

/* The sides of a war, the one that opened it first; a, b when its row names none. */
export function warSides(war: Pick<War, 'a' | 'b' | 'attacker'>): [number, number] {
  return war.attacker === war.b ? [war.b, war.a] : [war.a, war.b]
}

/* The region the sim names as fought over now, while one of the two sides still holds it (another war may have taken it since the last pass); -1 for none. */
export function foughtRegion(map: Pick<WorldMap, 'owner'>, war: Pick<War, 'a' | 'b' | 'fought'>): number {
  const r = war.fought ?? -1
  return r >= 0 && r < map.owner.length && (map.owner[r] === war.a || map.owner[r] === war.b) ? r : -1
}

/* Where a war's mark stands: the region it is fought over; with none, the region it last took, else the front region nearest the middle of its front; -1 when the two no longer meet. */
export function warPlace(map: WorldMap, war: Pick<War, 'a' | 'b' | 'push' | 'fought'>): number {
  const fought = foughtRegion(map, war)
  if (fought >= 0) {
    return fought
  }
  if (war.push >= 0 && war.push < map.owner.length) {
    return war.push
  }
  const front = pairFront(map, war.a, war.b)
  const { cols, rows } = map.land
  const v = [0, 0, 0]
  const mean = [0, 0, 0]
  const sites: number[] = []
  for (const r of front) {
    const c = siteOf(map.land, r)
    sites.push(c)
    if (c >= 0) {
      unitOf(c, cols, rows, v)
      mean[0] += v[0]
      mean[1] += v[1]
      mean[2] += v[2]
    }
  }
  let best = -1
  let bestDot = -Infinity
  front.forEach((r, i) => {
    if (sites[i] < 0) {
      return
    }
    unitOf(sites[i], cols, rows, v)
    const dot = v[0] * mean[0] + v[1] * mean[1] + v[2] * mean[2]
    if (dot > bestDot) {
      bestDot = dot
      best = r
    }
  })
  return best
}
