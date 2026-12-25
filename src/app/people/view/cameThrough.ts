import { CIV_FLAG } from '../../../features/civs/frame'
import type { CivBook } from '../../civBook'
import { CAME_THROUGH_MS } from './peopleState.constants'

/* Which peoples came through a brink a moment ago, as the page saw it: one met with that behind it is no news. */
export class CameThrough {
  private readonly since = new Map<number, number>()
  private rev = -1

  observe(book: CivBook, at: number): void {
    if (book.rev === this.rev) {
      return
    }
    this.rev = book.rev
    for (const civ of this.since.keys()) {
      if (!book.civs.has(civ)) {
        this.since.delete(civ)
      }
    }
    for (const info of book.civs.values()) {
      const seen = this.since.get(info.id)
      if ((info.flags & CIV_FLAG.endured) === 0) {
        this.since.set(info.id, Number.POSITIVE_INFINITY)
      } else if (seen === undefined) {
        this.since.set(info.id, Number.NEGATIVE_INFINITY)
      } else if (seen === Number.POSITIVE_INFINITY) {
        this.since.set(info.id, at)
      }
    }
  }

  fresh(civ: number, at: number): boolean {
    const gone = at - (this.since.get(civ) ?? Number.NEGATIVE_INFINITY)
    return gone >= 0 && gone < CAME_THROUGH_MS
  }
}
