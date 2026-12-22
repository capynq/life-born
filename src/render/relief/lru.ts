/* A store that lets its least used entries go once they weigh more than `cap` bytes together. */
export class WeighedStore<T> {
  private readonly items = new Map<string, { value: T; bytes: number }>()
  private bytes = 0

  constructor(private readonly cap: number) {}

  has(key: string): boolean {
    return this.items.has(key)
  }

  get(key: string): T | undefined {
    const hit = this.items.get(key)
    if (hit === undefined) {
      return undefined
    }
    this.items.delete(key)
    this.items.set(key, hit)
    return hit.value
  }

  set(key: string, value: T, bytes: number): void {
    this.drop(key)
    this.items.set(key, { value, bytes })
    this.bytes += bytes
    for (const oldest of this.items.keys()) {
      if (this.bytes <= this.cap || oldest === key) {
        break
      }
      this.drop(oldest)
    }
  }

  drop(key: string): void {
    const hit = this.items.get(key)
    if (hit !== undefined) {
      this.bytes -= hit.bytes
      this.items.delete(key)
    }
  }

  clear(): void {
    this.items.clear()
    this.bytes = 0
  }
}
