import { darker, type FaceKit } from './kit'
import type { Marking } from './sculptor'
import { SKINS, type Ramp } from './skins.constants'
import { ball, tube, type V3 } from './solids'
import { GAZES } from './traits.constants'

/* Soft peoples (LB-134): arms for a beard, a coiled house, stalks, a bell or a plume. */

const COILS = ['coral', 'brown', 'plum', 'sea', 'rose', 'red'] as const
const BANDS = ['bone', 'sand', 'pale'] as const
const IRISES = ['gold', 'sky', 'moss', 'orange'] as const

const blush = (k: FaceKit, x: number, y: number, z: number): void => k.stampPair(x, y, z, 'cc', { c: SKINS.coral[3] })

export function octopus(k: FaceKit): void {
  const coat = k.coat('octopus')
  const tall = k.of(13, 17)
  const lean = k.of(-2, 4)
  const wave = k.twitch * 1.6
  const spots = Array.from({ length: 7 }, (): V3 => [k.of(-10, 10), k.of(-19, -5), k.of(1.4, 2.8)])
  k.head([ball(lean, -8, -3, 13, tall, 12, { roll: 0.12 }), ball(0, 3, 1, 11.5, 8, 10)], { ramp: coat, shine: 0.05, mark: (x, y, z) => (z > -4 && spots.some(([sx, sy, r]) => Math.hypot(x - sx, y - sy) < r) ? darker(coat) : undefined) }, 5)
  for (const s of [-1, 1]) {
    k.head([ball(s * 7, -0.5, 7.5, 4.6, 4.6, 4)], coat, 1)
  }
  for (let i = 0; i < 6; i++) {
    const u = (i - 2.5) / 2.5
    const x = u * 9.5
    const z = 8.5 - u * u * 5
    const long = 15 - Math.abs(u) * 2 + k.of(-2, 2)
    const curl = k.of(-2.5, 2.5) + u * 4
    const sway = i === 4 ? wave : 0
    k.head(tube([[x, 6, z], [x + u * 1.5, 11, z + 2.5], [x + curl * 0.5 + sway, 6 + long * 0.7, z + 3], [x + curl + u * 2 + sway * 1.5, 6 + long, z + 2]], 2.9, 1.1), coat, 0.6)
  }
  k.eyePair(k.pick(GAZES.octopus), 7.2, -0.8, 11.4, k.pickSkin(['gold', 'sky', 'moss']))
  k.shoulders = { wide: k.of(18, 21), high: 6, neck: 7 }
  k.at = [28, 28]
  k.pitch = 0
}

function spiralMark(cx: number, cy: number, radius: number, coil: Ramp, band: Ramp): Marking {
  return (x, y) => {
    const u = Math.hypot(x - cx, y - cy) / (radius / 2.6) - Math.atan2(y - cy, x - cx) / (Math.PI * 2)
    const t = u - Math.floor(u)
    return t < 0.2 ? darker(coil) : t < 0.45 ? band : undefined
  }
}

/* A snail with its house on its back and its eyes on stalks. */
export function snail(k: FaceKit): void {
  const coat = k.coat('snail')
  const coil = k.accent(COILS)
  k.body([ball(9, -22, -13, 17, 18, 11)], { ramp: coil, wet: true, mark: spiralMark(9, -22, 17, coil, k.pickSkin(BANDS)) })
  k.head([ball(0, 3, 1, 9.5, 9.5, 9), ball(0, 8, 2, 8, 7, 8)], { ramp: coat, wet: true }, 4)
  for (const s of [-1, 1]) {
    const w = k.stir(s) * 2
    k.head(tube([[s * 4, -3, 3], [s * 5, -9, 4], [s * 6.4 + w, w * 0.6 - 15, 5]], 2.3, 1.9), coat, 1)
    k.head([ball(s * 6.6 + w, w * 0.6 - 17, 5.4, 4.6)], { ramp: coat, wet: true }, 0.4)
  }
  k.eyePair(k.pick(GAZES.snail), 6.6, -17, 10, k.pickSkin(IRISES))
  k.mouth(5.6, 4.6, 10, 2, 0.06)
  blush(k, 5.6, 3.8, 9)
  k.shoulders = { wide: 16, high: 5, neck: 7 }
  k.at = [25, 30]
}

export function nautilus(k: FaceKit): void {
  const coat = k.coat('nautilus')
  const coil = k.accent(COILS)
  const band = k.pickSkin(BANDS)
  k.head([ball(5, -7, -4, 16, 15, 11)], { ramp: coil, wet: true, mark: (x, y) => (Math.sin(Math.atan2(y + 4, x - 8) * 9 + Math.hypot(x - 8, y + 4) * 0.35) > 0.35 ? band : undefined) })
  k.head([ball(0, 3, 3, 9.8, 9, 9)], { ramp: coat, wet: true })
  for (let i = 0; i < 7; i++) {
    const u = (i - 3) / 3
    const sag = u * u * 3
    k.head(tube([[u * 7.5, 9, 9 - sag], [u * 9, 14, 11 - sag], [u * 11 + k.of(-1.5, 1.5) + (i === 5 ? k.twitch * 1.6 : 0), 19 + k.of(-2, 1), 11 - sag]], 2.1, 0.9), coat, 0.4)
  }
  k.eyePair(k.pick(['goat', 'big', 'sleepy']), 5.4, 2, 11, k.pickSkin(IRISES))
  k.shoulders = { wide: 17, high: 6, neck: 6 }
  k.at = [28, 28]
}

export function shell(k: FaceKit): void {
  const coat = k.coat('shell')
  const coil = k.accent(COILS)
  const band = k.pickSkin(BANDS)
  const ribs: Marking = (x, y) => {
    const u = (Math.atan2(x, 13 - y) + 3) * 5.2
    const out = Math.hypot(x, 13 - y)
    return u - Math.floor(u) < 0.2 ? darker(coil) : out > 25.5 && out < 28 ? band : undefined
  }
  k.head([ball(0, -3, -6, 20, 16, 5), ball(-9, -8, -6, 9, 9.6, 4), ball(9, k.twitch * -1.4 - 8, -6, 9, 9.6, 4), ball(0, -11, -6, 9, 10, 4)], { ramp: coil, wet: true, mark: ribs }, 1)
  k.head([ball(0, 3, 3, 9.8, 9, 9)], { ramp: coat, wet: true })
  k.mouth(7.6, 4, 11, 1.8, 0.08)
  k.eyePair(k.pick(['doe', 'big', 'mid']), 5.4, 2, 11, k.pickSkin(IRISES))
  k.shoulders = { wide: 17, high: 6, neck: 6 }
  k.at = [28, 29]
}

/* A jelly: a tall spotted bell with thin arms, or a wide flat one with a frilled brim and ruffled ribbons. */
export function jelly(k: FaceKit): void {
  const coat = k.coat('jelly')
  const pale = k.pickSkin(BANDS)
  const tall = k.shape('jelly', 2) === 0
  const second = k.accent(['rose', 'gold', 'teal', 'plum'])
  for (let i = 0; i < 7; i++) {
    const u = (i - 3) / 3
    const w = (i === 4 ? k.twitch * 2 : 0) + k.of(-2, 2)
    const foot = 28 + k.of(-3, 1)
    if (tall) {
      k.head(tube([[u * 9, 4, 2], [u * 10 + w * 0.5, 13, 3], [u * 9 - w * 0.4, 21, 3], [u * 11 + w, foot, 3]], 1.5, 0.7), i % 2 === 1 ? coat : pale, 0.3)
    } else if (i % 2 === 1) {
      k.head(Array.from({ length: 9 }, (_, j) => ball(u * 12 + Math.sin(j * 1.5 + i) * 2.4 + w * j * 0.1, 5 + j * 2.8, 3, 3.6 - j * 0.24, 2.2, 1.6)), i === 3 ? pale : second, 0.4)
    }
  }
  if (tall) {
    k.head([ball(0, -8, 0, 13, 18, 11.5)], { ramp: coat, wet: true, shine: 0.05, mark: (x, y) => ([[-6, -17], [2, -21], [7, -14], [-1, -12], [-9, -9]].some(([sx, sy]) => Math.hypot(x - sx, y - sy) < 2) ? pale : undefined) })
    k.head(Array.from({ length: 9 }, (_, i) => ball((i - 4) * 2.8, 7.4 - Math.abs(i - 4) * 0.5, 8 - Math.abs(i - 4) * 1.6, 2)), coat, 0.5)
  } else {
    k.head([ball(0, -2, 0, 21, 9.6, 14)], { ramp: coat, wet: true, shine: 0.05, mark: (x, y) => (Math.hypot(x * 0.5, y + 10) < 3.6 ? pale : ((Math.abs(x) + 1.5) % 7 < 1 && y > -4) || Math.abs(x) > 19 ? darker(coat) : undefined) })
    k.head(Array.from({ length: 13 }, (_, i) => ball((i - 6) * 3.3, 5 - Math.abs(i - 6) * 0.5, 10.4 - (i - 6) ** 2 * 0.3, 2.5, 2.8, 2)), second, 0.6)
  }
  k.mouth(2.6, 3, 13, 1.6, 0.05)
  k.eyePair(k.pick(GAZES.jelly), tall ? 5.2 : 7, tall ? -2.6 : -1.6, tall ? 10.6 : 12.4, k.pickSkin(IRISES))
  k.stampPair(tall ? 8.6 : 11, 1.4, 9, 'cc', { c: SKINS.rose[3] })
  k.shoulders = { wide: 15, high: 3, neck: 0 }
  k.at = [28, tall ? 27 : 23]
}

/* Tall ringed peoples with a plume: a fan of feathers, or a crown of arms. */
export function worms(k: FaceKit): void {
  const coat = k.coat('worms')
  const plume = k.accent(['red', 'gold', 'teal', 'orange'])
  const t = k.twitch
  if (k.shape('worms', 2) === 0) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 8) * 2.5 - 1.25 + (i === 6 ? t * 0.15 : 0)
      const z = (i % 2) * 2
      k.head(tube([[Math.sin(a) * 4, -9, -2], [Math.sin(a) * 11, -10 - Math.cos(a) * 9, z - 2], [Math.sin(a) * 15, -10 - Math.cos(a) * 14, z]], 1.6, 2.2), plume, 0.4)
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1
      const u = i % 3
      k.head(tube([[s * (2 + u * 3), -9, 2 - u], [s * (5 + u * 5), -17 + u * 3, 2], [s * (8 + u * 5.4) + (i === 4 ? t * 2 : 0), -15 + u * 4, 4], [s * (6 + u * 5.4), -11 + u * 4, 5]], 2, 0.9), plume, 0.4)
    }
  }
  k.head([ball(0, -3, 0, 9.6, 9, 9), ball(0, 5, 0, 9.4, 8, 9), ball(0, 13, 0, 9, 7, 8)], { ramp: coat, wet: true, mark: (_x, y) => (Math.floor(y + 60) % 5 === 0 && (y > 7 || y < -7) ? darker(coat) : undefined) }, 2)
  k.mouth(5.4, 4.4, 9.4, 2, 0.06)
  k.eyePair(k.pick(GAZES.worms), 4.6, -0.6, 8.6, k.pickSkin(IRISES))
  blush(k, 6.4, 3.4, 7.6)
  k.shoulders = { wide: 16, high: 5, neck: 8.4 }
  k.at = [28, 29]
}

