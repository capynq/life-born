import { PAIR_DEATHS_KEPT } from './pairDeaths.constants'

/* The deaths of the heavier star of a pair that the page saw: by the pair's body id, the body's age then. StarHeirs alone writes it; a card and a close-up read it. A reload starts it empty. */
export class PairDeaths {
  private readonly at = new Map<number, number>()

  note(id: number, age: number): void {
    this.at.set(id, age)
    if (this.at.size > PAIR_DEATHS_KEPT) {
      const oldest = this.at.keys().next().value
      if (oldest !== undefined) {
        this.at.delete(oldest)
      }
    }
  }

  diedAt(id: number): number | undefined {
    return this.at.get(id)
  }

  forget(id: number): void {
    this.at.delete(id)
  }

  clear(): void {
    this.at.clear()
  }
}

export const pairDeaths = new PairDeaths()
