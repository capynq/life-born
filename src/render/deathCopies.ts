interface Copy<T> {
  level: T | null
  /* The last frame a cloud on the page asked for it. */
  asked: number
}

/* Paintings, or their fine or large copies, at most `cap` of them. A cloud's copy is its own for as long as it asks for it every frame: one that finds no room goes without, so clouds on the page never push each other's copies out by turns. */
export class DeathCopies<T> {
  private readonly held = new Map<number, Copy<T>>()

  constructor(private readonly cap: number) {}

  /* How many are made, for the dev hook and the tests. */
  get count(): number {
    let n = 0
    for (const copy of this.held.values()) {
      n += copy.level === null ? 0 : 1
    }
    return n
  }

  holds(key: number): boolean {
    return this.held.has(key)
  }

  /* The copy, or null, with room for `spare` more than the cap for one that cannot wait; `make` says that a place is now kept for it and it should be made. */
  ask(key: number, frame: number, spare = 0): { level: T | null; make: boolean } {
    const copy = this.held.get(key)
    if (copy !== undefined) {
      copy.asked = frame
      return { level: copy.level, make: false }
    }
    while (this.held.size >= this.cap && this.dropIdle(frame)) {}
    if (this.held.size >= this.cap + spare) {
      return { level: null, make: false }
    }
    this.held.set(key, { level: null, asked: frame })
    return { level: null, make: true }
  }

  /* Whether anyone still waits for a copy that is being made; its place went to another if not. */
  awaits(key: number): boolean {
    return this.held.get(key)?.level === null
  }

  keep(key: number, level: T): void {
    const copy = this.held.get(key)
    if (copy !== undefined) {
      copy.level = level
    }
  }

  /* The clouds are asked in turn, so one asked for in the frame before may still be asked for in this one. */
  private dropIdle(frame: number): boolean {
    let oldest = -1
    let asked = frame - 1
    for (const [key, copy] of this.held) {
      if (copy.asked < asked) {
        oldest = key
        asked = copy.asked
      }
    }
    return this.held.delete(oldest)
  }
}
