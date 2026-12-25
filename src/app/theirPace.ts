import { SPEED_LADDER, stopOfYears } from '../speedLadder'
import { CIV, SALT, STAGE } from '../systems/civ/config'
import { expDraw } from '../systems/civ/draws'
import { YEARS_PER_GAME_SECOND } from '../systems/star'
import { WAR_LINGER_MS } from './theirPace.constants'

/* "Their pace" (LB-124 watch): the clock stop that lets a watched civilisation's next turning points arrive seconds apart. Every stop is a stop of the speed ladder, so the dock shows it like any pick.
   - Home stages play at the world lab's stops: the rise at about ten seconds for its predicted length, farming at 100 yr/s, the city age at 10 yr/s, the space age at 100 yr/s (1,000 under the ice, whose leap wait is five times longer).
   - The rise is the one stage whose end the page can know exactly: the sim draws its length from (seed, civ, born) with no pattern to bend it (systems/civ/home.ts foundMinds), so the stop gears down a decade at a time as the years left fall under half a second at the next stop, and farming starts at its own pace instead of passing inside the ease. The later home stages differ by a decade or less, so following the stage is enough.
   - While the civ's home world is at war (and WAR_LINGER_MS after), farming to the space age play no faster than 10 yr/s, so the war can be watched. A rising world fights none.
   - Among the stars the stop follows what the player sees: new moments of theirs per wall second over a window, with a dead band and a dwell, between 1x and a cap of 2x (LB-147: 5.6 Myr/s, so that the card can be read before it is over). */

export interface PaceCiv {
  id: number
  parent: number
  stage: number
  stageYear: number
  born: number
  ice: boolean
}

/* Ladder indices of the stops their pace uses, found by rate so a finer ladder keeps them. */
export const STOP = {
  yr10: stopOfYears(10),
  yr100: stopOfYears(100),
  kyr1: stopOfYears(1_000),
  quarter: SPEED_LADDER.indexOf(0.25),
  x1: SPEED_LADDER.indexOf(1),
  x2: SPEED_LADDER.indexOf(2),
} as const

const RISE_CRUISE_S = 10
const RAMP_S = 0.5
const RISE_SLACK_YEARS = 2000
const STAR_START = STOP.x2
const STAR_LOW = STOP.x1
const STAR_CAP = STOP.x2
const WINDOW_MS = 16000
const DWELL_MS = 8000
const BUSY_PER_S = 0.5
const QUIET_PER_S = 1 / 12

export function rateOfStop(stop: number): number {
  return SPEED_LADDER[Math.max(0, Math.min(SPEED_LADDER.length - 1, stop))]
}

/* The largest ladder stop whose rate in years a second is at or under `years`, or 0. */
export function stopAtMost(yearsPerSecond: number): number {
  let best = 0
  for (let k = 0; k < SPEED_LADDER.length; k++) {
    if (SPEED_LADDER[k] * YEARS_PER_GAME_SECOND <= yearsPerSecond) {
      best = k
    }
  }
  return best
}

/* The world year the rise of a minds-born civ ends, exactly as the sim schedules it; null for a civ not rising from its own minds. */
export function riseEndOf(seed: number, civ: PaceCiv): number | null {
  if (civ.stage !== STAGE.rising || civ.parent >= 0 || civ.stageYear !== civ.born) {
    return null
  }
  const need = CIV.riseBase + expDraw(seed, civ.id, civ.born, SALT.rise, CIV.riseMean)
  return civ.born + Math.max(1, Math.ceil(need))
}

function homeStop(civ: PaceCiv): number {
  switch (civ.stage) {
    case STAGE.settled:
      return STOP.yr100
    case STAGE.worldwide:
      return STOP.yr10
    case STAGE.spacefaring:
      return civ.ice ? STOP.kyr1 : STOP.yr100
    default:
      return STOP.quarter
  }
}

export class TheirPace {
  private civ = -1
  private stage = -1
  private stop: number = STAR_START
  private cruise: number = STOP.quarter
  private changedAt = 0
  private readonly seen: number[] = []
  private warUntil = Number.NEGATIVE_INFINITY
  private war = false

  constructor(private readonly seed: number) {}

  /* Forget the last civ: the next choice starts fresh. */
  reset(): void {
    this.civ = -1
    this.stage = -1
    this.seen.length = 0
    this.warUntil = Number.NEGATIVE_INFINITY
    this.war = false
  }

  /* True when the last stop chosen was a war's, the linger after it included. */
  get slowedForWar(): boolean {
    return this.war
  }

  /* A moment told for the watched civ, at wall time `at` (ms). */
  noteShown(at: number): void {
    this.seen.push(at)
  }

  /* The stop for the civ at `year`, wall time `at` in ms; `atWar` says its home world has a war on. Never flaps: home stages only gear down inside a stage (a war's stop ends only after its linger), and among the stars a change waits out the dwell and the dead band. */
  choose(civ: PaceCiv, year: number, at: number, atWar = false): number {
    if (civ.id !== this.civ) {
      this.warUntil = Number.NEGATIVE_INFINITY
    }
    if (atWar) {
      this.warUntil = at + WAR_LINGER_MS
    }
    const stop = this.peaceStop(civ, year, at)
    this.war = civ.stage >= STAGE.settled && civ.stage <= STAGE.spacefaring && at < this.warUntil
    return this.war ? Math.min(stop, STOP.yr10) : stop
  }

  private peaceStop(civ: PaceCiv, year: number, at: number): number {
    const fresh = civ.id !== this.civ || civ.stage !== this.stage
    if (fresh) {
      this.civ = civ.id
      this.stage = civ.stage
      this.changedAt = at
      this.seen.length = 0
    }
    if (civ.stage === STAGE.starfaring || civ.stage === STAGE.inward) {
      return this.amongStars(fresh, at)
    }
    if (civ.stage !== STAGE.rising) {
      this.stop = homeStop(civ)
      return this.stop
    }
    const end = riseEndOf(this.seed, civ)
    if (end === null || year > end + RISE_SLACK_YEARS) {
      this.stop = STOP.quarter
      return this.stop
    }
    const left = Math.max(0, end - year)
    if (fresh) {
      this.cruise = Math.max(STOP.yr100, Math.min(STOP.x1, stopAtMost(left / RISE_CRUISE_S)))
      this.stop = this.cruise
    }
    const ramp = Math.max(STOP.yr100, stopAtMost(left / RAMP_S))
    this.stop = Math.min(this.stop, this.cruise, ramp)
    return this.stop
  }

  private amongStars(fresh: boolean, at: number): number {
    if (fresh) {
      this.stop = STAR_START
      return this.stop
    }
    while (this.seen.length > 0 && at - this.seen[0] > WINDOW_MS) {
      this.seen.shift()
    }
    const since = at - this.changedAt
    if (since < DWELL_MS) {
      return this.stop
    }
    const span = Math.min(WINDOW_MS, since) / 1000
    const perSecond = this.seen.length / span
    if (perSecond > BUSY_PER_S && this.stop > STAR_LOW) {
      this.stop--
      this.changedAt = at
      this.seen.length = 0
    } else if (perSecond < QUIET_PER_S && since >= WINDOW_MS && this.stop < STAR_CAP) {
      this.stop++
      this.changedAt = at
      this.seen.length = 0
    }
    return this.stop
  }
}
