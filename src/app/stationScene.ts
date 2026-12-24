import { CIV_FLAG } from '../features/civs/frame'
import type { HueBook } from '../render/civHues'
import type { StationSeat } from '../render/stations/stationHomes'
import { stationsOf, type StationLook } from '../render/stations/stationRule'
import { CIV_MODE, civModeOf } from '../surface/civLook'
import { STAGE } from '../systems/civ/config'
import { ruinShown } from '../systems/world/ruins'
import type { CivBook, CivInfo, Epitaph } from './civBook'
import { CLOCK_WRAP_YEARS, SPACE_AGE_STEP_YEARS, STATION_STEP_YEARS } from './stationScene.constants'
import { hueOrFixed } from './swarmScene'

type Book = Pick<CivBook, 'civs' | 'epitaphs' | 'rev' | 'worldYear' | 'sysOfHost'>
type Hues = Pick<HueBook, 'hueOf' | 'changes' | 'size'>

/* Who has stations over which world (LB-143), by system: each living people over its seat, and for as long as ruins show the broken ones of a people that ended. Read again only when the tables, the hues or a pattern's phase change, or a step of years has passed. */
export class StationScene {
  readonly homes = new Map<number, StationSeat[]>()
  private key = ''
  /* The clock's start, from the world year of the first look. The seconds flown are not kept, so after a reload the stations and ferries are at another place in their round; which they are, how many and how they look stays the same. */
  private from = Number.NaN
  /* A people is in its space age, whose stations grow in years. */
  private young = false

  /* The seconds the stations go by: `flow`, which stands while the game is paused, from that start. */
  clock(year: number, flow: number): number {
    if (Number.isNaN(this.from)) {
      this.from = year % CLOCK_WRAP_YEARS
    }
    return this.from + flow
  }

  sync(book: Book, hues: Hues, phase: ReadonlyMap<number, number>): void {
    let phases = ''
    for (const [civ, p] of phase) {
      phases += `${civ}:${p},`
    }
    const step = this.young ? SPACE_AGE_STEP_YEARS : STATION_STEP_YEARS
    const key = `${book.rev}|${hues.changes}|${hues.size}|${step}|${Math.floor(book.worldYear / step)}|${phases}`
    if (key === this.key) {
      return
    }
    this.key = key
    this.homes.clear()
    this.young = false
    for (const info of book.civs.values()) {
      this.young ||= info.stage === STAGE.spacefaring
      const sys = book.sysOfHost(info.seatHost)
      if (sys >= 0 && info.seatSlot >= 0) {
        this.add(sys, seatOf(info, hueOrFixed(hues, info.id), phase.get(info.id) ?? 0, book.worldYear))
      }
    }
    for (const e of [...book.epitaphs.values()].sort((a, b) => b.ended - a.ended || b.id - a.id)) {
      if (e.slot >= 0 && ruinShown(e.ended, book.worldYear)) {
        this.add(e.homeSys, wreckOf(e, hueOrFixed(hues, e.id)))
      }
    }
  }

  /* One seat a world: the living come before the ended, the last ended before the earlier. */
  private add(sys: number, seat: StationSeat): void {
    const here = this.homes.get(sys)
    if (seat.looks.length === 0 || here?.some((s) => s.slot === seat.slot) === true) {
      return
    }
    if (here === undefined) {
      this.homes.set(sys, [seat])
    } else {
      here.push(seat)
    }
  }
}

function seatOf(info: CivInfo, hue: number, phase: number, year: number): StationSeat {
  const born = info.seatHost === info.homeHost && info.seatSlot === info.slot
  const native = info.parent < 0
  const ring = born ? Math.min(1, Math.max(0, info.ring)) : 0
  const looks: readonly StationLook[] = stationsOf({
    stage: info.stage,
    years: year - info.stageYear,
    age: year - info.born,
    wealth: info.P,
    ring: info.ring,
    native,
    ice: (info.flags & CIV_FLAG.ice) !== 0,
    dark: civModeOf(info.pattern, phase) === CIV_MODE.dark,
    peak: info.peak,
    leapt: true,
  })
  return { civ: info.id, hue, slot: info.seatSlot, ring, settled: !native || !born, looks }
}

function wreckOf(e: Epitaph, hue: number): StationSeat {
  const looks = stationsOf({ stage: STAGE.ended, years: 0, age: 0, wealth: 0, ring: 0, native: e.parent < 0, ice: e.ice, dark: true, peak: e.peak, leapt: e.stars })
  return { civ: e.id, hue, slot: e.slot, ring: 0, settled: false, looks }
}
