import { nearestHalo, type HaloHint } from './haloRows'
import type { Summary } from './cluster'
import type { Shape } from './morphology'
import { INHERIT_SHARE, RUN_INTERVAL_MS, RUN_SIM_STEP_S, RUN_WALL_FLOOR_MS, type Galaxy } from './trackerTypes'

export function shouldRunTracker(
  wallNow: number,
  lastWall: number,
  simNow: number,
  lastSim: number,
  simStep: number = RUN_SIM_STEP_S,
): boolean {
  if (simNow < lastSim) {
    return true
  }
  const wall = wallNow - lastWall
  if (wall >= RUN_INTERVAL_MS) {
    return true
  }
  return wall >= RUN_WALL_FLOOR_MS && simNow - lastSim >= simStep
}

export interface Candidate {
  ids: number[]
  members: Set<number>
  summary: Summary
  shape: Shape
  oldest: number
  young: number
}

export function haloKey(uid: number): number {
  return -1 - uid
}

export interface HeldJoin {
  winnerUid: number
  into: string
  absorbed: Galaxy
  major: boolean
  quietSince: number
  quietRun: number
}

export function overlapOf(ids: readonly number[], members: ReadonlySet<number>): number {
  let shared = 0
  for (const id of ids) {
    if (members.has(id)) {
      shared++
    }
  }
  return shared
}

export function overlapMatrix(candidates: readonly (readonly number[])[], previous: readonly ReadonlySet<number>[]): number[][] {
  const owner = new Map<number, number>()
  previous.forEach((members, pi) => {
    for (const id of members) {
      owner.set(id, pi)
    }
  })
  return candidates.map((ids) => {
    const row = previous.map(() => 0)
    for (const id of ids) {
      const pi = owner.get(id)
      if (pi !== undefined) {
        row[pi]++
      }
    }
    return row
  })
}

export function haloOwners(candidates: readonly Candidate[], halos: readonly HaloHint[]): Map<number, number> {
  const owners = new Map<number, number>()
  if (halos.length === 0) {
    return owners
  }
  candidates.forEach((c, ci) => {
    const hint = nearestHalo(c.summary.cx, c.summary.cy, halos)
    if (hint === undefined) {
      return
    }
    const best = owners.get(hint.uid)
    if (best === undefined || c.ids.length > candidates[best].ids.length) {
      owners.set(hint.uid, ci)
    }
  })
  return owners
}

export function successorOf(gone: Galaxy, galaxies: readonly Galaxy[]): Galaxy | undefined {
  const ids = [...gone.members]
  let best: Galaxy | undefined
  let bestShared = 0
  for (const g of galaxies) {
    const shared = overlapOf(ids, g.members)
    if (shared > bestShared) {
      best = g
      bestShared = shared
    }
  }
  return best !== undefined && bestShared >= INHERIT_SHARE * gone.count ? best : undefined
}
