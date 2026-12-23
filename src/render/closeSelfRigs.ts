import { CloseHole } from './closeHole'
import { CloseStar } from './closeStar'
import { displayPeriodS } from './closeStarLook'
import { starTime } from './starTime'

const MAX_STEP_S = 0.1
const TAU = 2 * Math.PI

/* What a self close-up keeps between frames: the surface renderers with their caches and the clock that must not jump when the sim changes a period (a meal, a giant swelling): the rotation phase is integrated each frame from the display period, on the stars' own clock, so a pause and reduced motion hold it. A hole and a neutron star keep theirs in remnantBook, which the map shares. */
export class SelfRigs {
  readonly star = new CloseStar()
  /* The companion of a swarmed close pair. */
  readonly twin = new CloseStar()
  readonly hole = new CloseHole()
  private phaseNow = 0
  private lastTime: number | null = null

  get phase(): number {
    return this.phaseNow
  }

  advance(realTime: number, omega: number, periodTrue: number): void {
    const now = starTime(realTime)
    const last = this.lastTime
    this.lastTime = now
    const dt = last === null ? 0 : Math.min(MAX_STEP_S, Math.max(0, now - last))
    const display = displayPeriodS(periodTrue)
    if (omega !== 0 && Number.isFinite(display)) {
      this.phaseNow = (this.phaseNow + (Math.sign(omega) * dt * TAU) / display) % TAU
    }
  }

  resetClock(): void {
    this.lastTime = null
  }
}
