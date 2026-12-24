import { WORLD_LOG_COLUMNS } from '../features/worlds/frame'
import { STAGE } from '../systems/civ/config'
import { LOG } from '../systems/world/config'
import { ruinShown } from '../systems/world/ruins'
import { SIDE, TAKER_YEARS, TOLD_KEPT, WRECKS } from '../render/guard/guard.constants'
import type { CivBook } from './civBook'
import type { Post } from './warPosts'

/* Where wars ended, as the page saw it (LB-143, step 7): the sim keeps no such place, so these are lost with a reload. `told` is what the log of a world said while it was watched, kept when another is. */

export interface Scar {
  sys: number
  slot: number
  civ: number
  side: number
  foe: boolean
  most: number
  year: number
}

export interface Taken {
  slot: number
  civ: number
  year: number
}

/* The last war a people's own log tells of on a home world, in its space age. */
export interface Told {
  sys: number
  slot: number
  civ: number
  year: number
}

export type ScarSource = Pick<CivBook, 'civs' | 'epitaphs' | 'count' | 'sys' | 'civ' | 'colony' | 'isMark' | 'worldYear'>

export const postKey = (p: Pick<Post, 'sys' | 'slot' | 'civ' | 'side' | 'foe'>): string => `${p.sys}:${p.slot}:${p.civ}:${p.side}:${p.foe ? 1 : 0}`

/* The year the last war on a home world ended that was fought from its space age on, from its log (oldest first); -1 for none. `since` is the year that age began, when the log no longer tells it. */
export function lastSpaceWar(log: Float64Array, since: number): number {
  let from = since
  let last = -1
  for (let o = 0; o + WORLD_LOG_COLUMNS <= log.length; o += WORLD_LOG_COLUMNS) {
    if (log[o + 1] === LOG.stage && log[o + 2] === STAGE.spacefaring) {
      from = log[o]
    } else if (log[o + 1] === LOG.warEnded) {
      last = log[o]
    }
  }
  return last >= from ? last : -1
}

export class ScarBook {
  readonly scars = new Map<string, Scar>()
  readonly taken = new Map<number, Taken>()
  readonly told = new Map<string, Told>()
  /* The world year of the read before the last: what ended earlier is old news. */
  before = -1
  private holders = new Map<number, number>()
  /* The settled stars of the last read, a system then its holder. */
  private readonly rows: number[] = []
  private posts = new Map<string, Post>()
  /* The peoples of the last read, with the stars each had lost by force. */
  private known = new Map<number, number>()
  private year = -1

  /* One read of the tables, with the worlds at war in it. */
  read(book: ScarSource, posts: readonly Post[]): void {
    const { worldYear } = book
    if (worldYear < this.year) {
      this.clear()
    }
    const fresh = this.year < 0
    this.before = fresh ? worldYear : this.year
    this.year = worldYear
    this.noteEnds(book, posts)
    this.noteTaken(book, fresh)
    this.noteKnown(book)
    for (const [key, s] of this.scars) {
      if (!ruinShown(s.year, worldYear)) {
        this.scars.delete(key)
      }
    }
    for (const [key, t] of this.told) {
      if (!ruinShown(t.year, worldYear)) {
        this.told.delete(key)
      }
    }
    for (const [sys, t] of this.taken) {
      if (worldYear - t.year >= TAKER_YEARS || this.holders.get(sys) !== t.civ) {
        this.taken.delete(sys)
      }
    }
  }

  /* The log of a watched home world told of a war that ended in `year`. */
  tell(t: Told): void {
    const key = `${t.sys}:${t.slot}:${t.civ}`
    this.told.delete(key)
    this.told.set(key, t)
    if (this.told.size > TOLD_KEPT) {
      this.told.delete(this.told.keys().next().value as string)
    }
  }

  private clear(): void {
    this.scars.clear()
    this.told.clear()
    this.taken.clear()
    this.holders.clear()
    this.posts.clear()
    this.known.clear()
    this.year = -1
  }

  private noteKnown(book: ScarSource): void {
    const { known } = this
    for (const c of book.civs.values()) {
      known.set(c.id, c.lostConflict)
    }
    if (known.size > book.civs.size) {
      for (const id of known.keys()) {
        if (!book.civs.has(id)) {
          known.delete(id)
        }
      }
    }
  }

  private add(at: Pick<Post, 'sys' | 'slot' | 'civ' | 'side' | 'foe'>, most: number, year: number): void {
    const { sys, slot, civ, side, foe } = at
    this.scars.set(postKey(at), { sys, slot, civ, side, foe, most, year })
  }

  /* A people with no ships out any more had its war end between the two reads; while one goes on, a star the front has left has no wrecks of it. One that joined another people laid its war down. */
  private noteEnds(book: ScarSource, posts: readonly Post[]): void {
    if (posts.length === 0 && this.posts.size === 0) {
      return
    }
    const now = new Map(posts.map((p) => [postKey(p), p]))
    const fighting = new Set(posts.map((p) => p.civ))
    for (const [key, p] of this.posts) {
      if (!now.has(key) && !fighting.has(p.civ) && (book.epitaphs.get(p.civ)?.joined ?? -1) < 0) {
        this.add(p, p.wrecks, book.worldYear)
      }
    }
    this.posts = now
  }

  /* Whether the settled stars and their holders are the last read's, row for row: then nothing was taken and `holders` stands as it is, with no map made again. */
  private unchanged(book: ScarSource): boolean {
    const { rows } = this
    let n = 0
    let same = true
    for (let r = 0; r < book.count; r++) {
      if (book.isMark(r)) {
        continue
      }
      same = same && rows[n] === book.sys[r] && rows[n + 1] === book.civ[r]
      rows[n++] = book.sys[r]
      rows[n++] = book.civ[r]
    }
    same = same && n === rows.length
    rows.length = n
    return same && this.holders.size * 2 === n
  }

  /* A settled star that went from one living people to another by force: as many of a people's as the sim counted since the last read, for between two reads one may also be let go and claimed. A people born of the other takes its own stars along without a fight, and so does one whose first star is that of its home: it was born among the other's stars, and its leap hands it over. */
  private noteTaken(book: ScarSource, fresh: boolean): void {
    if (this.unchanged(book)) {
      return
    }
    const next = new Map<number, number>()
    const settled = new Set(this.holders.values())
    const lost = new Map<number, number>()
    for (let r = 0; r < book.count; r++) {
      if (book.isMark(r)) {
        continue
      }
      const sys = book.sys[r]
      const civ = book.civ[r]
      next.set(sys, civ)
      const before = this.holders.get(sys)
      const slot = book.colony[r]
      if (fresh || before === undefined || before === civ || slot < 0 || !this.known.has(civ)) {
        continue
      }
      const [taker, loser] = [book.civs.get(civ), book.civs.get(before)]
      if (taker === undefined || loser === undefined || taker.parent === before || loser.parent === civ || (taker.homeSys === sys && !settled.has(civ))) {
        continue
      }
      const left = lost.get(before) ?? loser.lostConflict - (this.known.get(before) ?? loser.lostConflict)
      if (left <= 0) {
        continue
      }
      lost.set(before, left - 1)
      this.taken.set(sys, { slot, civ, year: book.worldYear })
      this.add({ sys, slot, civ: before, side: SIDE.own, foe: false }, WRECKS.taken, book.worldYear)
    }
    this.holders = next
  }
}
