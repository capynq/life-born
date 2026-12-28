import { clamp } from '../base/math'
import { HELD_S, STILL } from '../base/press.constants'
import type { StorySystem, World } from '../system/storySystem'
import { flyTo, goalX, goalY, type Goal } from './course'
import type { FarLights } from '../view/farLights'
import type { Guides } from './first/firstWay'
import { Turns } from './first/turns'
import { gaitAt } from './gait'
import type { Input } from './input'
import type { Lens } from '../view/lens'
import { SIGN, WHOLE } from '../view/whole.constants'
import { signAt } from '../view/whole'
import type { Anchor } from '../system/anchor'
import type { Needs } from './needs'
import { Passed } from '../base/passed'
import { restingWish, type Ship, type Wish } from './ship'
import { COURSE } from './ship.constants'
import { REACH } from '../touch/touch.constants'
import { KEYS, MOVES } from './keys.constants'

const MARK_S = 0.9

/* What a ship listens to. */
export type Hands = Pick<Input, 'down' | 'click' | 'held' | 'mx' | 'my'> & Partial<Pick<Input, 'strayed'>> & {
  /* Her engine is out. */
  readonly cold?: true
}

/* Nobody's: she is led. */
export const RESTING: Hands = { down: () => 0, click: () => false, held: false, mx: 0, my: 0 }

/* Turns keys, clicks and a held button into what she is to do: any key takes over from a place she was sent to. */
export class Pilot {
  goal: Goal | null = null
  /* Who guides him to his first ground. */
  guide: Guides | null = null
  /* Where one last clicked, and how long ago. */
  mark: Goal | null = null
  markAge = 0
  private hold = 0
  readonly turns = new Turns()
  /* Where the button went down, whether the goal stays what was clicked there, whether it is still down since (held on a gauge it is none of hers), and whether it has been known for a long one. */
  private readonly press = { x: 0, y: 0, keeps: false, on: false, long: false }
  /* The goal she is on the way to, how near she has come, and for how long no nearer. */
  private readonly way: { to: Goal | null; least: number; stale: number } = { to: null, least: 0, stale: 0 }
  readonly wish: Wish = restingWish()
  private readonly passed = new Passed(MOVES)

  constructor(private readonly system: StorySystem, private readonly far: FarLights) {}

  /* The mark of the last click passes. */
  fade(dt: number): void {
    this.markAge += dt
    if (this.markAge > MARK_S) {
      this.mark = null
    }
  }

  /* A deed's key sends her: what is held already does not take over. */
  send(goal: Goal, i: Pick<Input, 'down'>): void {
    this.goal = goal
    this.passed.take(i)
  }

  step(dt: number, s: Ship, n: Needs, i: Hands, l: Lens): Wish {
    const q = this.wish
    const burn = i.down(...KEYS.shift)
    const side = i.down(...KEYS.right) - i.down(...KEYS.left)
    const back = i.down(...KEYS.astern)
    const on = Math.max(burn, i.down(...KEYS.ahead)) * (1 - back)
    const drift = i.down(KEYS.hop[0]) === 1
    const touched = !this.passed.only(i) && (side !== 0 || back + on > 0 || drift)
    this.fade(dt)
    if (i.click()) {
      this.passed.clear()
      this.goal = this.point(s, i.mx, i.my, l)
      this.mark = this.goal
      this.markAge = 0
      Object.assign(this.press, { x: i.mx, y: i.my, keeps: i.strayed !== true && (this.goal.world !== null || this.goal.by !== undefined || l.all > 0), on: true, long: false })
    }
    this.press.on &&= i.held
    this.hold = i.held ? this.hold + dt : 0
    this.press.keeps &&= Math.hypot(i.mx - this.press.x, i.my - this.press.y) <= STILL
    if (this.hold > HELD_S && this.press.on && this.goal !== null && !this.press.keeps) {
      this.goal = this.point(s, i.mx, i.my, l)
    }
    if (!this.press.long && this.looks !== null) {
      this.press.long = true
      this.goal = this.stay(s, this.looks) ?? this.goal
    }
    if (touched) {
      this.goal = null
    }
    this.rest(q)
    if (this.goal !== null) {
      if ((flyTo(this.system, s, this.goal, q) || this.inVain(dt, s)) && !i.held) {
        this.goal = null
      }
    } else {
      /* Forward is always where the nose points. Back brakes her first, and then backs. */
      const c = Math.cos(s.heading)
      const e = Math.sin(s.heading)
      const go = on - back * 0.6
      const rx = s.vx - s.field.vx
      const ry = s.vy - s.field.vy
      const ahead = rx * c + ry * e
      const aside = Math.abs(ry * c - rx * e)
      q.px = c * go
      q.py = e * go
      q.boost = burn * on
      q.drift = drift
      q.brake = back * clamp(Math.max(ahead + 10, aside) / 60) * 0.55
      q.turn = this.turns.step(dt, side, s, n, i.cold === true ? null : this.guide)
      q.gait = gaitAt(this.system, s, this.guide?.first)
      q.eased = true
    }
    this.hurt(q, n)
    return q
  }

  /* No place holds her for good that she cannot come to. */
  private inVain(dt: number, s: Ship): boolean {
    const { way, goal } = this
    const left = this.left(s)
    if (way.to !== goal || left < way.least - 1) {
      way.to = goal
      way.least = left
      way.stale = 0
    }
    way.stale += dt
    return way.stale > COURSE.gives
  }

  /* The world a still hand goes on holding the button on after it has sent her there: it is looked at meanwhile. A place beside a world is not that world: she only goes on to it. */
  get looks(): World | null {
    const { goal, press, hold } = this
    return hold > HELD_S && press.on && press.keeps && goal !== null && goal.by === undefined ? goal.world : null
  }

  /* The world she is over already is only looked at: she stays where she hangs. */
  private stay(s: Ship, w: World): Goal | null {
    const x = s.x - w.x
    const y = s.y - w.y
    return Math.hypot(x, y) > w.r * REACH.ship ? null : { x, y, world: w }
  }

  /* How old the last mark is, 0 to 1. */
  get markShare(): number {
    return this.markAge / MARK_S
  }

  private rest(q: Wish): void {
    q.px = q.py = q.turn = q.boost = q.brake = 0
    q.nose = null
    q.drift = q.far = q.eased = false
    q.gait = 1
  }

  private hurt(q: Wish, n: Needs): void {
    if (n.fuel <= 0) {
      q.boost = 0
    }
    q.push = n.push
    q.swing = n.swing
    q.pull = n.pull
    q.lame = n.lame
    q.side = n.side
  }

  /* What one pointed at: a light at the edge stands for the world itself, and beside the sun it is mild. */
  private point(s: Ship, sx: number, sy: number, l: Lens): Goal {
    const light = this.far.under(sx, sy)
    if (light !== null) {
      return light.world === null ? this.beside(s) : { x: 0, y: 0, world: light.world }
    }
    const x = l.ux(sx)
    const y = l.uy(sy)
    const world = this.worldAt(sx, sy, l)
    const bare = this.bare(sx, sy, l, world)
    for (const a of this.system.anchors) {
      const by = this.signed(a, sx, sy, l) ?? a.aimed(x, y, l.z, bare)
      if (by !== null) {
        return { x: 0, y: 0, world: a.world, by, close: true }
      }
    }
    if (Math.hypot(sx - l.x(0), sy - l.y(0)) < this.system.sunR * l.sun * l.z * 1.6) {
      return this.beside(s)
    }
    if (world === null) {
      return { x, y, world }
    }
    const share = world.r / l.wr(world)
    return this.onto(world, (sx - l.wx(world)) * share, (sy - l.wy(world)) * share)
  }

  /* In the view of the whole system a place she has seen stands as a sign beside its world. */
  private signed(a: Anchor, sx: number, sy: number, l: Lens): { x: number; y: number } | null {
    if (l.all < WHOLE.from || a.world === null || !a.known) {
      return null
    }
    const at = signAt(a, l)
    return Math.hypot(sx - at.x, sy - at.y) < SIGN.hit ? a.aimed(a.x, a.y, l.z, Infinity) : null
  }

  /* How far a place is from the nearest disc one may mean by it, in cells: of two under the pointer, the one drawn nearer to it is meant. */
  private bare(sx: number, sy: number, l: Lens, world: World | null): number {
    const sun = Math.hypot(sx - l.x(0), sy - l.y(0)) - this.system.sunR * l.sun * l.z
    return Math.max(0, world === null ? sun : Math.min(sun, Math.hypot(sx - l.wx(world), sy - l.wy(world)) - l.wr(world)))
  }

  /* A click at the rim or just beside it means the world too: she comes to rest over its disc. */
  private onto(world: World, x: number, y: number): Goal {
    const share = Math.min(1, (world.r * COURSE.disc) / (Math.hypot(x, y) || 1))
    return { x: x * share, y: y * share, world }
  }

  private beside(s: Ship): Goal {
    const a = Math.atan2(s.y, s.x)
    return { x: Math.cos(a) * this.system.sunR * 3.6, y: Math.sin(a) * this.system.sunR * 3.6, world: null }
  }

  /* The world under a cell of the picture. */
  worldAt(sx: number, sy: number, l: Lens): World | null {
    let best: World | null = null
    let least = Infinity
    for (const w of this.system.worlds) {
      const d = Math.hypot(sx - l.wx(w), sy - l.wy(w))
      if (d < l.wr(w) * 1.12 + 6 && d < least) {
        best = w
        least = d
      }
    }
    return best
  }

  /* How far she still has to go. */
  left(s: Ship): number {
    return this.goal === null ? 0 : Math.hypot(goalX(this.goal) - s.x, goalY(this.goal) - s.y)
  }
}
