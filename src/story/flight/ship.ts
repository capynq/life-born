import { clamp, mix, smooth, turnTo } from '../base/math'
import { Soft } from '../base/soft'
import { deepAt, fieldAt, openField, type Field } from '../system/field'
import { WAY } from './first/first.constants'
import type { StorySystem, World } from '../system/storySystem'
import { GAIT, PUSH, TURN } from './ship.constants'

/* What the pilot wants this moment, however it was said, and what her hurts make of it. */
export interface Wish {
  /* The push asked for in the plane, up to 1 long. */
  px: number
  py: number
  /* The heading asked for, or null to go by `turn`. */
  nose: number | null
  turn: number
  boost: number
  drift: boolean
  brake: number
  /* A long way to go: the burn reaches further. */
  far: boolean
  /* Which share of the open pace fits here, and whether she keeps to it: led, she sees to that herself. */
  gait: number
  eased: boolean
  /* Of the engine and the turning, how much is there. */
  push: number
  swing: number
  /* The weak nozzle draws her nose aside, and a hurt fin turns badly to its side. */
  pull: number
  lame: number
  side: number
}

export const restingWish = (): Wish => ({ px: 0, py: 0, nose: null, turn: 0, boost: 0, drift: false, brake: 0, far: false, gait: 1, eased: false, push: 1, swing: 1, pull: 0, lame: 1, side: 0 })

/* Her weight and way: the settled feel of the flight. */
export class Ship {
  x = 0
  y = 0
  vx = 0
  vy = 0
  heading = 0
  turn = 0
  readonly bank = new Soft(0, 7)
  /* What the engines do now, for the painter: main, side jets, brake jets, burn. */
  readonly main = new Soft(0, 14)
  readonly jet = new Soft(0, 14)
  readonly retro = new Soft(0, 14)
  readonly boost = new Soft(0, 6)
  readonly field: Field = openField()
  /* The world she is on her first way to. */
  mate: World | null = null

  /* Against what carries her: the world she is beside, or space. */
  get speed(): number {
    return Math.hypot(this.vx - this.field.vx, this.vy - this.field.vy)
  }

  /* Reads space where she is, for a ship just put somewhere. */
  feel(system: StorySystem): void {
    fieldAt(system, this.x, this.y, this.vx, this.vy, this.field, this.mate)
  }

  step(system: StorySystem, dt: number, w: Wish): void {
    this.feel(system)
    this.swing(dt, w)
    const f = this.field
    const c = Math.cos(this.heading)
    const s = Math.sin(this.heading)
    /* Beside something to lie at she goes on her smallest jets. */
    const main = mix(PUSH.main * w.gait, f.creep * PUSH.still, f.still)
    const fine = main / PUSH.main
    const push = Math.min(1, Math.hypot(w.px, w.py))
    const along = w.px * c + w.py * s
    const across = -w.px * s + w.py * c
    const burn = this.boost.step(w.boost * Math.max(0, along), dt)
    let rx = this.vx - f.vx
    let ry = this.vy - f.vy
    const more = burn * (w.far ? 2.2 : 1.35 * mix(GAIT.burn, 1, w.gait))
    const ahead = along > 0 ? along * main * (1 + more) * w.push : along * PUSH.side * fine * w.push
    let ax = c * ahead - s * across * PUSH.side * fine
    let ay = s * ahead + c * across * PUSH.side * fine
    /* Pushing against the way she goes brakes harder than pushing on. */
    const v = Math.hypot(rx, ry)
    const back = v > 1 ? Math.max(0, -(w.px * rx + w.py * ry) / v) : 0
    ax *= 1 + back * 0.7
    ay *= 1 + back * 0.7
    /* Grip: the part of her way that is not along the nose dies sooner, so she carves her turns; drifting lets it live. */
    const slide = -rx * s + ry * c
    const grip = w.drift ? 0 : (0.4 + 1.5 * push) * (1 - 0.6 * f.near) * dt
    rx += s * slide * grip
    ry -= c * slide * grip
    /* Beyond the worlds there is little to hold her: what she has won she keeps for long. */
    const deep = deepAt(system, this.x, this.y)
    const wide = mix(1, mix(0.12, 0.42, push), deep)
    const loose = w.drift ? 0.04 : mix(0.62, 0.58, push) + (1 - push) * 0.75 * (1 - smooth(10, 120, v))
    const glides = this.mate === null || w.drift ? 1 : mix(WAY.glides, 1, push)
    /* What is too fast for the place dies away, so that she comes to a world slowly by herself. */
    const fast = GAIT.engine * w.gait * (1 + more)
    const eases = w.eased && !w.drift ? GAIT.eases * mix(1, 0.4, burn) * smooth(1, 1.5, v / fast) * (1 - deep) : 0
    const keep = Math.exp(-(loose * wide * glides + eases + w.brake * 2.6 + f.air * (0.9 + (1 - push) * 1.3) + f.still * PUSH.still) * dt)
    const calm = mix(1, 0.5, f.air)
    const drawn = w.brake > 0.5 ? 0.3 : 1
    this.vx = f.vx + rx * keep + (ax * calm + f.ax * drawn) * dt
    this.vy = f.vy + ry * keep + (ay * calm + f.ay * drawn) * dt
    this.x += this.vx * dt
    this.y += this.vy * dt
    this.main.step(Math.max(0, along), dt)
    this.jet.step(across - this.turn * 0.12, dt)
    this.retro.step(Math.max(0, -along, w.brake * smooth(12, 80, v)), dt)
    this.bank.step(clamp(this.turn * 0.24 + across * 0.35, -0.85, 0.85), dt)
  }

  /* The nose has weight: it starts late, swings, and settles without a jerk. */
  private swing(dt: number, w: Wish): void {
    const drawn = w.pull * this.main.x * (1 + 0.5 * this.boost.x)
    const want = w.nose === null ? w.turn * TURN : clamp(turnTo(this.heading, w.nose) * 5.2, -4.2, 4.2) + drawn
    this.turn += (want - this.turn) * (1 - Math.exp(-dt * (w.nose === null && w.turn === 0 ? 11 : 8.5)))
    this.heading += this.turn * dt * w.swing * (this.turn * w.side > 0 ? w.lame : 1)
  }
}
