import { BEYOND } from './edge.constants'

const NUMBERS = 4096
const keyAt = (i: number, j: number): number => (j + NUMBERS / 2) * NUMBERS + i

/* The square a cell lies in, and which one of its cells it is. */
const split = (at: number): [number, number] => {
  const k = Math.floor(at / BEYOND.size)
  return [k, at - k * BEYOND.size]
}

/* One thing told of the land, square by square; a square is made when it is first asked for. */
export class Sheet<T extends Uint8Array | Int16Array> {
  private readonly made = new Map<number, T>()
  private last = { key: NaN, square: null as T | null }

  constructor(private readonly make: (i: number, j: number) => T) {}

  of(i: number, j: number): T {
    const key = keyAt(i, j)
    if (this.last.square !== null && this.last.key === key) {
      return this.last.square
    }
    const square = this.made.get(key) ?? this.make(i, j)
    this.made.set(key, square)
    this.last = { key, square }
    return square
  }

  at(col: number, row: number): number {
    const [i, c] = split(col)
    const [j, r] = split(row)
    return this.of(i, j)[r * BEYOND.size + c]
  }
}
