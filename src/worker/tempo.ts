import type { Region } from '../engine/region'
import { surfaceRung } from '../features/acts/frame'
import { civStateOf } from '../features/civs/state'
import { STAGE } from '../systems/civ/config'
import { YEARS_PER_GAME_SECOND } from '../systems/star'
import type { FrameData, ToWorker } from './protocol'
import { REST_FRAME_HZ, REST_RATE, REST_SAVE_YEARS, RUN_FRAME_HZ, RUN_SLICE_MS } from './tempo.constants'

interface Run {
  from: number
  /* The year the page asked for; `to` comes forward from it when a people rises. */
  asked: number
  to: number
  /* Game-s per wall second, Infinity for as fast as the machine goes. */
  rate: number
  arrived: boolean
  /* Life has stood on the awaited world during this run. */
  lived?: boolean
  /* The world whose people the run waits for. */
  people: { sysId: number; slot: number } | undefined
}

/* The page's two ways past the speed ladder (Story): a ship's clock while the pilot is about, and a run that goes on to a year and holds there. Pacing only, never sim state: a reload forgets it. */
export class Tempo {
  private rest = false
  private run: Run | null = null

  /* True when the message changed the tempo: a page may say again what already holds. */
  take(message: Extract<ToWorker, { type: 'rest' | 'runTo' }>, now: number): boolean {
    return message.type === 'rest' ? this.setRest(message.on) : this.setRun(message, now)
  }

  private setRest(on: boolean): boolean {
    const released = on && this.run?.arrived === true
    const changed = released || on !== this.rest
    this.rest = on
    if (released) {
      this.run = null
    }
    return changed
  }

  /* `yearsPerSecond` left out runs as fast as the machine goes; a null year calls a run off. The same year and world again is the same run: it takes a new rate on the way and stays arrived once there. */
  private setRun({ year, yearsPerSecond, people }: Extract<ToWorker, { type: 'runTo' }>, now: number): boolean {
    const { run } = this
    if (year === null || !Number.isFinite(year)) {
      this.run = null
      return run !== null
    }
    const asked = Math.floor(year)
    const rate = yearsPerSecond !== undefined && yearsPerSecond > 0 ? yearsPerSecond / YEARS_PER_GAME_SECOND : Infinity
    if (run !== null && run.asked === asked && run.people?.sysId === people?.sysId && run.people?.slot === people?.slot) {
      if (run.arrived || run.rate === rate) {
        return false
      }
      run.rate = rate
      return true
    }
    this.run = { from: now, asked, to: asked, rate, arrived: now > asked, people }
    return true
  }

  /* A run that waits for a world's people ends with their first villages: when they rise, its year comes forward to the end of their rising. It also ends when the life it saw there is lost, so the pilot wakes to that; a later run is a run like any other. Asked after every step, as a rising lasts some millions of years. */
  meet(region: Region): void {
    const run = this.run
    if (run?.people === undefined) {
      return
    }
    const { sysId, slot } = run.people
    const rung = surfaceRung(region, sysId, slot)
    if (rung <= 0) {
      if (run.lived === true) {
        run.to = Math.min(run.to, region.civ?.yearAt(region.steps) ?? run.to)
      }
      return
    }
    run.lived = true
    const world = civStateOf(region).world
    for (const id of world?.live ?? []) {
      const civ = world!.civs[id]
      if (civ.stage === STAGE.rising && civ.slot === slot && world!.graph.sys[civ.home] === sysId) {
        /* One past the stage key: a run stops before the keys of its last year. */
        run.to = Math.min(run.to, civ.stageYear + Math.ceil(civ.need) + 1)
      }
    }
  }

  /* The host tells the year after each advance, and the year the next step lands on. A run arrives once that step is past its year: a slice that ran out one step short of it still owes the step. */
  note(year: number, nextStep: number | null): void {
    if (this.run !== null && year >= this.run.to && (nextStep === null || nextStep > this.run.to)) {
      this.run.arrived = true
    }
  }

  /* True while the page's tempo, not the speed ladder, sets the rate. */
  get active(): boolean {
    return this.run !== null || this.rest
  }

  get holding(): boolean {
    return this.run?.arrived === true
  }

  /* The rate asked for, in game-s per second: this tempo's while active, else the speed ladder's; pause stops either. A run that holds at its year asks for none. */
  asked(speed: number): number {
    if (speed <= 0 || !this.active) {
      return speed
    }
    if (this.run === null) {
      return REST_RATE
    }
    return this.run.arrived ? 0 : this.run.rate
  }

  /* The rate the clock runs at now, under the host's ceiling and, on the speed ladder, at its pace scale. */
  rateNow(speed: number, ceiling: number, paceScale: number): number {
    return this.active ? Math.min(this.asked(speed), ceiling) : speed * paceScale
  }

  /* Whether the world's years since the last save are worth another one. */
  moved(year: number, savedAt: number, commanded: boolean): boolean {
    const resting = this.run === null && this.rest
    return resting ? commanded || year - savedAt >= REST_SAVE_YEARS : year > savedAt
  }

  /* The year the clock may not pass: the run's, or `other` when that comes first. */
  hold(other: number): number {
    return this.run === null ? other : Math.min(other, this.run.to)
  }

  frameHz(ladder: number): number {
    if (this.run !== null && !this.run.arrived) {
      return RUN_FRAME_HZ
    }
    return this.active ? REST_FRAME_HZ : ladder
  }

  sliceMs(ladder: number): number {
    return this.run !== null && !this.run.arrived ? RUN_SLICE_MS : ladder
  }

  fillFrame(frame: FrameData): void {
    frame.runTo = this.run?.to ?? -1
    frame.runFrom = this.run?.from ?? 0
  }
}
