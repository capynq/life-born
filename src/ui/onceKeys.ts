export function planetOnceKey(id: string): string {
  return `planet.${id}`
}

export const GALAXY_FORMED_ONCE = 'galaxy.formed'

export function galaxyFirstOnceKey(key: string): string {
  return `galaxy.first.${key}`
}

export function rareOnceKey(kind: string): string {
  return `rare.${kind}`
}

/* The firsts this universe has already told (the first planetary system, the first galaxy, a first disc), kept in its own page state so a new universe in the same browser tells its own. */
export class OnceKeys {
  private readonly keys = new Set<string>()

  has(key: string): boolean {
    return this.keys.has(key)
  }

  add(key: string): void {
    this.keys.add(key)
  }

  list(): string[] {
    return [...this.keys]
  }

  load(saved: readonly string[]): void {
    this.keys.clear()
    for (const key of saved) {
      this.keys.add(key)
    }
  }
}
