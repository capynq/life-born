import { CloseHole } from './closeHole'
import { CloseStar } from './closeStar'
import { displayPeriodS } from './closeStarLook'
import { pulsarDisplayPeriodS } from './closeRemnant'

const MAX_STEP_S = 0.1
const JET_RISE_PER_S = 1.2
const JET_FALL_PER_S = 0.5
const TAU = 2 * Math.PI

/* What a self close-up keeps between frames: the surface renderers with their caches and the clocks that must not jump when the sim changes a period (a meal, a giant swelling): the rotation phase is integrated each frame from the display period, and a hole's jet and wind fade in and out instead of switching. */
export class SelfRigs {
  readonly star = new CloseStar()
  /* The companion of a swarmed close pair. */
  readonly twin = new CloseStar()
  readonly hole = new CloseHole()
  private phaseNow = 0
  private lastTime: number | null = null
  private jetNow = 0
  private windNow = 0
  private holeId = -1

  get phase(): number {
    return this.phaseNow
  }

  get jet(): number {
    return this.jetNow
  }

  get wind(): number {
    return this.windNow
  }

  advance(realTime: number, omega: number, periodTrue: number, remnant: boolean, jetOn: boolean, windOn: boolean): void {
    const last = this.lastTime
    this.lastTime = realTime
    const dt = last === null ? 0 : Math.min(MAX_STEP_S, Math.max(0, realTime - last))
    const display = remnant ? pulsarDisplayPeriodS(periodTrue) : displayPeriodS(periodTrue)
    if (omega !== 0 && Number.isFinite(display)) {
      this.phaseNow = (this.phaseNow + (Math.sign(omega) * dt * TAU) / display) % TAU
    }
    this.jetNow = jetOn ? Math.min(1, this.jetNow + dt * JET_RISE_PER_S) : Math.max(0, this.jetNow - dt * JET_FALL_PER_S)
    this.windNow = windOn ? Math.min(1, this.windNow + dt * JET_RISE_PER_S) : Math.max(0, this.windNow - dt * JET_FALL_PER_S)
  }

  /* A hole that becomes the subject starts with the jet it already has on the map, not from nothing; its wind rises from nothing, as the map draws none. */
  settleHole(id: number, jetOn: boolean): void {
    if (id !== this.holeId) {
      this.holeId = id
      this.jetNow = jetOn ? 1 : 0
      this.windNow = 0
    }
  }

  resetClock(): void {
    this.lastTime = null
  }
}
