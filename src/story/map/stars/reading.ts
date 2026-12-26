import type { Charted } from './oldLight'

/* What tells her of stars she has not been at: an old chart, or a relay that is answered. */
export interface Told {
  /* The stars it may have, the nearest first. */
  ids: readonly number[]
  /* Null for one that burns no more. */
  charted(id: number): Charted | null
  read(near: readonly Charted[]): void
}

/* It is set beside the sky of today star by star, one a frame: to look a star up is dear. */
export class Reading {
  private readonly near: Charted[] = []
  private at = 0

  constructor(private readonly told: Told) {}

  get done(): boolean {
    return this.at > this.told.ids.length
  }

  step(): void {
    const { near, told } = this
    if (this.at < told.ids.length) {
      const star = told.charted(told.ids[this.at])
      if (star !== null) {
        near.push(star)
      }
    } else if (!this.done) {
      told.read(near)
    }
    this.at++
  }

  /* She goes, or the page does: the rest at once. */
  finish(): void {
    while (!this.done) {
      this.step()
    }
  }
}
