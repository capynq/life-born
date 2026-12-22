import { C } from '../../render/palette'
import { darker, ruled, type FaceKit } from './kit'
import type { Marking } from './sculptor'
import { ball, tube, type V3 } from './solids'
import { GAZES } from './traits.constants'

/* Scaled peoples (LB-134): broad mouths, slit eyes, a shell, a hood or a frill. */

const BELLIES = ['bone', 'sand', 'pale', 'peach'] as const
const IRISES = ['gold', 'orange', 'moss', 'rose'] as const

function spots(k: FaceKit): (x: number, y: number) => boolean {
  const spotted = k.chance(0.6)
  const at = Array.from({ length: 8 }, (): V3 => [k.of(-13, 13), k.of(-10, 3), k.of(1.2, 2.6)])
  return (x, y) => spotted && at.some(([sx, sy, r]) => Math.hypot(x - sx, y - sy) < r)
}

export function frog(k: FaceKit): void {
  const coat = k.coat('frog')
  const belly = k.pickSkin(BELLIES)
  const spot = spots(k)
  k.head([ball(0, 0, 0, 14.5, 9.5, 11), ball(0, 5, 2, 14, 7, 10)], { ramp: coat, wet: true, mark: (x, y) => (y > 5.6 - x * x * 0.012 ? belly : spot(x, y) ? darker(coat) : undefined) }, 4)
  for (const s of [-1, 1]) {
    k.head([ball(s * 8.6, -8, 4, 5.4, 5.2, 5)], { ramp: coat, wet: true }, 1.5)
  }
  k.eyePair(k.pick(GAZES.frog), 8.8, -8.2, 8.6, k.pickSkin(IRISES))
  k.mouth(5.6, 11, 12, 2.6)
  k.stamp([0, 1, 11.5], 'n.n', { n: coat[1] })
  if (k.chance(0.5)) {
    k.body([ball(0, -11 - k.twitch, 6, 9, 6 + k.twitch, 6)], { ramp: belly, wet: true })
  }
  k.shoulders = { wide: k.of(19, 22), high: 6, neck: 9 }
  k.at = [28, 29]
  k.neckSkin = belly
}

export function turtle(k: FaceKit): void {
  const coat = k.coat('turtle')
  const belly = k.pickSkin(BELLIES)
  const shell = k.accent(['brown', 'slate', 'coral', 'bark'])
  const spot = spots(k)
  k.body([ball(0, -8, -12, 25, 22, 9)], { ramp: shell, mark: (x, y) => (Math.abs(((x + 200) % 10) - 5) < 0.8 || Math.abs(((y + 200 + Math.floor((x + 200) / 10) * 5) % 11) - 5) < 0.8 ? darker(shell) : undefined) })
  k.body([ball(0, -9, -14, 27, 24, 8)], belly)
  k.head([ball(0, 0, 0, 10.8, 9.8, 11), ball(0, 4.5, 6, 8, 6, 8)], { ramp: coat, mark: (x, y) => (y > 7.5 || (y > -3 && Math.abs(Math.abs(x) - 8.5) < 1) ? belly : spot(x, y) ? darker(coat) : undefined) }, 4)
  k.mouth(6.4, 6.4, 13, 1.6, 0.08)
  k.stamp([0, 2.2, 13.8], 'n.n', { n: coat[0] })
  k.eyePair(k.pick(GAZES.turtle), 6.2, -1.2, 9.4, k.pickSkin(IRISES), 1)
  k.shoulders = { wide: 17, high: 5, neck: 6.5 }
  k.at = [28, 26]
}

function reptileFace(k: FaceKit, mark: Marking, muzzle: { wide: number; long: number }): void {
  const coat = k.skin
  k.head([ball(0, -1, 0, 11, 9.8, 11), ball(0, 4, 8, muzzle.wide, 5.2, muzzle.long)], { ramp: coat, mark }, 4)
  for (const s of [-1, 1]) {
    k.head([ball(s * 6.6, -4.6, 6, 3.4, 2, 4, { roll: s * 0.25 })], coat, 1)
  }
  k.mouth(5.6, muzzle.wide - 0.5, muzzle.long + 7, 2, 0.12)
  k.stamp([0, 1.6, muzzle.long + 7], 'n.n', { n: coat[0] })
  k.eyePair(k.pick(GAZES.scale), 6.6, -1.4, 9.6, k.pickSkin(IRISES))
  k.shoulders = { wide: k.of(17, 21), high: k.of(6, 9), neck: 6.5 }
  k.at = [30, 27]
}

/* A serpent with its hood spread. */
export function serpent(k: FaceKit): void {
  const coat = k.coat('serpent')
  const belly = k.pickSkin(BELLIES)
  const spot = spots(k)
  k.head([ball(0, 5, -5, k.of(17, 21) + k.twitch, 17, 4), ball(0, 18, -5, 11, 9, 4)], { ramp: coat, mark: (x, y) => (Math.abs(x) < 9 ? (ruled(y, 4) ? darker(belly) : belly) : Math.hypot(Math.abs(x) - 13, y - 1) < 2.6 ? darker(coat) : undefined) }, 4)
  reptileFace(k, (x, y) => (y > 6 ? belly : spot(x, y) ? darker(coat) : undefined), { wide: 7.5, long: 8 })
  if (k.chance(0.6)) {
    k.stamp([0, 8.6, 16], k.twitch === 1 ? '.r. .r. r.r' : 'r.r', { r: C.starRed })
  }
  k.neckSkin = belly
}

/* A lizard with a frill or a comb. */
export function lizard(k: FaceKit): void {
  const coat = k.coat('lizard')
  const belly = k.pickSkin(BELLIES)
  const frill = k.accent(['gold', 'red', 'teal', 'rose', 'orange'])
  const spot = spots(k)
  if (k.shape('lizard', 2) === 0) {
    for (let i = 0; i < 7; i++) {
      const a = i / 2 - 1.5
      k.head([ball(Math.sin(a) * 14, -1 - Math.cos(a) * 12, -5, 3.4, 7 + (i === 5 ? k.twitch * 1.5 : 0), 1.6, { roll: a })], frill, 1)
    }
  } else {
    for (let i = 0; i < 5; i++) {
      k.head(tube([[0, i * 0.6 - 10, 6 - i * 4], [0, i * 0.5 - 15 - (i === 1 ? k.twitch : 0), 3 - i * 4.4]], 2.2, 0.7), frill, 1)
    }
  }
  reptileFace(k, (x, y) => (y > 6 ? belly : spot(x, y) || (Math.abs(x) < 1.4 && y < -2) ? darker(coat) : undefined), { wide: 7, long: 10 })
}

