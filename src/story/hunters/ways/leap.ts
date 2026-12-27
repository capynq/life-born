import { mix, smooth, turnTo } from '../../base/math'
import { wayTo, type Beast } from '../../beasts/herd/beast'
import { steps } from '../../beasts/herd/footing'
import { FORE, WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { apart } from '../../village/lay/lie'
import { LEAP } from '../hunters.constants'
import type { Field, Him } from './field'
import { stares } from './sneak'

export type Came = 'on' | 'missed' | 'caught' | 'off'

/* One leap: it crouches over a place it has chosen, flies there whatever he does meanwhile, and stands open for a moment after. */
export class Leap {
  phase: 'winds' | 'flies' | 'open' = 'winds'
  /* 0 to 1 through this part of it. */
  share = 0
  readonly to: Cell
  private s = 0
  private v = 0
  private way = 0
  caught = false

  /* `takes`: it has him. */
  constructor(readonly who: Beast, { at, speed }: Him, private readonly takes: () => void) {
    /* It leaps to where he will be, if he goes on as he does. */
    const ahead = speed > LEAP.minds ? (LEAP.winds + LEAP.air) * LEAP.leads : 0
    this.to = { col: at.col + at.vx * ahead, row: at.row + at.vy * ahead * FORE }
  }

  step(dt: number, field: Field): Came {
    const { who } = this
    if (who.led !== null || (field.him === null && this.phase === 'winds')) {
      return 'off'
    }
    this.s += dt
    this.share = Math.min(1, this.s / LEAP[this.phase === 'winds' ? 'winds' : this.phase === 'flies' ? 'air' : 'open'])
    if (this.phase === 'winds') {
      stares(dt, who, field, this.to, smooth(0, 0.5, this.share), true)
      who.yaw += Math.cos(this.s * LEAP.beats) * LEAP.sways * LEAP.beats * dt
      if (field.him?.torch === true || (this.share === 1 && Math.abs(turnTo(who.yaw, wayTo(who, this.to))) > 1.2)) {
        return 'off'
      }
      if (this.share === 1) {
        this.flies()
      }
      return 'on'
    }
    this.slides(dt, field)
    if (this.phase === 'flies') {
      if (!this.caught && this.has(field.him)) {
        this.caught = true
        this.takes()
      }
      if (this.share === 1) {
        this.phase = 'open'
        this.s = this.share = 0
      }
      return 'on'
    }
    who.crouch = mix(0.7, 0, this.share)
    this.v *= Math.exp(-dt * LEAP.slows)
    return this.share < 1 ? 'on' : this.caught ? 'caught' : 'missed'
  }

  private flies(): void {
    const { who, to } = this
    this.phase = 'flies'
    this.s = this.share = 0
    this.way = wayTo(who, to)
    this.v = (Math.min(LEAP.most, apart(who, to)) + LEAP.past) / LEAP.air
    who.yaw = this.way
    who.crouch = 0
    who.heeds = null
    who.jumps(LEAP.rises)
  }

  private has(him: Him | null): boolean {
    return him !== null && this.share > 0.6 && !him.rides && !him.at.aloft && !him.at.sits && apart(this.who, him.at) < LEAP.catch
  }

  private slides(dt: number, { land }: Field): void {
    const { who, way, v } = this
    const at = { col: who.col + Math.cos(way) * v * dt, row: who.row + Math.sin(way) * v * dt * FORE }
    who.speed = v * 0.6
    if (steps(land, who, at) && land.here.wet(at.col, at.row) <= WET.shallow) {
      who.col = at.col
      who.row = at.row
    } else {
      this.v = 0
    }
  }
}
