import { CIV_FLAG } from '../../../features/civs/frame'
import { STAGE } from '../../../systems/civ/config'
import { PATTERN } from '../../../systems/civ/patterns'
import { PEOPLE_STATE, type PeopleStateId } from '../../../ui/people/peopleText'
import type { CivInfo } from '../../civBook'
import { dangerOf } from './peopleDanger'
import { ANY_MOMENT, NEAR_STEPS, NEAR_YEARS, ONE_WORLD, STATE_DWELL_MS } from './peopleState.constants'

/* What the page knows of them beside the civ's row: a war of their countries on the home world, stars lost a moment ago, and a brink just behind them. */
export interface Heard {
  worldWar: boolean
  losing: boolean
  /* They came through a brink a moment ago (cameThrough.ts). */
  through: boolean
}

const STAGE_STATE: Partial<Record<number, PeopleStateId>> = {
  [STAGE.rising]: 'rising',
  [STAGE.settled]: 'farms',
  [STAGE.worldwide]: 'cities',
  [STAGE.spacefaring]: 'space',
  [STAGE.starfaring]: 'stars',
  [STAGE.inward]: 'home',
}

const PATTERN_STATE: Partial<Record<number, PeopleStateId>> = {
  [PATTERN.famine]: 'famine',
  [PATTERN.plague]: 'plague',
  [PATTERN.war]: 'homeWar',
  [PATTERN.uprising]: 'uprising',
  [PATTERN.inwardUprising]: 'uprising',
  [PATTERN.homeGolden]: 'golden',
  [PATTERN.golden]: 'golden',
  [PATTERN.homeBoom]: 'homeBoom',
  [PATTERN.boom]: 'boom',
  [PATTERN.tradeBoom]: 'trade',
  [PATTERN.homeStagnation]: 'still',
  [PATTERN.stagnation]: 'still',
  [PATTERN.homeDark]: 'dark',
  [PATTERN.darkAge]: 'dark',
  [PATTERN.overreach]: 'overreach',
  [PATTERN.breakaway]: 'breakaway',
  [PATTERN.civilWar]: 'civilWar',
}

/* The second phase of a pattern is its other side: what comes after the boom or the dark age. */
const AFTER_STATE: Partial<Record<number, PeopleStateId>> = {
  [PATTERN.homeBoom]: 'bust',
  [PATTERN.overreach]: 'pullback',
  [PATTERN.tradeBoom]: 'shortage',
  [PATTERN.darkAge]: 'recover',
}

/* States whose words say that they lose nothing. */
const BELIED: ReadonlySet<PeopleStateId> = new Set(['stars', 'boom', 'still'])

/* The people they are at war with among the stars, or -1. */
export const foeOf = (info: Pick<CivInfo, 'foe'>): number => info.foe ?? -1

/* The one state a living people is in now, from the fixed list of peopleText.ts: the most pressing first. */
export function stateOf(info: CivInfo, heard: Heard): PeopleStateId {
  const danger = dangerOf(info)
  if (danger !== null) {
    return danger
  }
  if (heard.through) {
    return 'last'
  }
  if ((info.flags & CIV_FLAG.sunEnds) !== 0 && (info.stage === STAGE.inward || (info.stage === STAGE.starfaring && info.lights <= ONE_WORLD))) {
    return 'sun'
  }
  const now = ((info.flags & CIV_FLAG.after) !== 0 ? AFTER_STATE[info.pattern] : undefined) ?? PATTERN_STATE[info.pattern] ?? STAGE_STATE[info.stage] ?? 'stars'
  if (PEOPLE_STATE[now].mood !== 'warn') {
    if (foeOf(info) >= 0) {
      return 'war'
    }
    if (heard.worldWar) {
      return 'homeWar'
    }
  }
  return heard.losing && BELIED.has(now) ? 'losing' : now
}

/* Keeps the state on the card for a few seconds at any clock; a danger comes at once, so does a loss that denies the words there, and another people starts afresh. */
export class SteadyState {
  private civ = -1
  private shown: PeopleStateId = 'stars'
  private since = Number.NEGATIVE_INFINITY
  private told = { civ: -1, years: 0, at: 0 }

  /* Within how many years a people close to its end is gone, 0 for any moment: what is told never falls behind the truth, and stands still as long as the state does. A date that is no more keeps what was told last. */
  within(endIn: number, at: number): number {
    if (endIn < 0) {
      return this.told.civ === this.civ ? this.told.years : NEAR_YEARS
    }
    const now = endIn <= ANY_MOMENT ? 0 : (NEAR_STEPS.find((step) => endIn <= step) ?? NEAR_YEARS)
    if (this.civ !== this.told.civ || now > this.told.years || (now < this.told.years && at - this.told.at >= STATE_DWELL_MS)) {
      this.told = { civ: this.civ, years: now, at }
    }
    return this.told.years
  }

  pick(civ: number, now: PeopleStateId, at: number): PeopleStateId {
    if (now === this.shown && civ === this.civ) {
      return now
    }
    const danger = PEOPLE_STATE[now].mood === 'danger' && PEOPLE_STATE[this.shown].mood !== 'danger'
    const belied = now === 'losing' && BELIED.has(this.shown)
    if (civ !== this.civ || danger || belied || at - this.since >= STATE_DWELL_MS) {
      this.civ = civ
      this.shown = now
      this.since = at
    }
    return this.shown
  }
}
