import { EASE_S, SIDE, TAKER_SHIPS, WRECKS } from '../render/guard/guard.constants'
import { fallenWrecks, type GuardShip, type GuardSite, type WreckField } from '../render/guard/guardRule'
import type { HueBook } from '../render/civHues'
import { END, STAGE } from '../systems/civ/config'
import { ruinShown } from '../systems/world/ruins'
import type { CivBook, Epitaph } from './civBook'
import { lastSpaceWar, postKey, ScarBook, type Scar } from './scarBook'
import { hueOrFixed } from './swarmScene'
import { postsNow, type Post, type PostBook, type WarRow } from './warPosts'

/* Which warships and wrecks are round which world (LB-143, step 7), by system. `read` follows every read of the tables, so that no war's end is missed while no system is looked at; `sync` lays out the sites for the draw. */

type Book = PostBook & Pick<CivBook, 'epitaphs' | 'worldYear' | 'rev'>
type Hues = Pick<HueBook, 'hueOf' | 'changes'>

export interface WatchedLog {
  civ: number
  sysId: number
  slot: number
  log: Float64Array
}

interface Seen {
  sys: number
  slot: number
  ship: GuardShip
}

export class GuardScene {
  readonly sites = new Map<number, GuardSite[]>()
  private readonly book = new ScarBook()
  private posts: Post[] = []
  private reads = 0
  private readonly ships = new Map<string, Seen>()
  /* When the page saw each field of wrecks first; -Infinity for one that was old by then, which is there at once. */
  private came = new Map<string, number>()
  private primed = false
  private key = ''
  private log: Float64Array | null = null
  private leaving = false

  read(book: Book, worlds: readonly WarRow[]): void {
    this.reads++
    this.posts = postsNow(book, worlds)
    this.book.read(book, this.posts)
  }

  /* `clock` is the stations'; with `still` nothing eases, for that clock stands. `watched` is the log of the one home world the sim sends in full. */
  sync(book: Book, hues: Hues, watched: WatchedLog | null, clock: number, still: boolean): void {
    const key = `${this.reads}|${book.rev}|${hues.changes}`
    const log = watched?.log ?? null
    if (key === this.key && log === this.log && !this.leaving) {
      return
    }
    this.key = key
    this.log = log
    const now = this.primed && !still ? clock : -Infinity
    const wrecks = this.fields(book, hues, watched, now)
    this.place(hues, clock, now)
    this.primed = true
    this.sites.clear()
    const at = (sys: number, slot: number): { slot: number; ships: GuardShip[]; wrecks: WreckField[] } => {
      const here = (this.sites.get(sys) ?? []) as { slot: number; ships: GuardShip[]; wrecks: WreckField[] }[]
      this.sites.set(sys, here)
      let site = here.find((s) => s.slot === slot)
      if (site === undefined) {
        site = { slot, ships: [], wrecks: [] }
        here.push(site)
      }
      return site
    }
    for (const { sys, slot, ship } of this.ships.values()) {
      at(sys, slot).ships.push(ship)
    }
    for (const { sys, slot, field } of wrecks) {
      at(sys, slot).wrecks.push(field)
    }
  }

  /* The ships that should be there now: those that come and go do so in EASE_S. */
  private place(hues: Hues, clock: number, now: number): void {
    const want = new Set<string>()
    const taken: Post[] = [...this.book.taken].map(([sys, t]) => ({ sys, slot: t.slot, civ: t.civ, side: SIDE.own, foe: false, ships: TAKER_SHIPS, wrecks: 0 }))
    for (const p of [...this.posts, ...taken]) {
      for (let k = 0; k < p.ships; k++) {
        const key = `${postKey(p)}:${k}`
        want.add(key)
        const hue = hueOrFixed(hues, p.civ)
        const had = this.ships.get(key)
        if (had === undefined || had.ship.left !== Infinity || had.ship.hue !== hue) {
          const came = had === undefined || had.ship.left !== Infinity ? now : had.ship.came
          this.ships.set(key, { sys: p.sys, slot: p.slot, ship: { civ: p.civ, hue, side: p.side, foe: p.foe, k, came, left: Infinity } })
        }
      }
    }
    this.leaving = false
    for (const [key, seen] of this.ships) {
      if (want.has(key)) {
        continue
      }
      if (now === -Infinity || clock - seen.ship.left >= EASE_S) {
        this.ships.delete(key)
        continue
      }
      this.leaving = true
      if (seen.ship.left === Infinity) {
        this.ships.set(key, { ...seen, ship: { ...seen.ship, left: clock } })
      }
    }
  }

  private fields(book: Book, hues: Hues, watched: WatchedLog | null, now: number): { sys: number; slot: number; field: WreckField }[] {
    const scars = new Map(this.book.scars)
    const add = (s: Scar): void => {
      const key = postKey(s)
      if ((scars.get(key)?.year ?? -1) < s.year) {
        scars.set(key, s)
      }
    }
    if (watched !== null) {
      this.listen(book, watched)
    }
    for (const t of this.book.told.values()) {
      if (!this.posts.some((p) => p.sys === t.sys && p.slot === t.slot)) {
        for (const foe of [false, true]) {
          add({ ...t, side: foe ? SIDE.risen : SIDE.own, foe, most: WRECKS.home })
        }
      }
    }
    for (const e of book.epitaphs.values()) {
      if (overrun(e, book.worldYear)) {
        add({ sys: e.homeSys, slot: e.slot, civ: e.id, side: SIDE.own, foe: false, most: fallenWrecks(e.peak), year: e.ended })
      }
    }
    const came = new Map<string, number>()
    const out: { sys: number; slot: number; field: WreckField }[] = []
    for (const [name, { sys, slot, civ, side, foe, most, year }] of scars) {
      const key = `${name}:${year}`
      const from = this.came.get(key) ?? (year < this.book.before ? -Infinity : now)
      came.set(key, from)
      out.push({ sys, slot, field: { civ, hue: hueOrFixed(hues, civ), side, foe, most, year, came: from } })
    }
    this.came = came
    return out
  }

  /* The watched home world tells its last war in the space age itself, after a reload too. */
  private listen(book: Book, { civ, sysId, slot, log }: WatchedLog): void {
    const info = book.civs.get(civ)
    const year = lastSpaceWar(log, info?.stage === STAGE.spacefaring ? info.stageYear : Infinity)
    if (year >= 0 && ruinShown(year, book.worldYear)) {
      this.book.tell({ sys: sysId, slot, civ, year })
    }
  }
}

/* A people that reached the stars and was brought down by another, while its broken stations are still there. One that joined another ends for the same cause, and has no wrecks. */
const overrun = (e: Epitaph, year: number): boolean => e.cause === END.other && e.joined < 0 && e.stars && e.slot >= 0 && ruinShown(e.ended, year)
