import { Draws } from '../../../render/closer/draws'
import { clamp, hash, mix, smooth, TAU, turnTo } from '../../base/math'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Kind } from '../body/kind'
import { poseOf, type Pose } from '../body/pose'
import type { Trail } from './trail'
import { HABITS, MOVES, STANDS, STRIDE } from './herd.constants'

export type Does = 'graze' | 'look' | 'walk' | 'drink' | 'lie' | 'play' | 'flee' | 'watch'

const near = (from: number, to: number, by: number): number => from + clamp(to - from, -by, by)

/* The way from one place to another, as an angle on the ground: 0 to the right, a quarter turn to the viewer. */
export const wayTo = (a: Cell, b: Cell): number => Math.atan2((b.row - a.row) / FORE, b.col - a.col)

/* One beast: where it is, what it is at, and how it holds itself. It goes only where it looks, so it has to turn. */
export class Beast implements Cell {
  col: number
  row: number
  /* How high its feet are, which follow the ground softly; how deep it stands in water. */
  high = 0
  sunk = 0
  yaw: number
  speed = 0
  does: Does = 'graze'
  /* Seconds left of that. */
  lasts: number
  goal: Cell | null = null
  /* Seconds till it takes fright with the others. */
  starts = 0
  /* What it has its eyes on. */
  heeds: Cell | null = null
  /* Seconds it does not lift its head again for the same thing. */
  numb = 0
  /* The way it goes, as it last thought of it, and when it thinks again. */
  bears: number | null = null
  thinks: number
  /* On which side it goes round what bars its way, how far aside, and for how many seconds yet. */
  readonly round = { side: 0, turn: 0, s: 0 }
  /* The way it follows where no straight line leads, the corner of it, how near it came to that, and for how long it came no nearer. */
  trail: Trail | null = null
  corner = 0
  readonly gets = { least: Infinity, idle: 0, tries: 0 }
  /* For how many seconds it has not come on, though it would. */
  shut = 0
  /* The good ground it makes for when it is where none can be. */
  refuge: Cell | null = null
  /* How fast it turns: that has weight too. */
  private spin = 0
  dust = 0
  readonly pose: Pose
  readonly draws: Draws
  private t: number
  /* Which of its moods it is in: a flick of the tail comes and goes. */
  private readonly beat: number

  constructor(readonly kind: Kind, readonly id: number, at: Cell, readonly mother: Beast | null = null, seed = kind.seed + id * 131) {
    this.col = at.col
    this.row = at.row
    this.draws = new Draws(Math.floor(hash(seed, 201) * 4294967296))
    this.yaw = hash(seed, 202) * TAU
    this.lasts = hash(seed, 203) * 8
    this.thinks = hash(seed, 204) * 0.2
    this.t = hash(seed, 205) * 40
    this.beat = 0.8 + hash(seed, 206) * 0.4
    this.pose = poseOf({ yaw: this.yaw, phase: hash(seed, 207), young: mother !== null })
  }

  get young(): boolean {
    return this.mother !== null
  }

  begin(does: Does, lasts: number): void {
    this.does = does
    this.lasts = lasts
  }

  /* It stands so that one sees it from the side, a little toward the viewer or away. */
  aside(): void {
    const side = Math.cos(this.yaw) >= 0 ? 0 : Math.PI
    const off = clamp(turnTo(side, this.yaw), -STANDS, STANDS)
    this.bears = Math.abs(turnTo(this.yaw, side + off)) < 0.05 ? null : side + off
  }

  /* One step of time the way it bears, at so many cells a second; still where it bears nowhere. */
  go(dt: number, pace: number, free: (at: Cell) => boolean): void {
    const { bears } = this
    const turn = bears === null ? 0 : turnTo(this.yaw, bears)
    const { run } = HABITS[this.kind.plan]
    const fast = smooth(STRIDE.from, STRIDE.to, this.speed / run)
    const spin = clamp(turn, -1, 1) * Math.min(1, Math.abs(turn) * 2) * mix(MOVES.turn, MOVES.turnRun, Math.max(fast, pace > run * 0.5 ? 1 : 0))
    this.spin += (spin - this.spin) * (1 - Math.exp(-dt * MOVES.swings))
    this.yaw += this.spin * dt
    /* It slows down where it has to turn far. */
    const wants = bears === null || this.pose.lies > 0.25 ? 0 : pace * Math.max(0.12, Math.cos(clamp(turn, -1.5, 1.5)))
    this.speed += (wants - this.speed) * (1 - Math.exp(-dt * (wants > this.speed ? MOVES.starts : MOVES.stops)))
    if (this.speed < 0.3 && wants === 0) {
      this.speed = 0
      this.shut = pace > 0 ? this.shut + dt : 0
      return
    }
    const { col, row } = this
    const at = { col: col + Math.cos(this.yaw) * this.speed * dt, row: row + Math.sin(this.yaw) * this.speed * dt * FORE }
    /* Along an edge where it cannot go straight on. */
    const to = [at, { col: at.col, row }, { col, row: at.row }].find(free)
    if (to !== undefined) {
      this.col = to.col
      this.row = to.row
      this.speed *= to === at ? 1 : 0.97
    } else {
      this.speed *= 0.5
      this.thinks = Math.min(this.thinks, 0.05)
    }
    this.shut = this.speed < MOVES.crawls ? this.shut + dt : 0
  }

  /* Another goal, straight ahead or by a way. */
  sets(goal: Cell | null, trail: Trail | null = null): void {
    this.goal = goal
    this.trail = trail
    this.corner = 0
    Object.assign(this.gets, { least: Infinity, idle: 0 })
  }

  /* How it holds itself follows what it does, a little behind. */
  holds(dt: number, { high, sunk }: { high: number; sunk: number }): void {
    const { pose, kind: { plan, built }, does } = this
    const { walk, run } = HABITS[plan]
    const much = this.young ? 0.6 : 1
    this.t += dt
    this.high += (high - this.high) * (1 - Math.exp(-dt * MOVES.rises))
    this.sunk = near(this.sunk, sunk, dt * 8)
    pose.yaw = this.yaw
    pose.going = clamp(this.speed / (walk * 0.55))
    pose.run = smooth(STRIDE.from, STRIDE.to, this.speed / run)
    const stride = built.legs === 6 ? STRIDE.crawl : mix(STRIDE.walk, STRIDE.run, pose.run)
    pose.phase = (pose.phase + (this.speed * dt) / (stride * built.leg * much)) % 1
    pose.lies = near(pose.lies, does === 'lie' ? 1 : 0, dt * MOVES.lies)
    const down = does === 'graze' || does === 'drink' ? 1 : does === 'lie' && this.lasts < 9 ? 0.55 : 0
    pose.low = near(pose.low, down, dt * (down > pose.low ? MOVES.low : MOVES.up))
    const { heeds } = this
    const aside = heeds === null ? (does === 'look' ? Math.sin(this.t * 0.9 * this.beat) * 0.9 : 0) : clamp(turnTo(this.yaw, wayTo(this, heeds)), -1.25, 1.25)
    pose.look += (aside - pose.look) * (1 - Math.exp(-dt * MOVES.look))
    pose.breath = Math.sin(this.t * (1.6 + pose.run * 5))
    pose.chews = down === 1 ? Math.max(0, Math.sin(this.t * 7 * this.beat)) : 0
    const flicks = Math.sin(this.t * 0.45 * this.beat) > 0.55
    pose.wag = flicks ? Math.sin(this.t * 7) : Math.sin(this.t * 0.8) * 0.25
    pose.blinks = (this.t * this.beat) % 3.7 < 0.13 || (does === 'lie' && this.lasts < 9 && heeds === null)
  }
}
