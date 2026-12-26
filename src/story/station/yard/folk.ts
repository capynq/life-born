import { clamp, hash } from '../../base/math'
import type { Spot } from '../plans/plan'
import { CRANE, FOLK } from './yard.constants'

/* One of the people at work there. */
export interface Person extends Spot {
  how: 'stand' | 'step' | 'float'
  left: boolean
  gait: number
  /* The light of their work. */
  arc: boolean
  bears: boolean
  /* What they hang on. */
  cord: Spot | null
  /* Seconds since they were glad, and how high they are off the ground by it. */
  glad: number
  hop: number
}

type Post = { at: 'walk'; y: number; from: number; to: number; bears?: boolean } | { at: 'ridge'; by: number; arc: boolean } | { at: 'cord'; by: number; y: number; up: number } | { at: 'crane' }

/* Who does what: on the ways, on the roof, at the door, on her back, on cords along her side, and in the crane. */
const POSTS: readonly Post[] = [
  { at: 'ridge', by: -44, arc: true }, { at: 'ridge', by: 62, arc: true }, { at: 'ridge', by: -150, arc: false },
  { at: 'cord', by: 16, y: 16, up: 34 }, { at: 'cord', by: -84, y: -72, up: 58 }, { at: 'cord', by: 104, y: 74, up: 40 }, { at: 'crane' },
  { at: 'walk', y: -330, from: 600, to: 860 }, { at: 'walk', y: -330, from: 900, to: 1290, bears: true }, { at: 'walk', y: -330, from: 1330, to: 1540 },
  { at: 'walk', y: 206, from: 600, to: 900 }, { at: 'walk', y: 206, from: 980, to: 1290, bears: true }, { at: 'walk', y: 206, from: 1320, to: 1600 },
  { at: 'walk', y: -239, from: 402, to: 440 }, { at: 'walk', y: -276, from: 60, to: 164 }, { at: 'walk', y: -276, from: 262, to: 372 },
  { at: 'walk', y: -12, from: -196, to: -130 }, { at: 'walk', y: -12, from: -170, to: -104 },
]

/* How far she is, and where the last of her ribs stands: beyond it there is nothing to stand on or to hang from. */
export interface Reach { edge: number; tail: number }
interface Mind { to: number; rests: number; met: boolean }

const start = (p: Post): number => (p.at === 'walk' ? p.from : 0)

/* All of them, and what they are at. */
export class Folk {
  readonly all: Person[]
  private readonly minds: Mind[]
  private t = 0
  private n = 0

  constructor(private readonly ridge: (x: number) => number, private readonly calm: boolean, reach: Reach, crane: Spot) {
    this.all = POSTS.map((p, k) => ({ x: start(p) + (p.at === 'walk' ? hash(k, 5) * (p.to - p.from) : 0), y: 0, how: 'stand', left: hash(k, 6) > 0.5, gait: 0, arc: false, bears: false, cord: null, glad: Infinity, hop: 0 }))
    this.minds = POSTS.map((_, k) => ({ to: NaN, rests: hash(k, 7) * FOLK.rests, met: false }))
    this.step(0, reach, crane, null)
  }

  /* `him`: where he is, if he is out there. */
  step(dt: number, { edge, tail }: Reach, crane: Spot, him: Spot | null): void {
    this.t += dt
    POSTS.forEach((p, k) => {
      const one = this.all[k]
      this.place(p, one, this.minds[k], dt, edge, crane)
      if (p.at !== 'walk' && p.at !== 'crane' && one.x > tail) {
        Object.assign(one, { how: 'float', arc: false, cord: null })
      }
      one.glad += dt
      one.hop = one.glad < FOLK.hopS && !this.calm ? Math.abs(Math.sin((one.glad / FOLK.hopS) * Math.PI * 3)) * FOLK.hop * (1 - one.glad / FOLK.hopS) : 0
      this.see(one, this.minds[k], him)
    })
  }

  /* They are glad with him, one a little after the other. */
  cheer(at: Spot, far: number = FOLK.cheers): void {
    this.all.forEach((one, k) => {
      const d = Math.hypot(one.x - at.x, one.y - at.y)
      one.glad = d < far ? -0.1 - d / 700 - hash(k, 9) * 0.2 : one.glad
    })
  }

  private see(one: Person, mind: Mind, him: Spot | null): void {
    const near = him !== null && Math.hypot(one.x - him.x, one.y - him.y) < FOLK.looks
    if (near && him !== null) {
      one.left = him.x < one.x
      one.how = one.how === 'step' ? 'stand' : one.how
      if (!mind.met) {
        one.glad = 0
      }
    }
    mind.met = near
  }

  private place(p: Post, one: Person, mind: Mind, dt: number, edge: number, crane: Spot): void {
    if (p.at === 'crane') {
      Object.assign(one, { x: crane.x - CRANE.reach + 26, y: -355, how: 'stand', left: false })
    } else if (p.at === 'cord') {
      const sway = this.calm ? 0 : Math.sin(this.t * 0.5 + p.by) * 3
      one.x += this.first(one, edge + p.by) ? edge + p.by - one.x : clamp(edge + p.by - one.x, -FOLK.pace * dt, FOLK.pace * dt)
      Object.assign(one, { y: p.y - 44 + sway, how: 'float', left: p.by < 0, arc: true, cord: { x: one.x + (p.by < 0 ? -26 : 26), y: p.y - 44 - p.up } })
    } else {
      this.walks(p, one, mind, dt, edge)
      one.y = p.at === 'ridge' ? this.ridge(one.x) : p.y
      one.arc = p.at === 'ridge' && p.arc && one.how === 'stand'
      one.bears = p.at === 'walk' && p.bears === true
    }
  }

  private first(one: Person, to: number): boolean {
    return one.y === 0 || Math.abs(to - one.x) > 700
  }

  /* From one end of their way to the other, with a rest at each. */
  private walks(p: Extract<Post, { at: 'walk' | 'ridge' }>, one: Person, mind: Mind, dt: number, edge: number): void {
    if (p.at === 'ridge') {
      const to = Math.max(edge + p.by, 640)
      mind.to = Number.isNaN(mind.to) || Math.abs(to - mind.to) > 20 ? to : mind.to
      one.x = this.first(one, to) ? to : one.x
    } else if (Number.isNaN(mind.to) || (mind.rests <= 0 && Math.abs(mind.to - one.x) < 1)) {
      mind.to = p.from + hash(this.n++, 11) * (p.to - p.from)
      mind.rests = FOLK.rests * (0.4 + hash(this.n, 12))
    }
    mind.rests -= dt
    const off = mind.to - one.x
    if (this.calm || Math.abs(off) < 1 || (p.at === 'walk' && mind.rests > 0)) {
      one.how = 'stand'
      one.left = p.at === 'ridge' ? p.by > 0 : one.left
      return
    }
    const d = clamp(off, -FOLK.pace * dt, FOLK.pace * dt)
    one.x += d
    one.gait += Math.abs(d) / 26
    one.how = 'step'
    one.left = d < 0
  }
}
