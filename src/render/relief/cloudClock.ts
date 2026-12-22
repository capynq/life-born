import { MAX_STEP_S, SKY_TURN_S } from './cloud.constants'

/* How far the weather has slid round its worlds, in turns. One clock for every picture of the page, stepped once a frame, so the map, the card and the close-up show the same sky. It runs by the wall, never faster than that, and only while the time of the world drawn moves, so a pause holds it, as reduced motion does. */
export class CloudClock {
  turns = 0
  private lastAt = Number.NaN
  private lastTime = Number.NaN

  step(time: number, atS: number, still: boolean): void {
    const dt = Number.isNaN(this.lastAt) ? 0 : Math.min(MAX_STEP_S, Math.max(0, atS - this.lastAt))
    const moves = time !== this.lastTime
    this.lastAt = atS
    this.lastTime = time
    if (moves && !still) {
      this.turns += dt / SKY_TURN_S
    }
  }
}

export const cloudClock = new CloudClock()

/* The step of the sky a globe of radius R shows: it is drawn again only when the clouds have moved a whole pixel. */
export function skyStep(turns: number, R: number): number {
  return Math.floor(turns * 2 * Math.PI * R)
}

export function turnsOfStep(step: number, R: number): number {
  return step / (2 * Math.PI * R)
}
