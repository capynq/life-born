export class Smoother {
  private value: number | null = null
  private readonly timeConstantMs: number

  constructor(timeConstantMs: number) {
    this.timeConstantMs = timeConstantMs
  }

  push(sample: number, dtMs: number): number {
    const previous = this.value
    const next =
      previous === null ? sample : previous + (1 - Math.exp(-Math.max(0, dtMs) / this.timeConstantMs)) * (sample - previous)
    this.value = next
    return next
  }

  current(): number {
    return this.value ?? 0
  }
}
