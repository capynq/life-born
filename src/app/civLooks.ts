import { colonyOf, type ColonyLook } from '../render/colonies/colonyRule'
import type { HueBook } from '../render/civHues'
import { CIV_HUES, HUE_ORDER } from '../render/civInk'
import { CIV_FLAG } from '../features/civs/frame'
import { candidatesOf } from '../features/life/facts'
import { STAGE } from '../systems/civ/config'
import { ruinShown } from '../systems/world/ruins'
import { CIV_MODE, civModeOf, type CivLook } from '../surface/civLook'
import type { CivBook, CivInfo, Epitaph } from './civBook'

/* What a civilisation looks like on a world's globe (LB-9 C6, design 1.2): the page reads it from the civ tables and hands the look to the globe. A homeworld shows its civ's stage, its cover and its pattern; a world a people settled shows its colony (`colonyAt`), built over the globe and never part of its paint; a world whose civ ended shows ruins while they last (the sim's one ruin rule, systems/world/ruins.ts). */
const SLOTS = 8

export interface CivLooksDeps {
  seed: number
  book: CivBook
  hues: Pick<HueBook, 'hueOf'>
  /* Each civ's pattern phase, from the events (civRows does not carry it; a resumed run starts at the first). */
  phase: ReadonlyMap<number, number>
}

const keyOf = (hostId: number, slot: number): number => hostId * SLOTS + slot

export class CivLooks {
  private rev = -1
  private readonly homes = new Map<number, CivInfo>()
  private readonly seats = new Map<number, CivInfo>()
  private readonly lights = new Map<number, number>()
  private readonly ended = new Map<number, Epitaph[]>()
  /* Who holds each settled system, or held it when their people ended, and on which of its worlds. */
  private readonly settlers = new Map<number, { civ: number; planet: number }>()
  /* The peoples this page has seen alive, whose settled systems it knows for itself. */
  private readonly met = new Set<number>()

  constructor(private readonly d: CivLooksDeps) {}

  /* The civ's hue on the map, or a fixed one from its id while the map has given it none. */
  private hueOf(civ: number): number {
    const hue = this.d.hues.hueOf(civ)
    return hue >= 0 ? hue : HUE_ORDER[civ % CIV_HUES]
  }

  /* Reads what the tables hold now; called with every frame, so a colony is remembered whether or not anything on screen asked for it. */
  observe(): void {
    const { book } = this.d
    if (book.rev === this.rev) {
      return
    }
    this.rev = book.rev
    this.homes.clear()
    this.seats.clear()
    this.lights.clear()
    this.ended.clear()
    for (const info of book.civs.values()) {
      this.met.add(info.id)
      if (info.homeHost >= 0 && info.slot >= 0) {
        this.homes.set(keyOf(info.homeHost, info.slot), info)
      }
      if (info.seatHost >= 0 && info.seatSlot >= 0) {
        this.seats.set(keyOf(info.seatHost, info.seatSlot), info)
      }
    }
    for (const e of book.epitaphs.values()) {
      const here = this.ended.get(e.homeSys)
      if (here === undefined) {
        this.ended.set(e.homeSys, [e])
      } else {
        here.push(e)
      }
    }
    for (let r = 0; r < book.count; r++) {
      if (!book.isMark(r)) {
        this.lights.set(book.sys[r], r)
        this.settlers.set(book.sys[r], { civ: book.civ[r], planet: book.colony[r] })
      }
    }
    for (const [sys, { civ }] of this.settlers) {
      if (!this.lights.has(sys) && !book.epitaphs.has(civ)) {
        this.settlers.delete(sys)
      }
    }
  }

  /* The look of planet `planet` around host `hostId` in system `sysId`, or undefined for a world no civ lives or lived on. */
  markOf(hostId: number, sysId: number, planet: number): CivLook | undefined {
    this.observe()
    const home = this.homes.get(keyOf(hostId, planet))
    return home === undefined ? this.ruinLook(sysId, planet) : this.homeLook(home)
  }

  /* The colony on that world, or null for none: on the world the sim names for a settled light (the civ lights table), and in full on one that has become its people's own, by breaking away there or by moving their capital to it. A people's birth world never has one. */
  colonyAt(hostId: number, sysId: number, planet: number): ColonyLook | null {
    this.observe()
    if (this.homes.has(keyOf(hostId, planet))) {
      return null
    }
    const seat = this.seats.get(keyOf(hostId, planet))
    if (seat !== undefined) {
      return this.livingColony(seat, 1, true)
    }
    const { book } = this.d
    const row = this.lights.get(sysId)
    const info = row === undefined || book.colony[row] !== planet ? undefined : book.civs.get(book.civ[row])
    const living = row === undefined || info === undefined ? null : this.livingColony(info, book.share[row], info.parent >= 0 && info.homeSys === sysId)
    return living ?? this.ruinedColony(sysId, planet)
  }

  private livingColony(info: CivInfo, share: number, own: boolean): ColonyLook | null {
    const dark = this.modeOf(info) === CIV_MODE.dark
    return colonyOf({ stage: info.stage, share, hue: this.hueOf(info.id), dark, own, peak: info.peak, leapt: true })
  }

  /* What an ended people left on a settled world: where the page saw them still hold the light when they ended, or for a people it never saw alive, in their home system where only one world can have been their colony. An epitaph names no other. A people that held any light at all had a colony, one that turned inward too. */
  private ruinedColony(sysId: number, planet: number): ColonyLook | null {
    const { book } = this.d
    const last = this.settlers.get(sysId)
    const seen = last?.planet === planet ? book.epitaphs.get(last.civ) : undefined
    const left = [...(seen === undefined ? [] : [seen]), ...(this.ended.get(sysId) ?? []).filter((e) => e.peak > 0 && !this.met.has(e.id) && this.onlyColony(e) === planet)]
    const e = this.lastShown(left)
    return e === null ? null : colonyOf({ stage: STAGE.ended, share: 0, hue: this.hueOf(e.id), dark: true, own: false, peak: e.peak, leapt: true })
  }

  /* The one world of an ended people's home system that the sim's colony rule could have named (features/civs/colony.ts), or -1: with two or more to choose from, the life they carried then decided, and no record keeps it. */
  private onlyColony(e: Epitaph): number {
    const others = candidatesOf(this.d.seed, e.homeSys) & (e.slot >= 0 ? ~(1 << e.slot) : -1)
    return others !== 0 && (others & (others - 1)) === 0 ? 31 - Math.clz32(others) : -1
  }

  private modeOf(info: CivInfo): number {
    return civModeOf(info.pattern, this.d.phase.get(info.id) ?? 0)
  }

  private homeLook(info: CivInfo): CivLook | undefined {
    if (info.stage < STAGE.settled || info.stage > STAGE.inward) {
      return undefined
    }
    return { stage: info.stage, hue: this.hueOf(info.id), cover: info.cover, mode: this.modeOf(info), ice: (info.flags & CIV_FLAG.ice) !== 0, ...(info.ring > 0 ? { ring: info.ring } : {}) }
  }

  /* An ended civ leaves ruins on its birth world, which its epitaph names (a breakaway has none): the last to end there, as on its card. */
  private ruinLook(sysId: number, planet: number): CivLook | undefined {
    const e = this.lastShown((this.ended.get(sysId) ?? []).filter((one) => one.slot === planet))
    return e === null ? undefined : { stage: STAGE.ended, hue: this.hueOf(e.id), cover: 0, mode: CIV_MODE.calm, ice: false }
  }

  /* The last of them to end, while its ruins show. */
  private lastShown(of: readonly Epitaph[]): Epitaph | null {
    let last: Epitaph | null = null
    for (const e of of) {
      last = last === null || e.ended >= last.ended ? e : last
    }
    return last !== null && ruinShown(last.ended, this.d.book.worldYear) ? last : null
  }
}
