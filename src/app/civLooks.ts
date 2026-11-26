import type { HueBook } from '../render/civHues'
import { CIV_HUES, HUE_ORDER } from '../render/civInk'
import { CIV_FLAG } from '../features/civs/frame'
import { STAGE } from '../systems/civ/config'
import { CIV_MODE, civModeOf, type CivLook } from '../surface/civLook'
import type { CivBook, CivInfo, Epitaph } from './civBook'

/* What a civilisation looks like on a world's globe (LB-9 C6, design 1.2): the page reads it from the civ tables and hands the look to the globe. A homeworld shows its civ's stage, its cover and its pattern; a world a civ has settled shows a lighter version; a world whose civ ended shows ruins. */
const SLOTS = 8
const COLONY_COVER = 0.2

export interface CivLooksDeps {
  book: CivBook
  hues: Pick<HueBook, 'hueOf'>
  /* Each civ's pattern phase, from the events (civRows does not carry it; a resumed run starts at the first). */
  phase: ReadonlyMap<number, number>
}

const keyOf = (hostId: number, slot: number): number => hostId * SLOTS + slot

export class CivLooks {
  private rev = -1
  private readonly homes = new Map<number, CivInfo>()
  private readonly lights = new Map<number, number>()
  private readonly ended = new Map<number, Epitaph[]>()
  private readonly colonies = new Map<string, number>()

  constructor(private readonly d: CivLooksDeps) {}

  /* The civ's hue on the map, or a fixed one from its id while the map has given it none. */
  private hueOf(civ: number): number {
    const hue = this.d.hues.hueOf(civ)
    return hue >= 0 ? hue : HUE_ORDER[civ % CIV_HUES]
  }

  private index(): void {
    const { book } = this.d
    if (book.rev === this.rev) {
      return
    }
    this.rev = book.rev
    this.homes.clear()
    this.lights.clear()
    this.ended.clear()
    this.colonies.clear()
    for (const info of book.civs.values()) {
      if (info.homeHost >= 0 && info.slot >= 0) {
        this.homes.set(keyOf(info.homeHost, info.slot), info)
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
      }
    }
  }

  /* The look of planet `planet` around host `hostId` in system `sysId`, or undefined for a world no civ marks. `colonyWorld(exclude)` names the one world of this system a settling civ lights (the planet index, or -1), leaving `exclude` out. */
  markOf(hostId: number, sysId: number, planet: number, colonyWorld: (exclude: number) => number): CivLook | undefined {
    this.index()
    const home = this.homes.get(keyOf(hostId, planet))
    if (home !== undefined) {
      return this.homeLook(home)
    }
    const ruin = this.ruinLook(hostId, sysId, planet)
    if (ruin !== undefined) {
      return ruin
    }
    const row = this.lights.get(sysId)
    if (row === undefined) {
      return undefined
    }
    const info = this.d.book.civs.get(this.d.book.civ[row])
    if (info === undefined || info.stage < STAGE.starfaring || info.stage > STAGE.inward) {
      return undefined
    }
    const exclude = info.homeHost === hostId ? info.slot : -1
    const memo = `${hostId}:${exclude}`
    let world = this.colonies.get(memo)
    if (world === undefined) {
      world = colonyWorld(exclude)
      this.colonies.set(memo, world)
    }
    if (world !== planet) {
      return undefined
    }
    return { stage: info.stage, hue: this.hueOf(info.id), cover: COLONY_COVER * this.d.book.share[row], mode: CIV_MODE.calm, ice: false, colony: true }
  }

  private homeLook(info: CivInfo): CivLook | undefined {
    if (info.stage < STAGE.settled || info.stage > STAGE.inward) {
      return undefined
    }
    return { stage: info.stage, hue: this.hueOf(info.id), cover: info.cover, mode: civModeOf(info.pattern, this.d.phase.get(info.id) ?? 0), ice: (info.flags & CIV_FLAG.ice) !== 0, colony: false }
  }

  /* An ended civ leaves ruins on its home world, when the page saw the slot it lived on (an epitaph has the system and not the world, so a civ that ended before this page loaded leaves none). */
  private ruinLook(hostId: number, sysId: number, planet: number): CivLook | undefined {
    for (const e of this.ended.get(sysId) ?? []) {
      const home = this.d.book.homeOf.get(e.id)
      if (home !== undefined && home.host === hostId && home.slot === planet) {
        return { stage: STAGE.ended, hue: this.hueOf(e.id), cover: 0, mode: CIV_MODE.calm, ice: false, colony: false }
      }
    }
    return undefined
  }
}
