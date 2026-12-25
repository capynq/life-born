/* Where a thing was looked at with the scanner. */
export type Realm = 'sky' | 'ground'

/* As a save keeps it. */
export interface LoreState {
  /* Every kind of thing looked at so far, as `realm/word`, in the order it was found: each is a first find, and they can be counted. */
  kinds: string[]
  /* How often the pilot has done what a hint shows. */
  acts: Record<string, number>
}

/* What the pilot has learned. It is the pilot's own, and goes along from star to star. */
export class Lore {
  private readonly kinds = new Set<string>()
  private readonly acts = new Map<string, number>()

  /* True the first time. */
  note(realm: Realm, word: string): boolean {
    const kind = `${realm}/${word}`
    const fresh = !this.kinds.has(kind)
    this.kinds.add(kind)
    return fresh
  }

  /* Whether a thing of that name was looked at anywhere. */
  knows(word: string): boolean {
    return this.kinds.has(`sky/${word}`) || this.kinds.has(`ground/${word}`)
  }

  get found(): number {
    return this.kinds.size
  }

  did(act: string): void {
    this.acts.set(act, this.times(act) + 1)
  }

  times(act: string): number {
    return this.acts.get(act) ?? 0
  }

  get state(): LoreState {
    return { kinds: [...this.kinds], acts: Object.fromEntries(this.acts) }
  }

  restore({ kinds, acts }: LoreState): void {
    this.kinds.clear()
    this.acts.clear()
    for (const kind of kinds) {
      this.kinds.add(kind)
    }
    for (const [act, n] of Object.entries(acts)) {
      this.acts.set(act, n)
    }
  }
}
