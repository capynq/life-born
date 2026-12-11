import type { Region } from '../../engine/region'

/* A seam for the worlds feature (LB-132 slice A): the hosts whose worlds' climate or impact traits just changed (a hand climate step, a wet or bare flip), so a world standing on one reads its land again at once and not at its next poll. The worlds feature turns it on; until then nothing is kept. Not state: a mark is made and taken inside one step. */
const marks = new WeakMap<Region, Set<number>>()
const EMPTY: ReadonlySet<number> = new Set()

export function watchLandMoves(region: Region): void {
  if (!marks.has(region)) {
    marks.set(region, new Set())
  }
}

export function noteLandMoved(region: Region, hostId: number): void {
  marks.get(region)?.add(hostId)
}

/* The marked hosts, once; the set is emptied. */
export function takeLandMoved(region: Region): ReadonlySet<number> {
  const set = marks.get(region)
  if (set === undefined || set.size === 0) {
    return EMPTY
  }
  const out = new Set(set)
  set.clear()
  return out
}
