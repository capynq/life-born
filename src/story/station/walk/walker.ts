import { clamp, smooth, TAU, turnTo } from '../../base/math'
import { afloat, climb, fly, gone, hold, mount, swung, walk, type Body } from './body'
import type { Hurts } from '../../hurt/hurts'
import { NAY } from '../../land/pilot/pilot.constants'
import type { Pull } from '../../leap/pull'
import { alongMast, hangs } from './holds'
import { Float } from '../weight/float'
import { byHull, offHand } from '../weight/pushOff'
import { grownTo, offWall, pulledOff, springOf, type Spring } from './leap'
import { Roads, type Move } from './roads'
import { rimSide } from './shaft'
import type { Solid } from './solid'
import { LEAP, LOST, RUNGS, TURN, WALK } from './walk.constants'

/* So many ways to leap he weighs in one step of time, and so often he starts anew on one errand. */
const THOUGHTS = 8
const TRIES = 14
/* So far from where he was sent he has not come there, in cells. */
const SHORT = 24
/* For so long he gets no further, against a wall or under a ceiling, before he thinks anew. */
const STUCK_S = 0.4

/* What the hands ask for. */
export interface Asked {
  side: number
  up: number
  /* The key to leap with is down. */
  spring: boolean
  /* Pulled by the mouse, or null. */
  drawn: Pull | null
  /* The mouse let him go. */
  loosed: boolean
}

export const still = (): Asked => ({ side: 0, up: 0, spring: false, drawn: null, loosed: false })

/* The pilot on the station, or on whatever else is hard out there: he walks, crouches, leaps, turns over, holds on, or drifts away. */
export class Walker {
  readonly body: Body = { mode: 'stand', x: 0, y: 0, vx: 0, vy: 0, edge: NaN, side: 1 }
  left = false
  /* How his body lies, 0 upright. */
  turn = 0
  /* How far his knees are bent, 0 to 1. */
  crouch = 0
  /* What blows have left on him. */
  hurts: Hurts | null = null
  /* They were too many, and he sinks down where he is. */
  limp = false
  /* How far he has walked, in strides. */
  gait = 0
  /* Where he last stood outside or in, to be brought back to. */
  readonly stood = { x: 0, y: 0 }
  leaps = 0
  /* He shakes his head for so long still: there is no way to where he was sent. */
  nay = 0
  lostS = 0
  /* His line holds him: where it runs to from his hand, or null. */
  roped: { x: number; y: number } | null = null
  /* How far he leans on his feet against what he swings. */
  leans = 0
  /* Seconds since the key to leap with went down, while it still counts. */
  private asked = Infinity
  private down = false
  /* For how long this leap has grown under the key, null when it grows no more. */
  private grows: number | null = null
  /* He leapt, and did not only step over an edge. */
  private leapt = false
  private dip = 0
  /* Which way he turns once over himself in this leap, 0 for not at all. */
  private over = 0
  private overS = 1
  private airS = 0
  readonly float: Float
  private readonly roads: Roads
  private goal: { x: number; y: number } | null = null
  private move: Move | null = null
  private tries = 0
  /* He looks for a way over ground alone, before he tries one over nothing. */
  private grounded = false
  private thought: ReturnType<Roads['think']> | null = null
  private stuckS = 0

  /* `calm`: he never turns over. */
  constructor(readonly on: Solid, private readonly calm: boolean) {
    this.roads = new Roads(on)
    this.float = new Float(on, this.body)
    this.start()
  }

  /* Where he steps out of his ship. */
  start(): void {
    const { out, sole } = this.on.plan.dock
    this.put(out, sole)
  }

  /* Where he is going by himself. */
  get bound(): boolean {
    return this.goal !== null
  }

  /* What stands under him or in his way is another between two columns. */
  renew(x0: number, x1: number): void {
    const { goal } = this
    this.on.renew(x0, x1)
    this.roads.renew(x0, x1)
    if (goal !== null) {
      this.go(goal.x, goal.y)
    }
  }

  get middle(): { x: number; y: number } {
    return { x: this.body.x, y: this.body.y - 8 }
  }

  go(x: number, y: number): void {
    this.nay = 0
    this.goal = { x, y }
    this.roads.toward(x, y, true)
    this.grounded = this.roads.meets(this.body)
    if (!this.grounded) {
      this.roads.toward(x, y)
    }
    this.move = null
    this.thought = null
    this.tries = 0
  }

  stop(): void {
    this.goal = null
    this.move = null
    this.thought = null
  }

  /* He looks there, and shakes his head. */
  refuse(x: number): void {
    if (this.body.mode === 'stand') {
      this.left = x < this.body.x
      this.nay = NAY.s
    }
  }

  put(x: number, y: number): void {
    Object.assign(this.body, { mode: 'stand', x, y, vx: 0, vy: 0, edge: NaN, bare: false })
    Object.assign(this.stood, { x, y })
    this.lostS = 0
  }

  step(dt: number, a: Asked): void {
    if (a.side !== 0 || a.up !== 0 || a.spring || a.drawn !== null) {
      this.stop()
      this.nay = 0
    }
    const b = this.body
    this.nay = b.mode === 'stand' ? Math.max(0, this.nay - dt) : 0
    /* What he began to think out where he stood is worth nothing once he has slid off it. */
    this.thought = b.mode === 'stand' ? this.thought : null
    this.asked = a.spring && !this.down ? 0 : this.asked + dt
    this.down = a.spring
    this.dip *= Math.exp(-dt * 5)
    Object.assign(this.float.jets, { x: 0, y: 0 })
    if (b.mode === 'stand') {
      this.onFeet(dt, a)
    } else if (b.mode === 'hold' || b.mode === 'mast') {
      this.byHand(dt, a)
      this.move = null
    } else {
      this.aloft(dt, a)
    }
    this.unwall()
    this.lean(dt)
  }

  /* Whatever put him into a wall, he is out of it again at once. */
  private unwall(): void {
    const b = this.body
    if (b.mode === 'lost' || this.on.free(b.x, b.y)) {
      return
    }
    const room = this.on.roomBy(b.x, b.y, LOST.wall)
    if (room !== null) {
      Object.assign(b, room, { mode: 'air', vx: 0, vy: 0, edge: NaN })
      this.move = null
    }
  }

  private onFeet(dt: number, a: Asked): void {
    const b = this.body
    if (a.up > 0 && !a.spring && this.on.atFoot(b)) {
      mount(this.on, b)
      return
    }
    if (this.asked < LEAP.early) {
      this.leap(springOf(LEAP.tap, a.side, this.float.lean))
      this.grows = 0
      return
    }
    if (a.loosed && a.drawn !== null && a.drawn.power > 0) {
      this.leap(pulledOff(a.drawn))
      return
    }
    const bent = a.drawn?.power ?? 0
    const way = this.follow(dt)
    if (b.mode !== 'stand') {
      return
    }
    walk(this.on, b, bent > 0 ? 0 : a.side || way || (a.up < 0 ? rimSide(this.on, b, RUNGS.step) : 0), dt)
    this.gait += (Math.abs(b.vx) * dt) / WALK.stride
    if (Math.abs(b.vx) > 3) {
      this.left = b.vx < 0
    }
    if (a.drawn !== null && Math.abs(a.drawn.x) > 0.2) {
      this.left = a.drawn.x < 0
    }
    this.crouch = Math.max(bent > 0 ? 0.25 + 0.75 * bent : 0, this.dip)
    Object.assign(this.stood, { x: b.x, y: b.y })
    this.airS = 0
    this.leapt = false
    b.bare = false
  }

  /* His line has bitten: whatever he did or wherever he drifted, it has him now. */
  rope(to: { x: number; y: number }): void {
    this.stop()
    this.grows = null
    this.over = 0
    this.crouch = 0
    this.lostS = 0
    this.leapt = true
    this.roped = to
    Object.assign(this.body, { mode: 'air', edge: NaN, bare: this.float.frees })
  }

  /* `sent`: he goes where he was sent, and his boots draw him down there. */
  leap(s: Spring, sent = false): void {
    const b = this.body
    Object.assign(b, { mode: 'air', vx: s.vx + b.vx * 0.3, vy: s.vy, edge: NaN, bare: !sent && this.float.frees })
    this.asked = Infinity
    this.grows = null
    this.crouch = 0
    this.airS = 0
    this.leaps++
    this.leapt = true
    if (Math.abs(s.vx) > 6) {
      this.left = s.vx < 0
    }
    this.turns(s)
  }

  /* Whether he goes once over himself on the way, and how long he has for it. */
  private turns({ vx, vy }: Spring): void {
    this.over = !this.calm && Math.hypot(vx, vy) > TURN.over && Math.abs(vx) > 14 ? Math.sign(vx) : 0
    this.overS = this.float.overS(vy)
  }

  /* While the key is still down the leap he is in goes harder, the way he pushes. */
  private grow(dt: number, a: Asked): void {
    const b = this.body
    if (this.grows === null) {
      return
    }
    if (!a.spring || this.grows >= LEAP.holdS || this.float.spent(b)) {
      this.grows = null
      return
    }
    const { lean } = this.float
    const was = springOf(grownTo(this.grows), a.side, lean)
    this.grows += dt
    const now = springOf(grownTo(this.grows), a.side, lean)
    b.vx += now.vx - was.vx
    b.vy += now.vy - was.vy
    this.turns(b)
  }

  private byHand(dt: number, a: Asked): void {
    const b = this.body
    const off = this.asked === 0
    if (off && a.up > 0 && b.mode === 'hold' && !Number.isNaN(b.edge)) {
      return
    }
    if (off || (a.loosed && a.drawn !== null && a.drawn.power > 0)) {
      const s = a.loosed && a.drawn !== null ? offWall(b, pulledOff(a.drawn)) : offHand(this.on, b, a)
      this.leap(s)
      const x = b.x + Math.sign(s.vx) * 2
      b.x = this.on.free(x, b.y) ? x : b.x
      return
    }
    if (b.mode === 'mast') {
      climb(this.on, b, this.goal === null ? a.up : alongMast(this, this.goal), dt)
      if (a.side !== 0) {
        this.left = a.side < 0
      }
      return
    }
    this.left = b.side < 0
    if (a.side === -b.side) {
      Object.assign(b, { mode: 'air', vx: -b.side * 8, vy: 0 })
      return
    }
    hold(this.on, b, this.goal !== null || a.side === b.side ? 1 : a.up, dt)
    this.stuckS = this.goal !== null && a.side === 0 && Number.isNaN(b.edge) && Math.abs(b.vy) < 1 ? this.stuckS + dt : 0
    if (this.stuckS > STUCK_S) {
      this.stuckS = 0
      /* His boots draw him down from there, or he would go from wall to wall for ever where he weighs nothing. */
      Object.assign(b, { mode: 'air', vx: -b.side * 8, vy: 0, bare: false })
    }
  }

  private aloft(dt: number, a: Asked): void {
    const b = this.body
    this.airS += dt
    this.grow(dt, a)
    /* Stepping over an edge on the way to where he leaps he pushes nowhere yet. */
    const push = a.side || (this.leapt && this.move?.kind === 'leap' ? this.move.push : 0)
    const off = this.roped === null && this.asked < LEAP.early && afloat(this.on, b) ? byHull(this.on, b, a) : null
    if (off !== null) {
      this.leap(off)
    }
    /* The key that is still down from his leap blows no jet. */
    const sink = b.bare !== true || a.spring ? 0 : -a.up
    Object.assign(this.float.jets, this.roped === null ? { x: push, y: sink } : null)
    const fast = this.roped === null ? fly(this.on, b, push, dt, sink) : swung(this.on, b, dt)
    if (fast !== null) {
      this.dip = clamp(0.3 + fast / 60)
      this.over = 0
      this.move = null
    }
    this.lostS = this.roped === null && (gone(this.on, b) || this.float.hangs(dt)) ? this.lostS + dt : 0
    if (this.lostS > LOST.afterS) {
      b.mode = 'lost'
      this.stop()
    }
  }

  /* The next steps toward where he was sent; -1 to 1. */
  private follow(dt: number): number {
    const b = this.body
    if (this.goal === null) {
      return 0
    }
    if (this.move === null) {
      this.decide()
      return 0
    }
    const x = this.move.kind === 'walk' ? this.move.x : this.move.from
    const off = x - b.x
    this.stuckS = Math.abs(b.vx) < 1 ? this.stuckS + dt : 0
    if (Math.abs(off) < 2 || this.stuckS > STUCK_S) {
      if (this.move.kind === 'leap') {
        if (Math.abs(b.vx) > 2) {
          return 0
        }
        b.vx = 0
        this.leap(this.move.spring, true)
      } else {
        this.move = null
      }
      return 0
    }
    return clamp(off / 9, -1, 1)
  }

  /* A few thoughts a step, until he knows. */
  private decide(): void {
    this.thought ??= this.roads.think(this.body)
    for (let k = 0; k < THOUGHTS; k++) {
      const { done, value } = this.thought.next()
      if (done) {
        this.thought = null
        this.stuckS = 0
        this.move = this.tries++ < TRIES ? (value ?? null) : null
        if (this.move === null) {
          this.comesShort()
        }
        return
      }
    }
  }

  /* As near as he gets, and yet not there. */
  private comesShort(): void {
    const { body: { x, y }, roads, grounded } = this
    const short = roads.farFrom(x, y) > SHORT
    if (short && grounded) {
      this.grounded = false
      this.tries = 0
      roads.toward(roads.x, roads.y)
      return
    }
    this.stop()
    if (short) {
      this.refuse(roads.x)
    }
  }

  /* On the cord he comes upright again. */
  right(dt: number): void {
    this.turn = turnTo(0, this.turn) * Math.exp(-dt * TURN.rights)
  }

  /* Up and away he lies along his way, once over himself in a long leap, and his feet come down first. */
  private lean(dt: number): void {
    const b = this.body
    if (b.mode === 'lost') {
      this.turn += this.calm ? 0 : dt * TURN.lost * (b.vx < 0 ? -1 : 1)
      return
    }
    if (this.roped !== null) {
      hangs(dt, this, this.roped)
      return
    }
    let to = b.mode === 'stand' ? this.leans : 0
    if (b.mode === 'air') {
      const under = this.on.floorUnder(b.x, b.y, 200)
      const high = under === null ? TURN.feet * 2 : under - b.y
      const near = b.vy > 0 ? smooth(4, TURN.feet, high) : smooth(0, 0.35, this.airS)
      to = clamp(Math.atan2(b.vx, Math.max(8, Math.abs(b.vy)) * 1.1), -TURN.most, TURN.most) * near * (this.leapt ? 1 : TURN.fall)
      to += this.over * TAU * smooth(0.12, 0.8, this.airS / this.overS)
    } else if (b.mode === 'hold') {
      to = b.side * 0.12
    }
    const d = this.over !== 0 ? to - this.turn : turnTo(this.turn, to)
    this.turn += d * (1 - Math.exp(-dt * (b.mode === 'stand' ? 14 : TURN.eager * (this.over !== 0 ? 2 : 1))))
    if (this.over === 0 && Math.abs(this.turn) > Math.PI) {
      this.turn = turnTo(0, this.turn)
    }
  }

  get inside(): boolean {
    return this.on.holds(this.body)
  }
}
