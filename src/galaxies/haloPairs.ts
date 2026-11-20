import type { GalaxyEvent } from './tracker'

export const HALO_PAIR_WINDOW_S = 600

export type HaloPairsState = [string, number][]

export class HaloPairs {
  private readonly noted: Map<string, number>

  constructor(state?: HaloPairsState) {
    this.noted = new Map(state ?? [])
  }

  exportState(): HaloPairsState {
    return [...this.noted]
  }

  note(a: string, b: string, time: number): void {
    const key = pairKey(a, b)
    this.noted.delete(key)
    this.noted.set(key, time)
    while (this.noted.size > PAIR_LIMIT) {
      const oldest = this.noted.keys().next()
      if (oldest.done === true) {
        return
      }
      this.noted.delete(oldest.value)
    }
  }

  filter(events: readonly GalaxyEvent[], time: number, rowsPresent: boolean): GalaxyEvent[] {
    if (!rowsPresent || this.noted.size === 0) {
      return [...events]
    }
    return events.filter((e) => {
      if (e.type !== 'merged' && e.type !== 'absorbed') {
        return true
      }
      const key = pairKey(e.into, e.absorbed)
      const at = this.noted.get(key)
      if (at === undefined) {
        return true
      }
      const elapsed = time - at
      if (elapsed < 0 || elapsed > HALO_PAIR_WINDOW_S) {
        this.noted.delete(key)
        return true
      }
      this.noted.delete(key)
      return false
    })
  }

  clear(): void {
    this.noted.clear()
  }
}

const PAIR_LIMIT = 128

function pairKey(a: string, b: string): string {
  return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`
}
