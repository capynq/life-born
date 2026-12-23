import { MARK_ROOM } from './watchStripRoom.constants'

/* How many pictograms the watch strip has room for and where they stand (LB-134): the track is narrow at a large UI scale, so the count follows its measured width. */
export interface TrackSize {
  width: number
  scale: number
}

/* How many pictograms a stage block `share` of the track wide holds. */
export function markLimit(track: TrackSize, share: number): number {
  return Math.max(MARK_ROOM.least, Math.floor((track.width * share) / (MARK_ROOM.step * track.scale)))
}

/* At most `limit` of the entries, still in order: the oldest patterns give way first, then the oldest rare beats; the newest entry always stays. */
export function thinEntries<T>(entries: readonly T[], limit: number, rare: (entry: T) => boolean): T[] {
  let over = entries.length - Math.max(1, limit)
  if (over <= 0) {
    return [...entries]
  }
  const dropped = new Set<number>()
  for (const pass of [false, true]) {
    for (let k = 0; k < entries.length - 1 && over > 0; k++) {
      if (!dropped.has(k) && rare(entries[k]) === pass) {
        dropped.add(k)
        over--
      }
    }
  }
  return entries.filter((_, k) => !dropped.has(k))
}

/* Keeps pictograms in order and apart, each whole inside the track; on a track too narrow for all of them the gap shrinks to what there is. */
export function spreadMarks(marks: { key: number; left: number }[], track: TrackSize): void {
  marks.sort((a, b) => a.left - b.left || a.key - b.key)
  const n = marks.length
  const unit = track.scale / Math.max(1, track.width)
  const edge = Math.min(0.5, MARK_ROOM.edge * unit)
  const gap = Math.min(MARK_ROOM.gap * unit, n > 1 ? (1 - 2 * edge) / (n - 1) : 1)
  for (let i = 0; i < n; i++) {
    marks[i].left = Math.max(marks[i].left, i === 0 ? edge : marks[i - 1].left + gap)
  }
  for (let i = n - 1; i >= 0; i--) {
    marks[i].left = Math.min(marks[i].left, i === n - 1 ? 1 - edge : marks[i + 1].left - gap)
  }
}
