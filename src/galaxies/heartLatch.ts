export const HEART_ON_CENSUSES = 2
export const HEART_OFF_CENSUSES = 3
const HEART_KEEP_CENSUSES = 8
const HEART_TRACK_MAX = 256

export interface HeartLatch {
  shown: boolean
  streak: number
  census: number
}

export function stepHeart(state: HeartLatch, central: boolean): HeartLatch {
  if (!state.shown) {
    const streak = central ? state.streak + 1 : 0
    return streak >= HEART_ON_CENSUSES ? { shown: true, streak: 0, census: state.census } : { shown: false, streak, census: state.census }
  }
  const streak = central ? 0 : state.streak + 1
  return streak >= HEART_OFF_CENSUSES ? { shown: false, streak: 0, census: state.census } : { shown: true, streak, census: state.census }
}

export type HeartTitlesState = [number, HeartLatch][]

export class HeartTitles {
  private readonly latches: Map<number, HeartLatch>

  constructor(state?: HeartTitlesState) {
    this.latches = new Map(state ?? [])
  }

  exportState(): HeartTitlesState {
    return [...this.latches]
  }

  observe(holeId: number, central: boolean, census: number): boolean {
    const prior = this.latches.get(holeId) ?? { shown: false, streak: 0, census: Number.NaN }
    const next = prior.census === census ? prior : stepHeart({ ...prior, census }, central)
    this.latches.set(holeId, next)
    if (this.latches.size > HEART_TRACK_MAX) {
      for (const [id, latch] of this.latches) {
        if (census - latch.census > HEART_KEEP_CENSUSES) {
          this.latches.delete(id)
        }
      }
    }
    return next.shown
  }
}
