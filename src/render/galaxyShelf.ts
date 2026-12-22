interface Sized {
  n: number
}

/* Square sprites kept by key until their cells fill the room, the one used longest ago dropped first. */
export class SpriteShelf<T extends Sized> {
  private readonly items = new Map<string, T>()
  private held = 0

  constructor(private readonly room: number, private readonly dropped: (key: string, sprite: T) => void = () => undefined) {}

  get size(): number {
    return this.items.size
  }

  has(key: string): boolean {
    return this.items.has(key)
  }

  get(key: string): T | undefined {
    const hit = this.items.get(key)
    if (hit !== undefined) {
      this.items.delete(key)
      this.items.set(key, hit)
    }
    return hit
  }

  put(key: string, sprite: T): void {
    this.drop(key)
    this.items.set(key, sprite)
    this.held += sprite.n * sprite.n
    for (const old of this.items.keys()) {
      if (this.held <= this.room || old === key) {
        return
      }
      this.drop(old)
    }
  }

  private drop(key: string): void {
    const old = this.items.get(key)
    if (old !== undefined) {
      this.items.delete(key)
      this.held -= old.n * old.n
      this.dropped(key, old)
    }
  }
}
