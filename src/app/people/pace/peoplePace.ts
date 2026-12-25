import { STAGE } from '../../../systems/civ/config'
import type { SpeedControl } from '../../../ui/speed'
import type { CivInfo } from '../../civBook'
import type { CivHold } from '../../civHold'
import { SLOW_RATE, type DangerPace } from './dangerPace'
import type { PaceState } from '../view/peopleKeys'
import { rateOfStop, STOP } from '../../theirPace'
import type { WatchMode } from '../../watchMode'

export interface PeoplePaceDeps {
  speed: SpeedControl
  syncSpeed(): void
  mode: Pick<WatchMode, 'watched' | 'paceMode' | 'backToTheirPace' | 'theirRate'>
  hold: Pick<CivHold, 'info' | 'released' | 'lookedCiv' | 'release' | 'again'>
  danger: DangerPace
}

export interface PaceOffer {
  state: PaceState
  press(): void
}

/* What the clock key of the people's card offers now (LB-147): out of a danger's slowing, to the slow pace, or on again. */
export class PeoplePace {
  /* The clock the player slowed down from. */
  private fast = rateOfStop(STOP.x1)

  constructor(private readonly d: PeoplePaceDeps) {}

  of(info: CivInfo): PaceOffer {
    const { speed, mode, hold, danger } = this.d
    if (speed.paused) {
      return { state: { kind: 'still' }, press: () => this.set(() => speed.togglePause()) }
    }
    if (danger.slowed(info.id)) {
      return { state: { kind: 'slowed' }, press: () => danger.runOn() }
    }
    const watched = mode.watched === info.id
    const theirs = watched && mode.paceMode === 'theirs'
    const held = hold.info
    if (held !== null && held.civ === info.id) {
      return { state: { kind: 'run', rate: held.pick }, press: () => this.runOn(info.id, () => hold.release()) }
    }
    const home = info.stage !== STAGE.starfaring
    if (watched && !theirs && (home || speed.effective <= SLOW_RATE)) {
      const rate = mode.theirRate
      if (rate < speed.effective) {
        return { state: { kind: 'theirs' }, press: () => mode.backToTheirPace() }
      }
      if (rate > speed.effective) {
        return { state: { kind: 'run', rate }, press: () => this.runOn(info.id, () => mode.backToTheirPace()) }
      }
    }
    if (home && hold.released && hold.lookedCiv === info.id) {
      return { state: { kind: 'theirs' }, press: () => this.set(() => hold.again()) }
    }
    if (speed.effective > SLOW_RATE) {
      return {
        state: { kind: 'slow', rate: SLOW_RATE },
        press: () => {
          this.fast = speed.effective
          this.set(() => speed.setRate(SLOW_RATE))
        },
      }
    }
    const next = speed.effective < SLOW_RATE ? SLOW_RATE : Math.max(rateOfStop(STOP.x1), this.fast)
    return {
      state: { kind: 'run', rate: next },
      press: () => this.runOn(info.id, () => {
        speed.setRate(next)
        if (hold.lookedCiv === info.id) {
          /* Else the hold takes the clock back below the rate the key told. */
          hold.release()
        }
      }),
    }
  }

  private runOn(civ: number, change: () => void): void {
    this.d.danger.refuse(civ)
    this.set(change)
  }

  private set(change: () => void): void {
    change()
    this.d.syncSpeed()
  }
}
