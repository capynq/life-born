import { hash } from '../../../base/math'
import { PACE, type Act } from './folk.constants'

/* How one holds himself. The hands: to the side, up and ahead, in the measures of a villager. */
export interface Pose {
  going: number
  bend: number
  sits: number
  lies: number
  floats: number
  /* 0 seen from the side, 1 with his back to us, -1 with his face. */
  away: number
  head: number
  nod: number
  rise: number
  al: number
  au: number
  af: number
  bl: number
  bu: number
  bf: number
}

export const newPose = (): Pose => ({ going: 0, bend: 0, sits: 0, lies: 0, floats: 0, away: -0.2, head: 0, nod: 0, rise: 0, al: 2.6, au: 4.4, af: 0.4, bl: -2.6, bu: 4.4, bf: 0.4 })
const KEYS = Object.keys(newPose()) as (keyof Pose)[]

/* Every limb goes to where it is to be, the soonest first and then ever slower: no two pictures of it are far apart. */
export function eases(now: Pose, to: Pose, dt: number): void {
  const [quick, slow] = [1 - Math.exp(-dt * PACE.limbs), 1 - Math.exp(-dt * PACE.lies)]
  for (const k of KEYS) {
    now[k] += (to[k] - now[k]) * (k === 'lies' || k === 'sits' ? slow : quick)
  }
}

const hands = (p: Pose, a: readonly [number, number, number], b: readonly [number, number, number]): void => {
  p.al = a[0]
  p.au = a[1]
  p.af = a[2]
  p.bl = b[0]
  p.bu = b[1]
  p.bf = b[2]
}

/* 0 most of the time, and up to 1 and back once in `every` seconds, for `lasts` of them. */
const once = (t: number, every: number, lasts: number, at = 0): number => {
  const q = (((t / every + at) % 1) * every) / lasts
  return q < 1 ? Math.sin(q * Math.PI) : 0
}

/* Nobody stands like a post: now and then one looks about, and the weight goes from foot to foot. */
function rests(p: Pose, t: number, n: number): void {
  p.going = p.bend = p.sits = p.lies = p.floats = p.rise = 0
  p.away = -0.42 + 0.08 * Math.sin(t * 0.4 + n)
  p.head = 0.9 * (once(t, 7 + (n % 3), 2.4, hash(n, 5)) - once(t, 9 + (n % 4), 2, hash(n, 6)))
  p.nod = 0
  const sways = 0.12 * Math.sin(t * 1.1 + n)
  hands(p, [2.6, 4.4, 0.4 + sways], [-2.6, 4.4, 0.4 - sways])
}

const sit = (p: Pose): void => {
  p.sits = 1
  p.rise = 2.6
}

type Does = (p: Pose, t: number, n: number) => void
/* What each does with himself at his work, `t` seconds into it. */
const DOES: Readonly<Record<Act, Does>> = {
  stand: () => undefined,
  tend: (p, t) => {
    const down = 0.5 + 0.5 * Math.sin(t * 0.9)
    p.bend = 0.2 + 0.2 * down
    hands(p, [0.9, 9 - down * 1.5 + 0.4 * Math.sin(t * 5), 4.6 + 0.6 * Math.sin(t * 2.3)], [-0.9, 8 + 0.5 * Math.sin(t * 4.1), 4.2 - 0.7 * Math.sin(t * 1.7)])
    p.nod = 0.12
  },
  stir: (p, t) => {
    const tastes = once(t, 7, 1.6)
    p.bend = 0.12
    hands(p, [0.6, 9.6 + tastes * 1.6 + 0.3 * Math.sin(t * 4), 4.4 - tastes * 2.4 + 0.7 * Math.cos(t * 4)], [-2.2, 6.4, 2.2])
    p.nod = 0.12 - tastes * 0.5
  },
  eat: (p, t, n) => {
    sit(p)
    const bite = once(t, 4.2, 1.3, hash(n, 9))
    const tells = once(t, 9, 3.4, (n % 2) * 0.5)
    const beat = tells * Math.sin(t * 6) * 0.8
    hands(p, [0.5 + tells * 1.2, 7.4 + bite * 3 + tells * 1.6 + beat, 3.8 - bite * 1.6], [-1.3 - tells, 7.2 + tells * 1.2 - beat, 3.6])
    p.nod = 0.02 - bite * 0.3 + tells * 0.16 * Math.sin(t * 5)
    p.bend = 0.08 * bite
  },
  sleep: (p) => {
    p.lies = 1
    hands(p, [1.2, 6, 1.4], [-1.2, 5, 1.4])
  },
  gaze: (p, t, n) => {
    sit(p)
    p.away = 1
    const points = once(t, 11, 2.6, hash(n, 4))
    hands(p, [2.7 + points * 0.6, 4.6 + points * 5.4, 0.8 + points * 2.6], [-2.6, 4.6, 0.8])
    p.head = 0.7 * (once(t, 11, 3, hash(n, 4) + 0.3) - once(t, 13, 2.4, hash(n, 8)))
  },
  type: (p, t) => {
    sit(p)
    const thinks = once(t, 12, 3)
    hands(p, [0.9, 7.6 + (1 - thinks) * 0.5 * Math.max(0, Math.sin(t * 13)) + thinks * 2.4, 4.4 - thinks * 2.4], [-0.9, 7.6 + 0.5 * Math.max(0, Math.sin(t * 11 + 2)), 4.4])
    p.bend = 0.12
    p.nod = -0.3 * thinks
  },
  mend: (p, t) => {
    const up = 0.5 + 0.5 * Math.sin(t * 3.1)
    p.bend = 0.18 + 0.2 * (1 - up)
    hands(p, [0.6, 7 + up * 3.4, 4.4 - up * 0.8], [-1.6, 7.6, 3.8])
  },
  steer: (p, t) => {
    hands(p, [1.6, 9 + Math.sin(t * 1.4), 3.6], [-1.6, 9 - Math.sin(t * 1.4), 3.6])
  },
  light: (p, t) => {
    const up = Math.min(1, t * 3)
    hands(p, [1.2, 5 + 8.6 * up, 1 + 3.4 * up], [-2.4, 4.4, 0.4])
    p.nod = -0.3 * up
    p.rise = up
  },
  play: (p, t, n) => {
    p.floats = 1
    p.away = -0.45
    hands(p, [3.6 + 0.6 * Math.sin(t * 1.2), 8.6 + Math.sin(t * 0.9), 1.6], [-3.6 - 0.6 * Math.sin(t * 1.1 + n), 8.2 - Math.sin(t * 0.8), 1.2])
  },
}

export function holds(p: Pose, act: Act, t: number, n: number): void {
  rests(p, t, n)
  DOES[act](p, t, n)
}

/* On the way: over the floor by strides, or afloat. */
export function goes(p: Pose, t: number, n: number, floats: boolean): void {
  rests(p, t, n)
  p.head *= 0.4
  p.away = -0.26
  if (floats) {
    p.floats = 1
    p.bend = 0.5
    hands(p, [1.8, 9.4 + 0.4 * Math.sin(t * 2), 3.2], [-2.4, 7.4, 1])
  } else {
    p.going = 1
  }
}
