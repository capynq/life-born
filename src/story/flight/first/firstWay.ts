import { mix, smooth, TAU } from '../../base/math'
import type { StorySystem, World } from '../../system/storySystem'
import { REACH } from '../../touch/touch.constants'
import { BEGINS, WAY } from './first.constants'

/* What the flight asks of him who guides him to his first ground. */
export interface Guides {
  /* He has not stood on a ground yet. */
  readonly learns: boolean
  /* The world to go to, until he has. */
  readonly first: World | null
}

/* How near a straight way from (ax, ay) to (bx, by) comes to a place. */
function passes(ax: number, ay: number, bx: number, by: number, x: number, y: number): number {
  const [dx, dy] = [bx - ax, by - ay]
  const f = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(ax + dx * f - x, ay + dy * f - y)
}

/* How much stands in the way from there to the world, 0 for nothing. */
function blocked({ worlds, belts, sunR }: StorySystem, to: World, x: number, y: number): number {
  const lacks = (d: number, need: number): number => Math.max(0, 1 - d / need)
  let sum = lacks(passes(x, y, to.x, to.y, 0, 0), sunR * BEGINS.sun)
  for (const w of worlds) {
    if (w !== to) {
      sum += lacks(passes(x, y, to.x, to.y, w.x, w.y), w.r * (w.parent === null ? BEGINS.worlds : BEGINS.moons))
    }
  }
  const from = Math.hypot(x, y)
  return sum + belts.reduce((all, b) => all + lacks(Math.abs(from - b.r), b.wide * BEGINS.belt), 0)
}

/* What speaks against a place on side `a` of that world. */
function costs(system: StorySystem, to: World, a: number): number {
  const off = offOf(to)
  const [dx, dy] = [Math.cos(a) * off, Math.sin(a) * off]
  const unseen = Math.max(0, (Math.abs(dx) + to.r) / BEGINS.across - 1, (Math.abs(dy) + to.r) / BEGINS.up - 1)
  return (blocked(system, to, to.x + dx, to.y + dy) + unseen * 2) * BEGINS.blocked + Math.abs(Math.sin(a)) * BEGINS.tall
}

/* So far off its middle she lies. */
export const offOf = (to: World): number => to.r * REACH.first + BEGINS.run

/* The side of that world on which she lies out of the bang: nothing stands between. */
export function firstSide(system: StorySystem, to: World): number {
  const round = Math.atan2(to.vy, to.vx)
  let best = 0
  let least = Infinity
  for (let k = 0; k < BEGINS.sides; k++) {
    const a = (k / BEGINS.sides) * TAU
    const cost = costs(system, to, a) - Math.cos(a - round) * BEGINS.ahead
    if (cost < least) {
      least = cost
      best = a
    }
  }
  return best
}

/* Which way round it is clearer, if where she lies something comes near: -1, 0 or 1. */
export function clearer(system: StorySystem, to: World, a: number): number {
  const off = offOf(to)
  if (blocked(system, to, to.x + Math.cos(a) * off, to.y + Math.sin(a) * off) < 0.02) {
    return 0
  }
  const [less, more] = [costs(system, to, a - BEGINS.feels), costs(system, to, a + BEGINS.feels)]
  return Math.sign(less - more)
}

/* The pace on that way: slower than anywhere, so that who has never flown her does not shoot past; far off it she is the faster the farther, but only with her nose on it, so that he who turns away is not lost. */
export function firstPace(to: World, x: number, y: number, heading: number): number {
  const off = Math.hypot(x - to.x, y - to.y) - to.r * REACH.first
  const faces = smooth(0, 0.8, Math.cos(heading - Math.atan2(to.y - y, to.x - x)))
  const out = smooth(0, WAY.fades, off)
  /* Beside it she leaves as fast as she comes. */
  return mix(WAY.near, WAY.far, out) * mix(1, WAY.astray, out * (1 - faces)) + Math.max(0, off - WAY.fades * 2) * WAY.back * faces
}
