import { CIV_SHIP_COLUMNS, SHIP_KIND } from '../features/civs/frame'
import type { HueBook } from '../render/civHues'
import { EASE_S } from '../render/guard/guard.constants'
import type { SystemCraft } from '../render/trafficTypes'
import { yardsOf, type Launch, type Stay, type YardSite } from '../render/yards/yardRule'
import { LAUNCH_IN_S } from '../render/yards/yards.constants'
import type { CivBook } from './civBook'
import { hueOrFixed } from './swarmScene'
import { YARD_YEAR_STEP } from './yardScene.constants'

/* Which worlds have a yard (LB-143, step 9), by system: where a swarm's builders leave from, and where a colony ship left from within the sim's own log of launches. Read again only when the tables, the craft or the hues change. */

type Book = Pick<CivBook, 'civs' | 'ships' | 'rev' | 'worldYear' | 'sysOfHost' | 'count' | 'sys' | 'civ' | 'colony'>
type Hues = Pick<HueBook, 'hueOf' | 'changes'>

/* The craft of every system, with a count of its changes. */
export interface Flying {
  craft: ReadonlyMap<number, SystemCraft>
  rev: number
}

interface Held {
  sys: number
  site: YardSite
}

const FOREVER: Stay = { came: -Infinity, left: Infinity }

/* The last colony ship to leave each system. */
export function launchesOf(book: Book, hues: Pick<HueBook, 'hueOf'>): Map<number, Launch> {
  const out = new Map<number, Launch>()
  for (let o = 0; o + CIV_SHIP_COLUMNS <= book.ships.length; o += CIV_SHIP_COLUMNS) {
    const civ = book.ships[o]
    const from = book.ships[o + 1]
    const year = book.ships[o + 3]
    if (book.ships[o + 5] === SHIP_KIND.colony && year > (out.get(from)?.year ?? -Infinity)) {
      out.set(from, { civ, hue: hueOrFixed(hues, civ), slot: worldOf(book, civ, from), year })
    }
  }
  return out
}

function newest(book: Pick<CivBook, 'ships'>): number {
  let year = -Infinity
  for (let o = 0; o + CIV_SHIP_COLUMNS <= book.ships.length; o += CIV_SHIP_COLUMNS) {
    year = book.ships[o + 5] === SHIP_KIND.colony ? Math.max(year, book.ships[o + 3]) : year
  }
  return year
}

/* The world a people's ships leave a system from: its seat there, else its colony; -1 for neither. */
function worldOf(book: Book, civ: number, sys: number): number {
  const info = book.civs.get(civ)
  if (info === undefined) {
    return -1
  }
  if (info.seatSlot >= 0 && book.sysOfHost(info.seatHost) === sys) {
    return info.seatSlot
  }
  for (let r = 0; r < book.count; r++) {
    if (book.sys[r] === sys && book.civ[r] === civ) {
      return book.colony[r]
    }
  }
  return -1
}

export class YardScene {
  readonly sites = new Map<number, YardSite[]>()
  private readonly held = new Map<string, Held>()
  private key = ''
  private primed = false
  private leaving = false

  /* `clock` is the stations'; with `still` nothing eases, for that clock stands. */
  sync(book: Book, flying: Flying, hues: Hues, clock: number, still: boolean): void {
    const key = `${book.rev}|${hues.changes}|${flying.rev}|${newest(book)}|${Math.floor(book.worldYear / YARD_YEAR_STEP)}`
    if (key === this.key && !this.leaving) {
      return
    }
    this.key = key
    const now = this.primed && !still ? clock : -Infinity
    const launches = launchesOf(book, hues)
    const craftOf = new Map([...flying.craft.values()].map((c) => [c.sysId, c]))
    const want = new Map<string, { sys: number; plan: ReturnType<typeof yardsOf>[number] }>()
    for (const sys of new Set([...craftOf.keys(), ...launches.keys()])) {
      for (const plan of yardsOf(craftOf.get(sys), launches.get(sys), book.worldYear)) {
        want.set(`${sys}:${plan.slot}:${plan.civ}`, { sys, plan })
      }
    }
    this.leaving = false
    for (const [id, { sys, plan }] of want) {
      const was = this.held.get(id)?.site
      this.held.set(id, { sys, site: { slot: plan.slot, civ: plan.civ, hue: plan.hue, swarm: this.stay(was?.swarm ?? null, plan.swarm, clock, now), big: this.stay(was?.big ?? null, plan.big, clock, now, LAUNCH_IN_S) } })
    }
    this.sites.clear()
    for (const [id, h] of this.held) {
      if (!want.has(id)) {
        h.site.swarm = this.stay(h.site.swarm, false, clock, now)
        h.site.big = this.stay(h.site.big, false, clock, now)
      }
      if (h.site.swarm === null && h.site.big === null) {
        this.held.delete(id)
        continue
      }
      this.sites.set(h.sys, [...(this.sites.get(h.sys) ?? []), h.site])
    }
    this.primed = true
  }

  /* A part that should be there now or not: it comes in `over` seconds, else in EASE_S as it goes, and turns round where it is. */
  private stay(was: Stay | null, wanted: boolean, clock: number, now: number, over?: number): Stay | null {
    if (wanted) {
      if (was?.left === Infinity) {
        return was
      }
      const back = was === null ? 0 : Math.min(1, Math.max(0, (was.left - clock) / EASE_S + 1))
      return now === -Infinity ? FOREVER : { came: now - back * (over ?? EASE_S), left: Infinity, over }
    }
    if (was === null || now === -Infinity || clock - was.left >= EASE_S) {
      return null
    }
    this.leaving = true
    return was.left === Infinity ? { ...was, left: clock } : was
  }
}
