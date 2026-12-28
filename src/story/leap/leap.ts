import type { Blocked } from '../land/footing'
import { FORE } from '../land/ground/ground.constants'
import type { Here } from '../land/here'
import type { Pilot } from '../land/pilot/pilot'
import { EDGE } from '../land/pilot/pilot.constants'
import { CAUGHT } from '../yonder/yonder.constants'
import { canSail, sails } from '../suit/cloak/sail'
import { LEAP, PULL } from './leap.constants'

/* A way over the ground, right and toward the viewer, a unit long or 0. */
export interface Push {
  x: number
  y: number
}

/* A speed that never takes him past what room there is, behind him and before. */
const slowed = (v: number, back: number, on: number): number => Math.max(-back / LEAP.brake, Math.min(on / LEAP.brake, v))

/* One flight of the pilot through the air. His height is over the sea, so the ground may rise and fall under him. */
export class Leap {
  aloft = false
  /* How this world pulls. */
  pull: number = PULL.earth
  /* Less than 1 while he bears what lifts him. */
  weight = 1
  /* He would hold his cloak open. */
  opens = false
  private z = 0
  private vz = 0
  private age = 0

  private get falls(): number {
    return this.pull * this.weight
  }

  start(pilot: Pilot, here: Here, way: Push, speed: number, rise: number): void {
    this.aloft = true
    this.z = here.height(pilot.col, pilot.row) + pilot.climb
    this.vz = rise
    this.age = 0
    pilot.lift = rise / LEAP.rise
    pilot.vx = way.x * speed
    pilot.vy = way.y * speed
  }

  /* Seconds a leap over even ground takes, with the key held or not. */
  lasts(held: boolean): number {
    const up = LEAP.rise / this.falls
    const first = held ? LEAP.hold : 0
    return first + up + Math.sqrt((2 * (LEAP.rise * first + (LEAP.rise * up) / 2)) / this.falls)
  }

  /* One step of time; `holds`: the key is still down. How fast he comes down when he is there, else null. */
  step(dt: number, push: Push, holds: boolean, pilot: Pilot, here: Here, blocked: Blocked): number | null {
    this.age += dt
    const isOpen = this.opens && this.age > LEAP.hold && canSail(pilot)
    if (!isOpen) {
      this.steer(dt, push, pilot)
    }
    this.move(dt, pilot, here, blocked)
    if (!holds || this.age > LEAP.hold) {
      this.vz -= this.falls * dt
      this.age = Math.max(this.age, LEAP.hold)
    }
    if (isOpen) {
      this.vz = sails(dt, { vz: this.vz, pull: this.falls }, push, pilot)
    }
    this.z += this.vz * dt
    const ground = Math.max(CAUGHT, here.deep(pilot.col, pilot.row))
    this.z = Math.max(this.z, ground)
    pilot.climb = this.z - here.height(pilot.col, pilot.row)
    pilot.lift = this.vz / LEAP.rise
    pilot.gait = 0
    if (this.vz > 0 || this.z > ground) {
      return null
    }
    this.aloft = false
    return -this.vz
  }

  private steer(dt: number, { x, y }: Push, pilot: Pilot): void {
    if (x === 0 && y === 0) {
      return
    }
    const v = Math.max(LEAP.stand * 0.8, Math.hypot(pilot.vx, pilot.vy))
    const k = 1 - Math.exp(-dt * LEAP.steer)
    pilot.vx += (x * v - pilot.vx) * k
    pilot.vy += (y * v - pilot.vy) * k
    pilot.turn(pilot.vx, pilot.vy * FORE)
  }

  /* On through the air, along what is too high for him, and never past the edge of the made ground. */
  private move(dt: number, pilot: Pilot, here: Here, blocked: Blocked): void {
    const g = here.ground
    if (g === null) {
      return
    }
    const free = (col: number, row: number): boolean => col >= EDGE.x && row >= EDGE.top && col <= g.w - EDGE.x && row <= g.h - EDGE.foot && here.deep(col, row) <= this.z + LEAP.ledge && !blocked(col, row)
    pilot.vx = slowed(pilot.vx, pilot.col - EDGE.x, g.w - EDGE.x - pilot.col)
    pilot.vy = slowed(pilot.vy, (pilot.row - EDGE.top) / FORE, (g.h - EDGE.foot - pilot.row) / FORE)
    const col = pilot.col + pilot.vx * dt
    const row = pilot.row + pilot.vy * FORE * dt
    if (free(col, row)) {
      pilot.col = col
      pilot.row = row
    } else if (free(col, pilot.row)) {
      pilot.col = col
      pilot.vy = 0
    } else if (free(pilot.col, row)) {
      pilot.row = row
      pilot.vx = 0
    } else {
      pilot.vx = 0
      pilot.vy = 0
    }
  }
}
