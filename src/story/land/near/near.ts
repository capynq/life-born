import { clamp, smooth } from '../../base/math'
import { BOTH } from '../edge/edge.constants'
import { BETWEEN, CLINGS, FINE_FROM, LAGS, MARGIN, NEAR, NEAREST, UNFITTED } from './near.constants'

const MOST = Math.log(NEAREST.foot)

/* How near one looks at him on a ground. The wheel moves it by shares, so that each notch does the same, and it comes to rest where cells are whole points; it is one for a whole session, whatever world she lands on. */
export class Near {
  /* How large a cell is in the picture now; exactly 1 from afar. */
  z = 1
  /* The place of the small sheet at the picture's corner, in cells. */
  fx = 0
  fy = 0
  /* The sheet that is painted, a little more than what is seen of it. */
  w: number = UNFITTED.w
  h: number = UNFITTED.h
  private now = 0
  private to: number
  private way = 0
  private idle = Infinity
  private pace = 0
  private free = false
  /* How near it may be for something else to be seen as well; it only gives way further, and not once one has turned the wheel. */
  private yields = Infinity
  private own = false
  private wide: number = UNFITTED.w
  private high: number = UNFITTED.h
  private readonly off = { x: 0, y: 0 }

  constructor(first: number = NEAREST.far) {
    this.to = Math.log(first)
  }

  fit(w: number, h: number): void {
    this.wide = w
    this.high = h
    this.size()
  }

  /* More than 0 draws the view back, as far as it goes and no further. */
  turn(notches: number): void {
    if (this.free && notches !== 0) {
      if (this.yields < Infinity && !this.own) {
        this.own = true
        this.to = this.now
      }
      this.to = clamp(this.to - notches * NEAR.notch, -NEAR.over, MOST + NEAR.over)
      this.way = -Math.sign(notches)
      this.idle = 0
    }
  }

  /* `most`: how near it may be now, and `shows` how near it is to be at the most by itself; what one wished for is kept until it may again. `least`: no further off than that, where `most` lets it. */
  step(dt: number, most: number, shows = Infinity, least = 1): void {
    this.own &&= shows < Infinity
    this.yields = shows < Infinity ? Math.max(1, Math.min(this.yields, shows)) : Infinity
    const held = clamp(this.to, 0, MOST)
    this.free = most > 1
    this.to = held + (this.to - held) * Math.exp(-dt * NEAR.back)
    this.idle += dt
    if (this.idle > NEAR.rests && this.way !== 0) {
      this.to = Math.log(clamp(this.rung(Math.exp(this.to)), 1, NEAREST.foot))
      this.way = 0
    }
    const goal = Math.min(Math.log(most), Math.max(Math.log(least), Math.min(this.to, this.own ? Infinity : Math.log(this.yields))))
    const fastest = NEAR.fastest * dt
    const was = this.now
    this.now += clamp((goal - this.now) * (1 - Math.exp(-dt * NEAR.eager)), -fastest, fastest)
    if (Math.abs(goal - this.now) < NEAR.still) {
      this.now = goal
    }
    this.pace = dt > 0 ? (this.now - was) / dt : 0
    const z = Math.exp(this.now)
    this.z = Math.abs(z - Math.round(z)) < 1e-6 ? Math.round(z) : z
    this.size()
  }

  /* At once back to the whole picture; what one wished for is kept for the next ground. */
  leave(): void {
    this.now = 0
    this.pace = 0
    this.z = 1
    this.size()
  }

  private rung(z: number): number {
    return this.way > 0 ? Math.ceil(z * (1 - NEAR.slack)) : Math.floor(z * (1 + NEAR.slack))
  }

  private size(): void {
    const { z } = this
    const more = z === 1 ? 0 : MARGIN
    this.w = Math.ceil(this.wide / z) + more
    this.h = Math.ceil(this.high / z) + more
    if (z === 1) {
      this.fx = 0
      this.fy = 0
    }
  }

  /* The picture itself, in its own points. */
  get picture(): { w: number; h: number } {
    return { w: this.wide, h: this.high }
  }

  /* The largest sheet there is while a cell has `fine` points, and a few moments longer. */
  room(fine: number): { w: number; h: number } {
    const least = fine === 1 ? 1 : fine === NEAR.first ? FINE_FROM : fine * (1 - LAGS) - 0.5
    return { w: Math.ceil(this.wide / least) + MARGIN, h: Math.ceil(this.high / least) + MARGIN }
  }

  /* Half of what is seen, in cells. */
  get half(): { x: number; y: number } {
    return { x: this.wide / this.z / 2, y: this.high / this.z / 2 }
  }

  /* The same at another nearness. */
  halfAt(z: number): { x: number; y: number } {
    return { x: this.wide / z / 2, y: this.high / z / 2 }
  }

  /* As near as one has to be for all of the picture to lie on two grounds as she goes from one to the other, as far as one can come. */
  get whole(): number {
    return Math.min(NEAREST.foot, Math.ceil(Math.max(this.wide / BOTH.w, this.high / BOTH.h)))
  }

  /* How far the view may lie between two cells. */
  get between(): number {
    return smooth(BETWEEN.from, BETWEEN.to, this.z)
  }

  /* The view stands still between near and far. */
  get rests(): boolean {
    return Number.isInteger(this.z)
  }

  /* This place of the sheet is in the middle of the picture. At rest the view lies on whole points, and counts them from whom it follows, at `on`: so he keeps his place as the ground glides. */
  middle(x: number, y: number, on: { x: number; y: number }): void {
    const { half, z, off } = this
    this.fx = x - half.x
    this.fy = y - half.y
    if (this.rests) {
      off.x = clings(off.x, (on.x - this.fx) * z)
      off.y = clings(off.y, (on.y - this.fy) * z)
      this.fx = (Math.round(on.x * z) - off.x) / z
      this.fy = (Math.round(on.y * z) - off.y) / z
    }
  }

  /* Where a place of the sheet is in the picture. */
  across(x: number): number {
    return (x - this.fx) * this.z
  }

  down(y: number): number {
    return (y - this.fy) * this.z
  }

  /* How many points a cell of the sheet has now. */
  get fine(): number {
    return fineAt(this.z)
  }

  /* How many it will have next while the view comes nearer. */
  get soon(): number {
    return Math.min(this.fine + 1, fineAt(Math.min(NEAREST.foot, Math.exp(this.now + this.pace * NEAR.ahead))))
  }

  /* The view goes back or stands still, and may go back at once. */
  get mayGo(): boolean {
    return this.pace <= 0
  }
}

const fineAt = (z: number): number => (z < FINE_FROM ? 1 : Math.round(z))

const clings = (was: number, now: number): number => (Math.abs(now - was) < CLINGS ? was : Math.round(now))
