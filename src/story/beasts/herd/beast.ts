import { Draws } from '../../../render/closer/draws'
import { clamp, hash, mix, smooth, TAU, turnTo } from '../../base/math'
import { FORE } from '../../land/ground/ground.constants'
import type { Hurt } from '../../force/hurt'
import type { Cell } from '../../land/here'
import type { Kind } from '../body/kind'
import { poseOf, type Pose } from '../body/pose'
import type { Land } from './footing'
import { HABITS, MOVES, STANDS, STRIDE, WINS } from './herd.constants'
import type { Trail } from './trail'

export type Does = 'graze' | 'look' | 'walk' | 'drink' | 'lie' | 'play' | 'flee' | 'watch'

/* What has it now instead of its herd: food, a blow, a rope, a rider. `of`: the thing it is about. `step` is false when it is its own again. */
export interface Led {
  readonly is: 'food' | 'comes' | 'blow' | 'rope' | 'rest' | 'saddle'
  readonly of?: unknown
  step(dt: number, land: Land): boolean
}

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
  /* How low it goes, to be seen by none, 0 to 1; how far it went since its last print. */
  crouch = 0
  /* So many seconds longer it bristles. */
  bristles = 0
  trod = 0
  led: Led | null = null
  /* How often it was fed or outlasted: from `needs` on it knows him. */
  fed = 0
  /* Over on its side, and there for good. */
  down = false
  dead = false
  hurt: Hurt | undefined
  /* Off the ground, and how fast it rises. */
  up = 0
  rises = 0
  /* Seconds it shakes the water off; seconds till it comes to him again of itself. */
  wet = 0
  shuns = 0
  /* The breath it has left on a rope, 1 to 0. */
  wind = 1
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

  /* How often it wants to be fed before it knows him: once, if its kind goes after whoever feeds it. */
  get needs(): number {
    return this.kind.quirk === 'follows' ? 1 : WINS.least + (this.beat > 1 ? 1 : 0)
  }

  get tame(): boolean {
    return this.fed >= this.needs
  }

  /* Off the ground, so fast. */
  jumps(v: number): void {
    this.rises = v
  }

  get aloft(): boolean {
    return this.up > 0 || this.rises > 0
  }

  private falls(dt: number): void {
    if (this.aloft) {
      this.rises -= MOVES.pull * dt
      this.up = Math.max(0, this.up + this.rises * dt)
      if (this.up === 0) {
        this.rises = 0
      }
    }
  }

  begin(does: Does, lasts: number): void {
    this.does = does
    this.lasts = lasts
  }

  /* Whoever has it moves it, till he lets it go: false once it is its own again. */
  goesLed(dt: number, land: Land): boolean {
    if (this.led?.step(dt, land) === true) {
      return true
    }
    this.led = null
    this.down = false
    return false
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

  /* How far its head is turned: to what it heeds, or about it when it looks up. */
  private turned(): number {
    const { heeds } = this
    if (heeds !== null) {
      return clamp(turnTo(this.yaw, wayTo(this, heeds)), -1.25, 1.25)
    }
    return this.does === 'look' && !this.dead ? Math.sin(this.t * 0.9 * this.beat) * 0.9 : 0
  }

  /* How it holds itself follows what it does, a little behind. */
  holds(dt: number, { high, sunk }: { high: number; sunk: number }): void {
    const { pose, kind: { plan, built }, does } = this
    const { walk, run } = HABITS[plan]
    const much = this.young ? 0.6 : 1
    this.t += dt
    this.high += (high - this.high) * (1 - Math.exp(-dt * MOVES.rises))
    this.sunk = near(this.sunk, sunk, dt * 8)
    this.falls(dt)
    this.wet = Math.max(0, this.wet - dt)
    this.shuns -= dt
    if (this.led?.is !== 'rope') {
      this.wind = Math.min(1, this.wind + dt * MOVES.winds)
    }
    pose.yaw = this.yaw + (this.wet > 0 ? Math.sin(this.t * MOVES.shakes) * 0.22 * Math.min(1, this.wet) : 0)
    pose.fallen = near(pose.fallen, this.down ? 1 : 0, dt * (this.down ? MOVES.falls : MOVES.stands))
    pose.tied = this.tame && !this.young
    pose.going = clamp(this.speed / (walk * 0.55))
    pose.run = smooth(STRIDE.from, STRIDE.to, this.speed / run)
    const stride = built.legs === 6 ? STRIDE.crawl : mix(STRIDE.walk, STRIDE.run, pose.run)
    pose.phase = (pose.phase + (this.speed * dt) / (stride * built.leg * much)) % 1
    pose.lies = near(pose.lies, does === 'lie' ? 1 : 0, dt * MOVES.lies)
    const down = does === 'graze' || does === 'drink' ? 1 : does === 'lie' && this.lasts < 9 ? 0.55 : 0
    pose.low = near(pose.low, down, dt * (down > pose.low ? MOVES.low : MOVES.up))
    pose.crouch = near(pose.crouch, this.crouch, dt * MOVES.crouches)
    this.bristles = Math.max(0, this.bristles - dt)
    pose.hackles = near(pose.hackles, this.bristles > 0 ? 1 : 0, dt * MOVES.bristles)
    pose.look += (this.turned() - pose.look) * (1 - Math.exp(-dt * MOVES.look))
    pose.breath = Math.sin(this.t * (1.6 + pose.run * 5 + (1 - this.wind) * 6)) * (this.dead ? 0 : 1 + (1 - this.wind) * 1.6)
    pose.chews = down === 1 && !this.dead ? Math.max(0, Math.sin(this.t * 7 * this.beat)) : 0
    const flicks = Math.sin(this.t * 0.45 * this.beat) > 0.55
    pose.wag = this.wet > 0 || this.led?.is === 'comes' ? Math.sin(this.t * 11) : flicks ? Math.sin(this.t * 7) : Math.sin(this.t * 0.8) * 0.25
    pose.blinks = this.dead || (this.t * this.beat) % 3.7 < 0.13 || (does === 'lie' && this.lasts < 9 && this.heeds === null)
  }
}
