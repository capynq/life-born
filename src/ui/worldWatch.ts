export const WORLD_CHECK_MS = 1000

export const WORLD_COOLDOWN_MS = 60000

export const WORLD_ANNOUNCE_CAP = 4096

export interface WorldCandidateLike {
  id: number
  bestIndex: number
}

export class WorldWatch {
  private known: Set<number> | null = null
  private readonly announced = new Map<number, number>()
  private nextAt = Number.NEGATIVE_INFINITY

  get tracked(): number {
    return this.announced.size
  }

  observe(candidates: readonly WorldCandidateLike[], at: number): WorldCandidateLike[] {
    if (at < this.nextAt) {
      return []
    }
    this.nextAt = at + WORLD_CHECK_MS
    this.forgetExpired(at)
    const fresh: WorldCandidateLike[] = []
    if (this.known !== null) {
      for (const c of candidates) {
        const last = this.announced.get(c.id)
        if (!this.known.has(c.id) && (last === undefined || at - last >= WORLD_COOLDOWN_MS)) {
          fresh.push({ id: c.id, bestIndex: c.bestIndex })
          this.remember(c.id, at)
        }
      }
    }
    this.known = new Set(candidates.map((c) => c.id))
    return fresh
  }

  private forgetExpired(at: number): void {
    for (const [id, last] of this.announced) {
      if (at - last >= WORLD_COOLDOWN_MS) {
        this.announced.delete(id)
      }
    }
  }

  private remember(id: number, at: number): void {
    this.announced.delete(id)
    this.announced.set(id, at)
    while (this.announced.size > WORLD_ANNOUNCE_CAP) {
      const oldest = this.announced.keys().next()
      if (oldest.done === true) {
        return
      }
      this.announced.delete(oldest.value)
    }
  }
}
