export interface RogueCause {
  cause: string
  rogue: boolean
  origin?: string | undefined
}

export const ROGUE_CAUSE_CAP = 1024

export interface RogueCausesState {
  entries: [string, RogueCause][]
}

export class RogueCauses {
  private readonly entries = new Map<string, RogueCause>()

  constructor(private readonly cap = ROGUE_CAUSE_CAP) {}

  exportState(): RogueCausesState {
    return { entries: [...this.entries].map(([key, cause]): [string, RogueCause] => [key, { ...cause }]) }
  }

  importState(state: RogueCausesState): void {
    this.entries.clear()
    for (const [key, cause] of state.entries) {
      this.entries.set(key, { ...cause })
    }
  }

  get size(): number {
    return this.entries.size
  }

  record(systemId: number, planetIndex: number, cause: RogueCause): void {
    const key = keyOf(systemId, planetIndex)
    this.entries.delete(key)
    this.entries.set(key, cause)
    while (this.entries.size > this.cap) {
      const oldest = this.entries.keys().next()
      if (oldest.done === true) {
        return
      }
      this.entries.delete(oldest.value)
    }
  }

  get(systemId: number, planetIndex: number): RogueCause | undefined {
    const key = keyOf(systemId, planetIndex)
    const entry = this.entries.get(key)
    if (entry !== undefined) {
      this.entries.delete(key)
      this.entries.set(key, entry)
    }
    return entry
  }
}

function keyOf(systemId: number, planetIndex: number): string {
  return `${systemId}:${planetIndex}`
}
