import { clamp } from '../../base/math'
import type { Spot } from '../plans/plan'
import { girth } from './growth'
import { HULL } from '../plans/yard.constants'
import { CRANE } from './yard.constants'

/* The crane that brings one plate after another to where they are at work. */
export class Crane {
  /* Where its tower stands on the upper way. */
  x: number
  loaded = true
  private drives = false
  private drop: number
  private waits = 0

  constructor(edge: number) {
    this.x = edge - CRANE.reach
    this.drop = this.low
  }

  private get low(): number {
    const x = this.x + CRANE.reach
    return HULL.y - girth(x) - CRANE.over - CRANE.cord
  }

  get hook(): Spot {
    return { x: this.x + CRANE.reach, y: this.drop }
  }

  /* The plate that hangs there for him to take. */
  get plate(): Spot | null {
    return this.loaded && Math.abs(this.drop - this.low) < 14 ? { x: this.x + CRANE.reach, y: this.drop + CRANE.cord } : null
  }

  /* He has the plate: the hook goes up for the next one. */
  take(): void {
    this.loaded = false
  }

  step(dt: number, edge: number): void {
    const off = edge - CRANE.reach - this.x
    this.drives = Math.abs(off) > (this.drives ? 1 : CRANE.slack)
    this.x += this.drives ? clamp(off, -CRANE.pace * dt, CRANE.pace * dt) : 0
    const to = this.loaded ? this.low : CRANE.up
    this.drop += clamp(to - this.drop, -CRANE.reels * dt, CRANE.reels * dt)
    this.waits = this.loaded || this.drop > to + 1 ? 0 : this.waits + dt
    this.loaded ||= this.waits > CRANE.waits
  }
}
