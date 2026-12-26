import { mix, smooth } from '../../base/math'
import { layShip, type ShipLook } from '../look/yard/ship'
import { layNearSide } from '../look/yard/slip'
import { LIT } from '../look/yard/house.constants'
import type { Spot } from '../plans/plan'
import { HULL, SHIP_BOX, SLIP } from '../plans/yard.constants'
import { Faraway } from '../view/faraway'
import { Piece } from './piece'
import { LEAVES, WIDE } from './yard.constants'
import { YardSheets } from './yardSheets'

const MIDDLE = { x: (HULL.x0 + HULL.x1) / 2, y: HULL.y } as const
/* Where she turns to, and where she is lost to sight. */
const TURNS = { x: MIDDLE.x + LEAVES.out + 260, y: -760 } as const
const GONE = { x: 40, y: -700 } as const
const POSTS_BOX = { ...SHIP_BOX, w: SLIP.to + 24 - SHIP_BOX.left }
const { waits, backs, goes } = LEAVES

/* A ship that is done: she waits a breath, backs out of the slip and goes, until she is a point among the stars. */
export class Leaving {
  /* Seconds since her last plate was on, null while that is still to come. */
  t: number | null = null
  readonly ship = new Piece({ box: SHIP_BOX })
  readonly posts = new Piece({ box: POSTS_BOX })
  readonly shipFar = new Faraway(this.ship, true)
  readonly postsFar = new Faraway(this.posts, true)
  /* The yard without her. */
  readonly bare: YardSheets
  readonly bareFar: Faraway
  private readonly steps: Generator<void>
  /* Everything is painted that is needed for it. */
  ready = false

  constructor(from: YardSheets, readonly look: ShipLook, sun: Spot) {
    this.bare = new YardSheets(from.plan, () => ({ ...look, hull: { ...look.hull, bays: 0, on: new Set() } }))
    this.bareFar = new Faraway(this.bare)
    this.steps = this.make(from, sun)
  }

  private *make(from: YardSheets, sun: Spot): Generator<void> {
    const { ship, posts, bare, look } = this
    yield* ship.make(sun, LIT, (p) => layShip(p, look))
    yield* this.shipFar.make()
    yield* posts.make(sun, LIT, function* near(p) { layNearSide(p) })
    yield* this.postsFar.make()
    bare.become(from)
    bare.renew(SHIP_BOX)
    while (bare.due) {
      bare.mend(0.5, () => undefined)
      yield
    }
    yield* this.bareFar.make()
    this.ready = true
  }

  /* Goes on painting for so many milliseconds. */
  work(ms: number): void {
    const from = performance.now()
    while (!this.ready && performance.now() - from < ms) {
      this.steps.next()
    }
  }

  step(dt: number): void {
    if (this.t !== null) {
      this.t = this.ready ? this.t + dt : Math.min(waits - 0.01, this.t + dt)
    }
  }

  /* She has let go of the slip. */
  get loose(): boolean {
    return this.t !== null && this.t >= waits
  }

  get over(): boolean {
    return this.t !== null && this.t > waits + backs + goes
  }

  /* Clear of the slip: from now on she is behind all of it. */
  get out(): boolean {
    return this.t !== null && this.t > waits + backs
  }

  /* How bright her bells are. */
  get burns(): number {
    const t = this.t ?? 0
    return smooth(waits + backs - LEAVES.turnsS, waits + backs + 1, t) * (1 - smooth(waits + backs + goes * 0.8, waits + backs + goes, t))
  }

  /* Where her middle is, and how large she is. */
  get at(): Spot & { k: number } {
    const t = this.t ?? 0
    const x = MIDDLE.x + LEAVES.out * smooth(0, 1, (t - waits) / backs)
    if (!this.out) {
      return { x, y: MIDDLE.y, k: 1 }
    }
    const f = Math.min(1, (t - waits - backs) / goes)
    const q = f * f * (1.6 - 0.6 * f)
    const [a, b, c] = [(1 - q) ** 2, 2 * q * (1 - q), q * q]
    return { x: a * x + b * TURNS.x + c * GONE.x, y: a * MIDDLE.y + b * TURNS.y + c * GONE.y, k: Math.max(0.004, (1 - q) ** 1.7) }
  }

  /* What stands in the middle of a picture that shows all of it. */
  get eyes(): Spot {
    const { x, k } = this.at
    return { x: mix(WIDE.x, WIDE.x + (x - MIDDLE.x) * 0.78, Math.min(1, k * 1.4)), y: WIDE.y }
  }

  /* From the yard's middle to hers, on the sheet she is painted on. */
  static readonly middle: Spot = MIDDLE
}
