import { hash } from '../../../base/math'

/* Throws that always fall the same for one people, one purpose and one name. */
export class Dice {
  constructor(private readonly seed: number, private readonly salt = 0) {}

  /* 0 to 1; each `n` is another throw. */
  at(n: number): number {
    return hash(Math.imul(this.seed, 131) + n, this.salt + 17)
  }

  between(n: number, from: number, to: number): number {
    return from + (to - from) * this.at(n)
  }

  whole(n: number, from: number, to: number): number {
    return Math.min(to, from + Math.floor((to - from + 1) * this.at(n)))
  }

  one<T>(n: number, of: readonly T[]): T {
    return of[Math.min(of.length - 1, Math.floor(this.at(n) * of.length))]
  }

  /* 0 to `n` - 1, and another for the next ship: `from` is where a people begins. */
  turn(n: number, from = 0): number {
    return (this.salt + from) % n
  }

  yes(n: number, odds = 0.5): boolean {
    return this.at(n) < odds
  }
}
