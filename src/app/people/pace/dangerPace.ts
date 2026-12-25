import { SPEED_LADDER, type SpeedControl } from '../../../ui/speed'
import { CLIMB_STEP_MS, DANGER_OVER_MS, END_BACK_MS } from '../view/peopleState.constants'
import { rateOfStop, STOP } from '../../theirPace'

export interface DangerPaceDeps {
  speed: Pick<SpeedControl, 'effective' | 'paused' | 'isLocked' | 'pickCount' | 'setRate'>
  syncSpeed(): void
  /* The clock is at this people's pace (watch mode): their pace takes the slowing in, and nothing is set here. */
  theirs(civ: number): boolean
  /* The worker or the hold already keeps the clock low. */
  held(): boolean
  /* Their end is near (peopleDanger.ts). */
  near(civ: number): boolean
  now(): number
  dropAtOnce(): void
}

export const SLOW_RATE = rateOfStop(STOP.quarter)

/* The clock on its way back: to which rate, from when on, and what it stands on as this module left it. `first`: the pick from before the player watched them, which leaving them always gives back. */
interface Way {
  to: number
  at: number
  rate: number
  picks: number
  waits: boolean
  first: boolean
}

/* The one slowing of the clock when the people on the card fall into real danger (LB-147): once for each danger, to 694 kyr/s, and never against the player: a speed they pick, or "run on", ends it for that danger. A danger that finds the clock paused, locked, held or slow already is still to come: it is done only once it slowed the clock or the player refused. What the game slowed goes back by itself, stop by stop: when the danger has passed, or END_BACK_MS after their end; not once the player touched the clock, paused it, or went on to something else in that time. */
export class DangerPace {
  /* The dangers that are done, with when each people was last seen in it. */
  private readonly done = new Map<number, number>()
  /* The danger on the card that has not slowed the clock yet, and the player's picks as it began. */
  private open: { civ: number; picks: number } | null = null
  private slow: { civ: number; back: number; own: boolean; picks: number } | null = null
  private way: Way | null = null

  constructor(private readonly d: DangerPaceDeps) {}

  slowed(civ: number): boolean {
    return this.slow?.civ === civ
  }

  /* The player's own pace while the clock is slowed or on its way back, for a save; null when the clock is theirs. */
  get resting(): number | null {
    return this.way?.to ?? (this.slow?.own === true ? this.slow.back : null)
  }

  /* The key: the clock runs on, for this danger. */
  runOn(): void {
    this.giveBack()
  }

  /* The player wants another pace while they are in danger: it does not slow the clock any more. */
  refuse(civ: number): void {
    if (this.d.near(civ)) {
      this.done.set(civ, this.d.now())
      this.open = null
    }
  }

  /* The player goes on to something else: a clock still slow from an end stays as it is. */
  chosen(): void {
    const { way } = this
    if (way?.waits === true) {
      this.way = null
      if (way.first) {
        this.set(way.to)
      }
    }
  }

  /* The player starts to watch these people: the pick comes back first, so that watching gives back the right one later, and their pace takes the slowing over. */
  handOver(civ: number): void {
    const { slow, way } = this
    this.way = null
    if (way !== null && this.untouched(way)) {
      this.set(way.to)
    }
    if (slow?.own === true) {
      this.giveBack()
      if (slow.civ === civ) {
        this.slow = { ...slow, own: false }
      }
    }
  }

  /* The people the player watched at their pace are gone: the pick from before that comes back like after a danger. */
  watchedEnded(before: number): void {
    const { speed } = this.d
    this.slow = null
    this.way = null
    if (speed.paused || before < speed.effective) {
      this.set(before)
    } else if (before > speed.effective) {
      this.way = { to: before, at: this.d.now() + END_BACK_MS, rate: speed.effective, picks: speed.pickCount, waits: true, first: true }
    }
  }

  /* Each tick, with the people on the card (-1 for none); `ended`: they are gone. */
  step(civ: number, ended: boolean): void {
    const { slow, d } = this
    const at = d.now()
    if (slow !== null) {
      if (slow.own && (d.speed.effective !== SLOW_RATE || d.speed.pickCount !== slow.picks)) {
        this.slow = null
      } else if (slow.civ === civ && ended) {
        this.slow = null
        this.goBack(slow.back, at + END_BACK_MS, true)
      } else if (!slow.own && !d.theirs(slow.civ)) {
        this.slow = null
      }
    }
    this.pass(at)
    if (this.slow !== null && this.slow.civ !== civ) {
      this.giveBack()
    }
    if (civ >= 0 && !ended && d.near(civ)) {
      this.enter(civ, at)
    } else {
      this.open = null
      if (this.slow !== null && !d.speed.paused && !this.done.has(civ)) {
        const { back, own } = this.slow
        this.slow = null
        if (own) {
          this.goBack(back, at, false)
        }
      }
    }
    this.climb(at)
  }

  /* A danger is over once they have been out of it for a while, on the card or not. */
  private pass(at: number): void {
    for (const [civ, seen] of this.done) {
      if (this.d.near(civ)) {
        this.done.set(civ, at)
      } else if (at - seen >= DANGER_OVER_MS) {
        this.done.delete(civ)
      }
    }
  }

  private enter(civ: number, at: number): void {
    const { d } = this
    const { speed } = d
    if (this.done.has(civ)) {
      return
    }
    const own = !d.theirs(civ)
    if (this.open?.civ !== civ || !own) {
      this.open = { civ, picks: speed.pickCount }
    } else if (speed.pickCount !== this.open.picks) {
      this.refuse(civ)
      return
    }
    if (speed.paused || speed.isLocked || d.held() || speed.effective <= SLOW_RATE) {
      return
    }
    const { way } = this
    this.way = null
    this.open = null
    const back = way !== null && this.untouched(way) ? way.to : speed.effective
    d.dropAtOnce()
    if (own) {
      this.set(SLOW_RATE)
    }
    this.done.set(civ, at)
    this.slow = { civ, back, own, picks: speed.pickCount }
  }

  private giveBack(): void {
    const { slow, d } = this
    this.slow = null
    if (slow?.own === true && d.speed.effective === SLOW_RATE) {
      this.set(slow.back)
    }
  }

  private goBack(to: number, at: number, waits: boolean): void {
    const { effective, pickCount } = this.d.speed
    if (effective === SLOW_RATE && to > effective) {
      this.way = { to, at, rate: effective, picks: pickCount, waits, first: false }
    }
  }

  private untouched(way: Way): boolean {
    const { speed } = this.d
    return !speed.paused && !speed.isLocked && speed.effective === way.rate && speed.pickCount === way.picks
  }

  private climb(at: number): void {
    const { way, d } = this
    if (way === null) {
      return
    }
    if (!this.untouched(way)) {
      this.way = null
      if (way.first && d.speed.paused) {
        this.set(way.to)
      }
      return
    }
    if (at < way.at || d.held()) {
      return
    }
    this.set(SPEED_LADDER.find((rate) => rate > way.rate && rate < way.to) ?? way.to)
    const { effective, pickCount } = d.speed
    this.way = effective >= way.to || effective === way.rate ? null : { to: way.to, at: at + CLIMB_STEP_MS, rate: effective, picks: pickCount, waits: false, first: way.first }
  }

  private set(rate: number): void {
    this.d.speed.setRate(rate)
    this.d.syncSpeed()
  }
}
