/* A row of draws that is the same each time a city is entered. */
export class Draws {
  private s: number

  constructor(seed: number) {
    this.s = seed >>> 0
  }

  next(): number {
    this.s = (Math.imul(this.s, 1664525) + 1013904223) >>> 0
    return (this.s >>> 8) / 16777216
  }

  within(range: readonly [number, number]): number {
    return range[0] + this.next() * (range[1] - range[0])
  }
}
