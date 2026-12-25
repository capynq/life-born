import { oldLight, type Charted } from './oldLight'
import type { StarNote } from './chart'

export interface OldChart {
  /* The stars it may have, the nearest first. */
  ids: readonly number[]
  year: number
  seed: number
  /* Null for one that burns no more. */
  charted(id: number): Charted | null
  read(notes: StarNote[]): void
}

/* An old chart is set beside the sky of today star by star, one a frame: to look a star up is dear. */
export class Reading {
  private readonly near: Charted[] = []
  private at = 0

  constructor(private readonly old: OldChart) {}

  get done(): boolean {
    return this.at > this.old.ids.length
  }

  step(): void {
    const { near, old } = this
    if (this.at < old.ids.length) {
      const star = old.charted(old.ids[this.at])
      if (star !== null) {
        near.push(star)
      }
    } else if (!this.done) {
      old.read(oldLight(near, old.year, old.seed))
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
