import { TAU } from '../../base/math'
import type { RodSeen } from '../../rod/rod'
import type { Suit } from '../../suit/suit'
import type { Blocked } from '../footing'
import { FORE, WET } from '../ground/ground.constants'
import type { Cell, Here } from '../here'
import { COSTS } from '../../hurt/hurt.constants'
import type { Hurts } from '../../hurt/hurts'
import { CLIMB, EDGE, PACE, STEP_UP, type Facing } from './pilot.constants'

const WAYS = [0.35, 0.7, 1.05, 1.4, 1.8]
/* So near a place he is there; into water he goes all the way. */
const NEAR = { dry: 1.5, wet: 0.4 }
const PATIENCE = { blocked: 40, sliding: 400 }

/* What his hand says: over his eyes toward something, on her side, at his throat. */
export type Tells = 'sight' | 'pat' | 'throat'

/* The pilot on foot. Places are cells of the ground: a row is a third deeper than a column is wide. */
export class Pilot implements Cell {
  col = 0
  row = 0
  face: Facing = 'front'
  left = false
  gait = 0
  /* How far up the ladder, in cells. */
  climb = 0
  /* Bent down over something, 0 to 1. */
  bend = 0
  /* Something lies in his arms, held up over his head. */
  laden = false
  arms = false
  /* Seconds left of shaking his head. */
  nay = 0
  /* Out of breath: the share of his pace that is left, the fog on his glass, whether he stands bent down over his knees, and how hard he breathes out just now. */
  pace = 1
  fog = 0
  spent = false
  heave = 0
  /* Hoops under his boots, and whether they have him in the air now, `climb` over the ground. */
  springs = false
  /* The push glove is on his right hand; 0 to 1, how much light is in it. */
  gloved = false
  lit = 0
  /* The reel of the line at his hip: how much of the rope is on it. */
  reel: { readonly full: number } | null = null
  /* The spark rod: whether it is in his hand, how full it is, and how much light leaves it. */
  rod: RodSeen | null = null
  /* What he says with one hand, and how far it is there, 0 to 1; and how high he is in a small jump for joy. */
  tells: Tells | null = null
  telling = 0
  hop = 0
  /* What blows have left on him. */
  hurts: Hurts | null = null
  /* Seconds he lies felled. */
  down = 0
  /* What he wears over his glass and on his back. */
  suit: Suit | null = null
  aloft = false
  /* He is on the back of something that goes for him, `climb` over the ground. */
  sits = false
  /* How fast he goes up or, below 0, down; 1 is as he left the ground. */
  lift = 0
  /* The way he last walked: there he looks. */
  look = Math.PI / 2
  goal: Cell | null = null
  /* Where he walks first on the way there. */
  via: Cell | null = null
  /* Cells a second, right and toward the viewer. */
  vx = 0
  vy = 0
  private side = 1
  private stuck = 0

  put(at: Cell, goal: Cell | null): void {
    this.col = at.col
    this.row = at.row
    this.goal = goal
    this.stop()
    this.climb = 0
    this.nay = 0
    this.bend = 0
    this.spent = false
    this.down = 0
    this.aloft = false
    this.sits = false
    this.face = 'front'
  }

  /* How much he limps. */
  get lame(): number {
    return this.hurts?.marks.leg ?? 0
  }

  stop(): void {
    this.vx = 0
    this.vy = 0
    this.gait = 0
  }

  /* One step of time; (wx, wy) is where the keys send him. True whenever a boot is set down. */
  step(dt: number, wx: number, wy: number, here: Here, blocked: Blocked): boolean {
    const keys = wx !== 0 || wy !== 0
    this.nay = keys || this.goal !== null ? 0 : Math.max(0, this.nay - dt)
    if (keys) {
      this.goal = null
    }
    const way = keys ? { x: wx, y: wy } : this.wayTo(here)
    const wade = here.wet(this.col, this.row)
    const top = (wade === WET.land ? PACE.land : wade === WET.shallow ? PACE.shallow : PACE.knee) * (this.laden ? PACE.laden : 1) * this.pace * (1 - COSTS.pace * this.lame)
    const ease = 1 - Math.exp(-dt * PACE.ease)
    this.vx += (way.x * top - this.vx) * ease
    this.vy += (way.y * top - this.vy) * ease
    this.move(dt, here, blocked)
    return this.walk(dt)
  }

  private wayTo(here: Here): { x: number; y: number } {
    if (this.goal === null) {
      return { x: 0, y: 0 }
    }
    const dx = this.goal.col - this.col
    const dy = (this.goal.row - this.row) / FORE
    const d = Math.hypot(dx, dy)
    if (d < (here.wet(this.goal.col, this.goal.row) > 0 ? NEAR.wet : NEAR.dry)) {
      this.goal = null
      return { x: 0, y: 0 }
    }
    if (this.via !== null && this.via !== this.goal) {
      const x = this.via.col - this.col
      const y = (this.via.row - this.row) / FORE
      const far = Math.hypot(x, y) || 1
      return { x: x / far, y: y / far }
    }
    const k = Math.min(1, 0.12 + d / 6) / d
    return { x: dx * k, y: dy * k }
  }

  private move(dt: number, here: Here, blocked: Blocked): void {
    const from = here.height(this.col, this.row)
    const [up, down] = this.stuck > CLIMB.after ? [CLIMB.up, CLIMB.down] : [STEP_UP, STEP_UP]
    const steps = (rise: number): boolean => rise <= up && rise >= -down
    const free = (col: number, row: number): boolean => {
      const g = here.ground
      return g !== null && col >= EDGE.x && row >= EDGE.top && col <= g.w - EDGE.x && row <= g.h - EDGE.foot && here.wet(col, row) < WET.deep && !here.lost(col, row) && steps(here.height(col, row) - from) && !blocked(col, row)
    }
    const col = this.col + this.vx * dt
    const row = this.row + this.vy * FORE * dt
    if (free(col, row)) {
      this.col = col
      this.row = row
      this.stuck = 0
      return
    }
    const slid = this.slide(dt, free)
    if (!slid) {
      this.vx = 0
      this.vy = 0
    }
    this.stuck++
    if (this.goal !== null && this.stuck > (slid ? PATIENCE.sliding : PATIENCE.blocked)) {
      this.goal = null
      this.stuck = 0
    }
  }

  /* Along an edge, and on along the same side of it, looking a stride ahead: without that he dithers between two ways. */
  private slide(dt: number, free: (col: number, row: number) => boolean): boolean {
    const ahead = Math.max(dt, 1.6 / (Math.hypot(this.vx, this.vy) || 1))
    for (const a of WAYS) {
      for (const side of [this.side, -this.side]) {
        const c = Math.cos(a)
        const n = Math.sin(a) * side
        const dx = this.vx * c - this.vy * n
        const dy = (this.vx * n + this.vy * c) * FORE
        const k = dt * Math.max(0.25, c)
        if (free(this.col + dx * ahead, this.row + dy * ahead) && free(this.col + dx * k, this.row + dy * k)) {
          this.col += dx * k
          this.row += dy * k
          this.side = side
          return true
        }
      }
    }
    return false
  }

  private walk(dt: number): boolean {
    const v = Math.hypot(this.vx, this.vy)
    if (v < PACE.least) {
      this.gait = 0
      return false
    }
    this.turn(this.vx, this.vy * FORE)
    const was = Math.floor(this.gait * 2)
    /* He is longer on the leg that is whole. */
    this.gait += ((dt * v) / PACE.stride) * (1 + COSTS.limps * this.lame * Math.sin(this.gait * TAU))
    return Math.floor(this.gait * 2) !== was
  }

  /* He looks along a way over the ground. */
  turn(dx: number, dy: number): void {
    this.look = Math.atan2(dy, dx)
    if (Math.abs(dx) > Math.abs(dy)) {
      this.face = 'side'
      this.left = dx < 0
    } else {
      this.face = dy > 0 ? 'front' : 'back'
    }
  }
}
