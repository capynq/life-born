import { clamp, mix, smooth } from '../base/math'
import type { Body } from './walk/body'
import type { Ground, Spot } from './plans/plan'
import type { Solid } from './walk/solid'
import { BODY, LEAP } from './walk/walk.constants'

/* How long he drifts before a lamp comes, how it flies in cells a second and how near is there. */
const AFTER_S = 1.4
const FLY = { most: 210, least: 60, ease: 2.4, at: 13 } as const
const DRAW = { most: 112, ease: 1.25, cord: 16, bow: 26 } as const
/* It has given all it had when he stands again, and sinks beside him. */
const FADES = 1.1
/* Led elsewhere, its cord has been tight for so many seconds again. */
const TURNS = 0.45
/* However far it is: it is with him after so many seconds or a little more, and home with him after so many. */
const SOON = { comes: 4, pulls: 6 } as const
/* So often it sets him down where he stood last; whoever drifts off again from about there it takes home. */
const PATIENCE = { times: 2, x: 200, y: 12 } as const

/* Where he stood last. */
interface Stood { on: Solid; stood: Spot }

/* There is still something under his soles there. */
export const stands = (on: Solid, { x, y }: Spot): boolean => on.free(x, y) && [-BODY.half, 0, BODY.half].some((k) => on.floorUnder(x + k, y - 2, 6) !== null)

export type Fetches = 'waits' | 'comes' | 'pulls' | 'goes'

/* What fetches him when he drifts away: the small one with its last strength, and after that the hook of his own ship. */
export class Fetcher {
  state: Fetches = 'waits'
  x: number
  y: number
  lamp = 0
  private from = { x: 0, y: 0 }
  private f = 0
  private long = 1
  /* How fast he goes on its cord. */
  private readonly going = { x: 0, y: 0 }
  /* How much faster it is on a long way. */
  private quick = 1
  /* Where it set him down last, and how often there. */
  private last: Spot | null = null
  private times = 0

  hook: boolean

  constructor(private readonly plan: Pick<Ground, 'small' | 'dock' | 'wayOut'>, spent: boolean) {
    this.hook = spent || plan.small === null
    const home = this.home
    this.x = home.x
    this.y = home.y
  }

  get home(): Spot {
    const { small, dock } = this.plan
    return this.hook || small === null ? { x: dock.x + 6, y: dock.y - 34 } : small
  }

  /* It has him; his way is its way. */
  get has(): boolean {
    return this.state === 'pulls'
  }

  /* Where it takes him: to where he stood last, or home to his ship when he is on his way there, when that place is gone, or when he cannot get on from it. */
  to({ on, stood }: Stood, homeward: boolean): Spot {
    const { last, times } = this
    const again = times >= PATIENCE.times && last !== null && Math.abs(last.x - stood.x) < PATIENCE.x && Math.abs(last.y - stood.y) < PATIENCE.y
    return homeward || again || on.holds(stood) || !stands(on, stood) ? this.plan.wayOut : stood
  }

  private keepsCount({ x, y }: Spot): void {
    const { last, plan: { wayOut } } = this
    const same = last !== null && Math.abs(last.x - x) < PATIENCE.x && Math.abs(last.y - y) < PATIENCE.y
    this.times = same ? this.times + 1 : 1
    this.last = x === wayOut.x && y === wayOut.y ? null : { x, y }
  }

  /* He leads it to another place: from where he is just now he turns toward that, as fast as he was going. */
  turns(b: Body, to: Spot): void {
    const way = Math.max(1, Math.hypot(to.x - b.x, to.y - b.y))
    const { going } = this
    Object.assign(b, { vx: going.x, vy: going.y })
    this.from = { x: b.x, y: b.y }
    this.f = 0
    this.long = Math.min(this.long, TURNS)
    this.quick = Math.max(1, way / (DRAW.most * SOON.pulls))
  }

  /* `to` is where his soles are to stand; `called`: he stands, and there is no way on to his ship. True when he has just been set down. */
  step(dt: number, b: Body, lostS: number, to: Spot, called: boolean): boolean {
    if (this.state === 'waits') {
      this.lamp = Math.max(0, this.lamp - dt / FADES)
      if (called || (b.mode === 'lost' && lostS > AFTER_S)) {
        this.state = 'comes'
        this.quick = Math.max(1, Math.hypot(b.x - this.x, b.y - this.y) / (FLY.most * SOON.comes))
      }
      return false
    }
    if (this.state === 'comes') {
      if (called || b.mode === 'lost') {
        this.come(dt, b, to)
      } else {
        this.state = 'goes'
      }
      return false
    }
    if (this.state === 'pulls') {
      const down = this.pull(dt, b, to)
      if (down) {
        this.keepsCount(to)
      }
      return down
    }
    this.away(dt)
    return false
  }

  private come(dt: number, b: Body, to: Spot): void {
    this.lamp = Math.min(1, this.lamp + dt * 1.6)
    const [dx, dy] = [b.x - this.x, b.y - 8 - this.y]
    const d = Math.hypot(dx, dy) || 1
    if (d < FLY.at) {
      this.state = 'pulls'
      b.mode = 'lost'
      this.quick = Math.max(1, Math.hypot(to.x - b.x, to.y - b.y) / (DRAW.most * SOON.pulls))
      this.from = { x: b.x, y: b.y }
      this.f = 0
      this.long = 0
      Object.assign(this.going, { x: b.vx, y: b.vy })
      return
    }
    const along = smooth(200, 30, d)
    /* Whoever his line threw goes faster than any leap: it goes as fast as he does and gains on him. */
    const thrown = Math.hypot(b.vx, b.vy)
    const v = clamp(d * FLY.ease, FLY.least, FLY.most * this.quick) * smooth(0, 1, this.lamp + 0.2) + (thrown > LEAP.most ? thrown * (1 - along) : 0)
    this.x += (dx / d) * v * dt + b.vx * dt * along
    this.y += (dy / d) * v * dt + b.vy * dt * along
  }

  /* First the cord goes tight, then he comes along behind it in one wide bow, his feet down at the end. */
  private pull(dt: number, b: Body, to: Spot): boolean {
    this.long += dt
    const way = Math.max(1, Math.hypot(to.x - this.from.x, to.y - this.from.y))
    const drift = Math.exp(-this.long * 2.2)
    this.from.x += b.vx * drift * dt
    this.from.y += b.vy * drift * dt
    const left = (1 - this.f) * way
    const v = Math.min(DRAW.most * this.quick, 10 + left * DRAW.ease) * smooth(0.2, 1.2, this.long)
    this.f = Math.min(1, this.f + (v * dt) / way)
    const bow = Math.sin(this.f * Math.PI) * DRAW.bow
    const was = { x: b.x, y: b.y }
    b.x = mix(this.from.x, to.x, this.f)
    b.y = mix(this.from.y, to.y, this.f) - bow
    Object.assign(this.going, { x: (b.x - was.x) / dt, y: (b.y - was.y) / dt })
    const [ux, uy] = [(to.x - this.from.x) / way, (to.y - this.from.y) / way]
    const tight = smooth(0, 0.9, this.long)
    const goalX = b.x + ux * DRAW.cord
    const goalY = Math.min(b.y - 8 + uy * DRAW.cord - 4, mix(1e3, to.y - 24, smooth(0.6, 1, this.f)))
    this.x += (goalX - this.x) * (1 - Math.exp(-dt * 6 * tight))
    this.y += (goalY - this.y) * (1 - Math.exp(-dt * 6 * tight))
    if (this.f < 1 && left > 0.4) {
      return false
    }
    this.state = this.hook ? 'goes' : 'waits'
    return true
  }

  private away(dt: number): void {
    const { x, y } = this.home
    const [dx, dy] = [x - this.x, y - this.y]
    const d = Math.hypot(dx, dy)
    if (d < 2) {
      this.state = 'waits'
      return
    }
    const v = Math.min(FLY.most, FLY.least + d) * dt
    this.x += (dx / d) * Math.min(d, v)
    this.y += (dy / d) * Math.min(d, v)
  }
}
