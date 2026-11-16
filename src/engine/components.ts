export class ComponentTable<T> {
  private readonly values = new Map<number, T>()

  constructor(readonly name: string) {}

  get(id: number): T | undefined {
    return this.values.get(id)
  }

  set(id: number, value: T): void {
    this.values.set(id, value)
  }

  has(id: number): boolean {
    return this.values.has(id)
  }

  delete(id: number): boolean {
    return this.values.delete(id)
  }

  entries(): [number, T][] {
    return [...this.values.entries()]
  }

  get size(): number {
    return this.values.size
  }

  exportState(): [number, T][] {
    return structuredClone(this.entries())
  }

  importState(entries: [number, T][]): void {
    this.values.clear()
    for (const [id, value] of structuredClone(entries)) {
      this.values.set(id, value)
    }
  }

  clear(): void {
    this.values.clear()
  }
}
