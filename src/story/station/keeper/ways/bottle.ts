import { clamp } from '../../../base/math'
import type { Spot } from '../../plans/plan'
import type { Solid } from '../../walk/solid'
import { BOTTLE, CLINKS, THROWN } from './ways.constants'

/* An old bottle that lies about: he takes it, throws it, and all of the metal hears where it strikes. */
export class Bottle {
  x: number
  y: number
  vx = 0
  vy = 0
  turn = 0
  /* In his hand; in that of the old one; or it has it for good. */
  his = false
  held = false
  gone = false
  /* It has been thrown, and the old one did not hear of it yet. */
  fresh = false

  constructor(private readonly on: Solid, private readonly lies: Spot) {
    this.x = lies.x
    this.y = lies.y
  }

  /* It lies there, or flies, and nobody has it. */
  get loose(): boolean {
    return !this.his && !this.held && !this.gone
  }

  get rests(): boolean {
    return this.loose && this.vx === 0 && this.vy === 0
  }

  near({ x, y }: Spot, r: number): boolean {
    return this.loose && Math.hypot(this.x - x, this.y - y) < r
  }

  take(): void {
    this.his = true
    this.vx = this.vy = 0
  }

  /* Before him in his hand. Where the wall is, nearer to him. */
  bears(him: Spot, left: boolean): void {
    for (let far: number = THROWN.hand.x; far >= 0; far--) {
      this.x = him.x + (left ? -far : far)
      this.y = him.y + THROWN.hand.y
      if (this.free(this.x, this.y)) {
        break
      }
    }
    this.turn = left ? 0.5 : -0.5
  }

  /* Out of his hand, wherever he is, softly down on what is under it; out there it would be gone, so it lies where he found it. */
  drops(): void {
    if (this.his) {
      this.his = false
      if (!this.free(this.x, this.y)) {
        Object.assign(this, { x: this.lies.x, y: this.lies.y })
      }
      for (let k = 0; k < BOTTLE.down && this.falls > 0 && this.free(this.x, this.y + 1); k++) {
        this.y++
      }
      this.turn = Math.PI / 2
    }
  }

  /* So fast it has to go to come by that place. */
  goes(to: Spot): Spot {
    const [dx, dy] = [to.x - this.x, to.y - this.y]
    const s = clamp(Math.hypot(dx, dy) / THROWN.pace, THROWN.least, THROWN.longest)
    const [vx, vy] = [dx / s, dy / s - (this.falls * s) / 2]
    const k = Math.min(1, BOTTLE.most / Math.hypot(vx, vy))
    return { x: vx * k, y: vy * k }
  }

  throwTo(to: Spot): void {
    const v = this.goes(to)
    this.his = false
    this.fresh = true
    this.vx = v.x
    this.vy = v.y
  }

  /* What pulls it down where it is. */
  get falls(): number {
    return this.on.weightAt(this.x, this.y) === 'none' ? 0 : BOTTLE.falls
  }

  private free(x: number, y: number): boolean {
    const { r } = BOTTLE
    return [[-r, 0], [r, 0], [0, -r], [0, r]].every(([i, j]) => this.on.within(x + i, y + j) && !this.on.hard(x + i, y + j))
  }

  /* `strikes`: it met something there, so fast. `body`: what stands in its way besides the walls. */
  step(dt: number, strikes: (at: Spot, reach: number) => void, body: (x: number, y: number) => boolean): void {
    if (!this.loose || (this.vx === 0 && this.vy === 0)) {
      return
    }
    const { falls } = this
    this.vy += falls * dt
    this.turn += this.vx * BOTTLE.spins * dt
    const n = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vy) * dt) / BOTTLE.step))
    const inBody = body(this.x, this.y)
    const open = (x: number, y: number): boolean => this.free(x, y) && (inBody || !body(x, y))
    let hard = 0
    for (let k = 0; k < n; k++) {
      const [x, y] = [this.x + (this.vx * dt) / n, this.y + (this.vy * dt) / n]
      if (open(x, this.y)) {
        this.x = x
      } else {
        hard = Math.max(hard, Math.abs(this.vx))
        this.vx *= -BOTTLE.gives
      }
      if (open(this.x, y)) {
        this.y = y
      } else {
        hard = Math.max(hard, Math.abs(this.vy))
        this.lands(dt)
      }
    }
    if (hard > CLINKS.from) {
      strikes({ x: this.x, y: this.y }, clamp(CLINKS.least + (hard - CLINKS.from) * CLINKS.perSpeed, CLINKS.least, CLINKS.most))
    }
    if (falls === 0) {
      this.vx *= BOTTLE.floats ** dt
      this.vy *= BOTTLE.floats ** dt
    }
  }

  /* On the deck, or against the roof. */
  private lands(dt: number): void {
    const down = this.vy > 0
    const soft = down && this.vy < BOTTLE.still
    this.vy = soft ? 0 : this.vy * -BOTTLE.gives
    this.vx *= soft ? BOTTLE.rolls ** dt : BOTTLE.rubs
    if (soft && Math.abs(this.vx) < BOTTLE.still) {
      this.vx = 0
      this.turn = Math.PI / 2
    }
  }
}
