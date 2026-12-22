import { NONE, WORLD } from '../systems/world/config'
import type { War } from '../systems/world/types'
import type { WorldMap } from './worldMap'
import { siteOf } from './worldSite'

/* What a war on the watched home world shows (LB-133), pure functions of the map the page built from the sim's rows. A war's place is the front region the sim says it is fought over now (`fought`); with none (-1), the region it last took (`push`) or, before it has taken one, the middle of the two sides' front; the sweep of a taken region is a pure function of its old owner, its new owner, each cell's arrival rank and the time since the take. */
export interface WarMark {
  a: number
  b: number
  /* The two sides in order: the one that opened the war, and the other (a, b when the war names no attacker). */
  sides: [number, number]
  /* The region the mark stands on and its site cell; `fought` when the sim names it as the region fought over now, else it is the page's own guess. */
  region: number
  cell: number
  fought: boolean
  /* The region the war last took, hatched in the two sides' colours (-1 for none), the side holding it now and the side it was taken from. */
  taken: number
  holder: number
  loser: number
  /* 0 newest: from BRIGHT_WARS on, dim. */
  rank: number
  /* 1 while the war is fought, down to 0 as its mark fades. */
  alpha: number
}

export interface WarSweep {
  region: number
  from: number
  to: number
  cells: Int32Array
  /* Per cell of `cells`: 0 (at the border it was taken across) to 1 (farthest), when the new colour reaches it. */
  rank: Float32Array
  progress: number
}

export interface WarFlash {
  cell: number
  razed: boolean
  on: boolean
}

export interface WarLook {
  marks: WarMark[]
  sweeps: WarSweep[]
  flashes: WarFlash[]
  /* Moves whenever what is drawn moves: folded into the globe's sprite key. */
  key: number
}

export const NO_WAR: WarLook = { marks: [], sweeps: [], flashes: [], key: 0 }

export function hasWarMarks(look: WarLook | null | undefined): boolean {
  return look !== null && look !== undefined && (look.marks.length > 0 || look.sweeps.length > 0 || look.flashes.length > 0)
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

function unitOf(cell: number, cols: number, rows: number, out: number[]): number[] {
  const lon = (((cell % cols) + 0.5) / cols) * Math.PI * 2
  const lat = Math.PI / 2 - ((Math.floor(cell / cols) + 0.5) / rows) * Math.PI
  out[0] = Math.cos(lat) * Math.cos(lon)
  out[1] = Math.cos(lat) * Math.sin(lon)
  out[2] = Math.sin(lat)
  return out
}

/* The sides of a war, the one that opened it first; a, b when its row names none (-1: a world saved before the attacker was kept). */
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

/* The cells of a region the new owner `to` fills, ranked by how far they lie from the border it was taken across (cells beside the land `to` held), or from the region's site when it came by sea. */
export function sweepOf(map: WorldMap, region: number, from: number, to: number): WarSweep {
  const { land, ownerCell } = map
  const { cols, rows } = land
  const list: number[] = []
  for (let c = 0; c < land.cellRegion.length; c++) {
    if (land.cellRegion[c] === region && ownerCell[c] !== NONE) {
      list.push(c)
    }
  }
  const at = new Map<number, number>()
  list.forEach((c, i) => at.set(c, i))
  const dist = new Int32Array(list.length).fill(-1)
  const queue: number[] = []
  const near = (c: number, k: number): number => {
    const col = c % cols
    const row = (c - col) / cols
    if (k === 0) {
      return row * cols + ((col + 1) % cols)
    }
    if (k === 1) {
      return row * cols + ((col + cols - 1) % cols)
    }
    if (k === 2) {
      return row > 0 ? c - cols : -1
    }
    return row < rows - 1 ? c + cols : -1
  }
  list.forEach((c, i) => {
    for (let k = 0; k < 4; k++) {
      const n = near(c, k)
      if (n >= 0 && land.cellRegion[n] !== region && ownerCell[n] === to) {
        dist[i] = 0
        queue.push(i)
        return
      }
    }
  })
  if (queue.length === 0 && list.length > 0) {
    const site = at.get(siteOf(land, region)) ?? 0
    dist[site] = 0
    queue.push(site)
  }
  for (let q = 0; q < queue.length; q++) {
    const c = list[queue[q]]
    for (let k = 0; k < 4; k++) {
      const n = near(c, k)
      const j = n < 0 ? undefined : at.get(n)
      if (j !== undefined && dist[j] < 0) {
        dist[j] = dist[queue[q]] + 1
        queue.push(j)
      }
    }
  }
  let far = 0
  for (const d of dist) {
    far = Math.max(far, d)
  }
  const rank = new Float32Array(list.length)
  dist.forEach((d, i) => (rank[i] = d < 0 ? 1 : (d + 1) / (far + 1)))
  return { region, from, to, cells: Int32Array.from(list), rank, progress: 0 }
}

/* The owner a cell shows `progress` (0 to 1) into a sweep: the new owner once the fill has reached its rank, else the old. */
export function sweepOwner(before: number, after: number, rank: number, progress: number): number {
  return progress >= rank ? after : before
}

/* The owners per cell the globe shows: the map's own, with each running sweep's cells still in their old owner until the fill reaches them. `out` is used only while a sweep runs. */
export function sweptOwners(base: Uint8Array, sweeps: readonly WarSweep[], out: Uint8Array): Uint8Array {
  if (sweeps.length === 0) {
    return base
  }
  out.set(base)
  for (const s of sweeps) {
    for (let i = 0; i < s.cells.length; i++) {
      out[s.cells[i]] = sweepOwner(s.from, s.to, s.rank[i], s.progress)
    }
  }
  return out
}
