/* Where a thing was looked at with the scanner. */
export type Realm = 'sky' | 'ground'

/* As a save keeps it. */
export interface LoreState {
  /* Every kind of thing looked at so far, as `realm/word`, in the order it was found: each is a first find, and they can be counted. */
  kinds: string[]
  /* How often the pilot has done what a hint shows. */
  acts: Record<string, number>
  /* The worlds something was first read on, each by its star and place. */
  worlds?: string[]
}

/* What the pilot has learned. It is the pilot's own, and goes along from star to star. */
export class Lore {
  private readonly kinds = new Set<string>()
  private readonly acts = new Map<string, number>()
  private readonly worlds = new Set<string>()
  /* How many of the kinds were read on the ground. */
  private grounded = 0

  /* True the first time. */
  note(realm: Realm, word: string): boolean {
    const kind = `${realm}/${word}`
    if (this.kinds.has(kind)) {
      return false
    }
    this.kinds.add(kind)
    this.grounded += Number(realm === 'ground')
    return true
  }

  /* Something was read on the ground of that world: true the first time. */
  noteWorld(world: string): boolean {
    const fresh = !this.worlds.has(world)
    this.worlds.add(world)
    return fresh
  }

  /* Whether a thing of that name was read on the ground. */
  read(word: string): boolean {
    return this.kinds.has(`ground/${word}`)
  }

  /* Whether a thing of that name was looked at anywhere. */
  knows(word: string): boolean {
    return this.kinds.has(`sky/${word}`) || this.kinds.has(`ground/${word}`)
  }

  /* What makes her grow: each new kind of thing read on the ground, and each world first read there. Nothing seen from space alone counts. */
  get finds(): number {
    return this.grounded + this.worlds.size
  }

  did(act: string): void {
    this.acts.set(act, this.times(act) + 1)
  }

  times(act: string): number {
    return this.acts.get(act) ?? 0
  }

  get state(): LoreState {
    return { kinds: [...this.kinds], acts: Object.fromEntries(this.acts), ...(this.worlds.size > 0 && { worlds: [...this.worlds] }) }
  }

  restore({ kinds, acts, worlds = [] }: LoreState): void {
    this.kinds.clear()
    this.worlds.clear()
    worlds.forEach((k) => this.worlds.add(k))
    this.acts.clear()
    for (const kind of kinds) {
      this.kinds.add(kind)
    }
    this.grounded = [...this.kinds].filter((k) => k.startsWith('ground/')).length
    for (const [act, n] of Object.entries(acts)) {
      this.acts.set(act, n)
    }
  }
}
