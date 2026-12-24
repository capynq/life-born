import type { HueBook } from '../render/civHues'
import { EASE_S } from '../render/guard/guard.constants'
import type { OddKey } from '../render/sights/oddHulls'
import { livingSight, lostSight, type SightPlan, type SightSite } from '../render/sights/sightRule'
import { DERELICT_STEP } from '../render/sights/sights.constants'
import type { CivBook } from './civBook'
import { hueOrFixed } from './swarmScene'

/* Which system has a rare sight over which of its worlds (LB-143, step 10): one at most, and none where warships or wrecks are. One that gives way to another is gone before the next comes. */

type Book = Pick<CivBook, 'civs' | 'epitaphs' | 'rev' | 'worldYear' | 'sysOfHost'>
type Hues = Pick<HueBook, 'hueOf' | 'changes'>

export class SightScene {
  readonly sites = new Map<number, SightSite>()
  private key = ''
  private primed = false
  private leaving = false

  constructor(
    private readonly seed: number,
    private readonly nodOf: (civ: number) => OddKey | null,
  ) {}

  /* `guards` are the systems with warships or wrecks (GuardScene.sites); `clock` is the stations', and with `still` nothing eases, for that clock stands. */
  sync(book: Book, guards: ReadonlyMap<number, unknown>, hues: Hues, clock: number, still: boolean): void {
    const key = `${book.rev}|${hues.changes}|${Math.floor(book.worldYear / DERELICT_STEP)}|${[...guards.keys()].join()}`
    if (key === this.key && !this.leaving) {
      return
    }
    this.key = key
    const eased = this.primed && !still
    const want = this.plans(book, guards, hues)
    this.leaving = false
    for (const [sys, site] of this.sites) {
      const plan = want.get(sys)
      if (plan !== undefined && same(plan, site) && site.left === Infinity) {
        site.hue = plan.hue
        want.delete(sys)
      } else if (!eased || clock - site.left >= EASE_S) {
        this.sites.delete(sys)
      } else {
        site.left = Math.min(site.left, clock)
        this.leaving = true
        want.delete(sys)
      }
    }
    for (const [sys, plan] of want) {
      this.sites.set(sys, { ...plan, came: eased ? clock : -Infinity, left: Infinity })
    }
    this.primed = true
  }

  private plans(book: Book, guards: ReadonlyMap<number, unknown>, hues: Hues): Map<number, SightPlan> {
    const out = new Map<number, SightPlan>()
    const lost = [...book.epitaphs.values()].sort((a, b) => a.ended - b.ended)
    const last = lastOfKin(book)
    for (const e of lost) {
      const plan = guards.has(e.homeSys) ? null : lostSight(this.seed, { ...e, heirs: (last.get(e.id) ?? -Infinity) > e.ended, hue: hueOrFixed(hues, e.id), odd: this.nodOf(e.id) }, book.worldYear)
      if (plan !== null) {
        out.set(e.homeSys, plan)
      }
    }
    for (const info of book.civs.values()) {
      const sys = book.sysOfHost(info.seatHost)
      const plan = sys < 0 || guards.has(sys) ? null : livingSight({ ...info, slot: info.seatSlot, hue: hueOrFixed(hues, info.id), odd: this.nodOf(info.id) })
      if (plan !== null) {
        out.set(sys, plan)
      }
    }
    return out
  }
}

/* The year the last people that came of each ended, Infinity while one lives. */
function lastOfKin(book: Pick<Book, 'civs' | 'epitaphs'>): Map<number, number> {
  const out = new Map<number, number>()
  const parentOf = (id: number): number => (book.civs.get(id) ?? book.epitaphs.get(id))?.parent ?? -1
  for (const id of [...book.civs.keys(), ...book.epitaphs.keys()]) {
    const end = book.civs.has(id) ? Infinity : book.epitaphs.get(id)!.ended
    for (let from = parentOf(id); from >= 0; from = parentOf(from)) {
      out.set(from, Math.max(out.get(from) ?? -Infinity, end))
    }
  }
  return out
}

const same = (a: SightPlan, b: SightPlan): boolean => a.kind === b.kind && a.civ === b.civ && a.slot === b.slot && a.ships === b.ships
