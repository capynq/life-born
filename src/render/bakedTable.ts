/* A table that is costly to work out, baked a slice at a time while nothing needs it yet, and finished on the spot when something does. The bake yields between slices. */
export class BakedTable<T> {
  private made: T | null = null
  private run: Generator<void, T> | null = null

  constructor(private readonly bake: () => Generator<void, T>) {}

  get(): T {
    while (this.made === null) {
      this.step()
    }
    return this.made
  }

  get ready(): boolean {
    return this.made !== null
  }

  /* One slice; false once the table stands. */
  step(): boolean {
    if (this.made !== null) {
      return false
    }
    this.run ??= this.bake()
    const next = this.run.next()
    if (next.done === true) {
      this.made = next.value
      this.run = null
    }
    return this.made === null
  }
}
