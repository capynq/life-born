import { CIV_FLAG } from '../features/civs/frame'
import { CIV, STAGE, TP } from '../systems/civ/config'
import { YEARS_PER_GAME_SECOND } from '../systems/star'
import { civTitle } from '../names/civNames'
import type { CivHoldView } from '../ui/clockDock'
import { indexOfId } from '../ui/selection'
import type { FrameData } from '../worker/protocol'
import type { CivBook, CivInfo } from './civBook'
import { civPlaceOf } from './civCard'
import { AGE_WORDS, UNKNOWN_AGE_WORDS, WAR_WORDS } from './civHold.constants'
import { rateOfStop, riseEndOf, TheirPace, type PaceCiv } from './theirPace'

/* The hold for the civilisation you look at (LB-128, the owner's answer to question 6). While a civ's home world or home star is selected and it is in its fast ages (its home stages, from minds to the leap, where the coming age would pass in under FAST_S at the pick), the clock is held at their pace's rate for the stage. PaceControl reads `rate()` through its one hold hook as min(pick, hold).
   - Off while watch mode runs (it sets the pick itself), while the opening, the tour or a finale holds the clock, and after the end.
   - While their home world is at war the hold is no faster than 10 yr/s (TheirPace), and the dock says it is for a war.
   - A stage that outstays STALE times its usual length, and a space age waiting on its leap, are not fast: the hold lets go.
   - A pick the player makes while held (a key, the slider, a band jump) wins: the hold stays off until the selection changes. `release()` does the same for the dock's mark. */

export const FAST_S = 3
const STALE = 3
const MEAN_FARMS = CIV.farmBase + CIV.farmMean
const MEAN_CITIES = (CIV.industry[0] + CIV.industry[1]) / 2
const MEAN_SPACE = CIV.leapBase + CIV.leapMean
const RISE_SLACK_YEARS = 2000
const LOOKED_ROLES: ReadonlySet<string> = new Set(['seat', 'home', 'homeStar'])

export interface CivHoldDeps {
  seed: number
  book: CivBook
  client: { readonly latest: FrameData | null }
  selector: { snapshot(): { star: number | null; planet: string | null; galaxy: number | null }; readonly planet: { index: number } | null }
  speed: { readonly effective: number; readonly isLocked: boolean; readonly pickCount: number }
  watching(): boolean
  busy(): boolean
  now(): number
  /* True while the civ's home world has a war on; absent means never. */
  atWar?(civ: number): boolean
  /* Called when a war beginning lowers a hold already in force (PaceControl.dropAtOnce). */
  dropAtOnce?(): void
}

export interface HoldInfo {
  civ: number
  stage: number
  /* The rate held at, in game-s a second; the pick it holds below. */
  rate: number
  pick: number
  /* The rate is a war's (TheirPace), not only the age's. */
  war: boolean
}

function paceCivOf(info: CivInfo): PaceCiv {
  return { id: info.id, parent: info.parent, stage: info.stage, stageYear: info.stageYear, born: info.born, ice: (info.flags & CIV_FLAG.ice) !== 0 }
}

/* The usual length in years of the age that is on or coming: a rise is read by the farming age it leads to, since farms to spaceflight is what passes in a blink. */
export function comingAgeYears(info: Pick<CivInfo, 'stage' | 'flags'>): number {
  const ice = (info.flags & CIV_FLAG.ice) !== 0
  switch (info.stage) {
    case STAGE.rising:
    case STAGE.settled:
      return MEAN_FARMS
    case STAGE.worldwide:
      return MEAN_CITIES
    default:
      return MEAN_SPACE * (ice ? CIV.leapIce : 1)
  }
}

/* True while the civ is in a home stage that has not outstayed its usual length, and not waiting on its leap. */
export function inFastAge(seed: number, info: CivInfo, year: number): boolean {
  if (info.stage < STAGE.rising || info.stage > STAGE.spacefaring) {
    return false
  }
  if (info.stage === STAGE.spacefaring && (info.tpMask & (1 << TP.leap)) !== 0) {
    return false
  }
  if (info.stage === STAGE.rising) {
    const end = riseEndOf(seed, paceCivOf(info))
    return end === null ? year - info.stageYear < STALE * (CIV.riseBase + CIV.riseMean) : year <= end + RISE_SLACK_YEARS
  }
  return year - info.stageYear < STALE * comingAgeYears(info)
}

export class CivHold {
  private readonly pace: TheirPace
  private key = ''
  private civ = -1
  private civCount = -1
  private suppressed = false
  private picksSeen = -1
  private memo: { frame: FrameData | null; key: string; picks: number; rev: number; off: boolean } | null = null
  private held: HoldInfo | null = null

  constructor(private readonly d: CivHoldDeps) {
    this.pace = new TheirPace(d.seed)
  }

  /* PaceControl's hold: the rate to hold at, or null. */
  rate(): number | null {
    this.refresh()
    return this.held?.rate ?? null
  }

  /* The hold in force, below the pick, or null. */
  get info(): HoldInfo | null {
    this.refresh()
    return this.held
  }

  /* What the dock says about the hold: who it is for and the age it slows for. */
  get view(): CivHoldView | null {
    const info = this.info
    return info === null ? null : { rate: info.rate, who: civTitle(this.d.seed, info.civ), age: info.war ? WAR_WORDS : (AGE_WORDS[info.stage] ?? UNKNOWN_AGE_WORDS) }
  }

  /* The civ looked at while it is in its fast ages (-1 for none), as of the last refresh: its home world is the one to keep current, so a war there is seen. */
  get lookedCiv(): number {
    const info = this.d.book.civs.get(this.civ)
    return info !== undefined && inFastAge(this.d.seed, info, this.d.book.worldYear) ? this.civ : -1
  }

  get released(): boolean {
    return this.suppressed
  }

  /* The dock's mark: let go until the selection changes. */
  release(): void {
    this.suppressed = true
    this.held = null
  }

  /* Back to the hold after it was let go. */
  again(): void {
    this.suppressed = false
    this.memo = null
  }

  private refresh(): void {
    const { client, speed, book } = this.d
    const frame = client.latest
    const key = this.selectionKey()
    const pick = speed.effective
    const picks = speed.pickCount
    const off = this.d.watching() || this.d.busy() || speed.isLocked
    if (this.memo !== null && this.memo.frame === frame && this.memo.key === key && this.memo.picks === picks && this.memo.rev === book.rev && this.memo.off === off) {
      return
    }
    this.memo = { frame, key, picks, rev: book.rev, off }
    const looked = key !== this.key
    if (looked) {
      this.key = key
      this.suppressed = false
      this.pace.reset()
    }
    if (looked || book.civs.size !== this.civCount || (this.civ >= 0 && !book.civs.has(this.civ))) {
      this.civCount = frame === null ? -1 : book.civs.size
      this.civ = frame === null ? -1 : this.civOfSelection(frame)
    }
    const before = this.held
    this.held = null
    if (this.suppressed || off || this.civ < 0 || !(pick > 0)) {
      this.picksSeen = -1
      return
    }
    if (before !== null && this.picksSeen >= 0 && picks !== this.picksSeen) {
      this.suppressed = true
      this.picksSeen = -1
      return
    }
    const info = book.civs.get(this.civ)
    const year = book.worldYear
    if (info === undefined || !inFastAge(this.d.seed, info, year) || comingAgeYears(info) / (pick * YEARS_PER_GAME_SECOND) >= FAST_S) {
      this.picksSeen = -1
      return
    }
    const rate = rateOfStop(this.pace.choose(paceCivOf(info), year, this.d.now(), this.d.atWar?.(info.id) === true))
    if (rate >= pick) {
      this.picksSeen = -1
      return
    }
    this.picksSeen = picks
    const war = this.pace.slowedForWar
    if (war && before !== null && !before.war && before.civ === info.id && rate < before.rate) {
      this.d.dropAtOnce?.()
    }
    this.held = { civ: info.id, stage: info.stage, rate, pick, war }
  }

  private selectionKey(): string {
    const s = this.d.selector.snapshot()
    return `${s.star}|${s.planet}|${s.galaxy}`
  }

  private civOfSelection(frame: FrameData): number {
    const s = this.d.selector.snapshot()
    if (s.star === null) {
      return -1
    }
    const i = indexOfId(frame.id, frame.count, s.star)
    if (i < 0) {
      return -1
    }
    const sysId = frame.sysId[i] >= 0 ? frame.sysId[i] : frame.id[i]
    const place = civPlaceOf(this.d.book, sysId, frame.id[i], this.d.selector.planet?.index ?? null)
    return place !== null && LOOKED_ROLES.has(place.role) ? place.civ : -1
  }
}
