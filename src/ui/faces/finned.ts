import { C } from '../../render/palette'
import { darker, ruled, type FaceKit } from './kit'
import { SKINS, type Ramp } from './skins.constants'
import { around, ball, bothSides, tube } from './solids'
import { GAZES } from './traits.constants'

/* Smooth peoples of the water (LB-134): fins for ears, no hair, a wet shine. */

const BELLIES = ['pale', 'bone', 'frost'] as const
const IRISES = ['gold', 'sky', 'moss', 'rose'] as const
const FINS = ['gold', 'red', 'rose', 'teal', 'sky', 'plum'] as const

const webbed = (fin: Ramp) => (_x: number, y: number): Ramp | undefined => (ruled(y, 3) ? darker(fin) : undefined)

function whaleHead(k: FaceKit, belly: Ramp, grooved: boolean): void {
  const coat = k.skin
  k.head([ball(0, -3, -1, 13.5, 12.5, 12), ball(0, 5, 3, 12.6, 8, 10.5)], { ramp: coat, wet: true, mark: (x, y) => (y > 4.4 + Math.abs(x) * 0.12 ? (grooved && y > 7 && ruled(x, 3) ? darker(belly) : belly) : undefined) }, 5)
  k.head(bothSides((s) => [ball(s * 15.5, 4 - k.stir(s) * 2, -3, 7, 3.2, 2, { roll: s * (0.5 - k.stir(s) * 0.35) })]), darker(coat))
  k.mouth(5, 9.4, 13.4, 2.4, 0.06)
  k.eyePair(k.pick(GAZES.whale), 8, -0.6, 9.8, k.pickSkin(IRISES))
  k.shoulders = { wide: k.of(20, 23), high: 7, neck: 10 }
}

export function whale(k: FaceKit): void {
  const coat = k.coat('whale')
  const belly = k.pickSkin(BELLIES)
  whaleHead(k, belly, true)
  k.head([ball(0, -14, -4, 2.4, 3.6, 5)], darker(coat), 1)
  if (k.shape('whale', 2) === 0) {
    k.head(bothSides((s) => [ball(s * 5, -12, 3, 2, 1.4, 2)]), belly, 1)
  } else {
    k.head(bothSides((s) => tube([[s * 0.6, -16, -3], [s * 3, -21, -3], [s * 7, -20 + k.stir(s) * 1.4, -3]], 1.4, 1)), SKINS.sky, 0.4)
  }
  k.at = [28, 27]
}

export function narwhal(k: FaceKit): void {
  k.coat('narwhal')
  whaleHead(k, k.pickSkin(BELLIES), false)
  k.head(tube([[0, -8, 9], [-1, -17, 13], [-2, -26, 16]], 1.9, 0.6), { ramp: SKINS.bone, mark: (_x, y) => (ruled(y, 3) ? SKINS.tan : undefined) }, 0.4)
  k.at = [28, 31]
}

/* A walrus: smooth with long tusks, or an old one in a shaggy mane with short curved tusks and a great moustache. */
export function walrus(k: FaceKit): void {
  const coat = k.coat('walrus')
  const old = k.shape('walrus', 2) === 1
  const pads = k.accent(['bone', 'frost', 'peach', 'pale'])
  const hair = k.accent(['bark', 'bone', 'slate', 'orange'])
  if (old) {
    k.head(around(16, (a, i) => ball(Math.sin(a) * 13.6, 2 - Math.cos(a) * 12.6, -5 + (i % 2) * 2, 5, 5.6, 4.4)), hair, 0.6)
  }
  k.head([ball(0, -2, 0, 12.6, 11.5, 11), ball(0, 6, 2, 12, 8, 10)], coat, 5)
  if (old) {
    k.head(bothSides((s) => tube([[s * 3.4, 9, 11], [s * 7, 13, 13], [s * 11, 13.6, 13]], 2.4, 1)), SKINS.bone, 0.5)
    k.head(bothSides((s) => [ball(s * 4.4, 5.4, 10.5, 5.6, 3.8, 4.4), ball(s * 9.4, 7.8, 8.6, 4, 2.8, 3, { roll: s * 0.5 })]), hair, 0.8)
    k.head(bothSides((s) => [ball(s * 6.4, -6, 8, 4, 1.7, 2.4, { roll: s * 0.2 })]), hair, 0.4)
  } else {
    k.head(bothSides((s) => tube([[s * 4, 8, 11.5], [s * 4.6, 14, 13], [s * 4, 21, 13]], 1.9, 0.8)), SKINS.bone, 0.5)
    k.head(bothSides((s) => [ball(s * 3.8, 5.6, 10.5, 4.8, 4.2, 4.4)]), pads, 0.6)
    k.stampPair(4.2, 5.4, 14.6, 'd.d ... d.d', { d: pads[1] })
  }
  k.stamp([0, 2.2, 14.4], 'hnnn .nn.', { n: C.abyss, h: C.haze })
  k.eyePair(k.pick(GAZES.walrus), 6.4, -2.4, 9.8, k.pickSkin(IRISES), 1)
  k.shoulders = { wide: 23, high: 8, neck: 10 }
  k.at = [28, 25]
}

export function ray(k: FaceKit): void {
  const coat = k.coat('ray')
  const belly = k.pickSkin(BELLIES)
  const spotted = k.shape('ray', 2) === 0
  k.head([ball(0, -1, -2, 11, 11, 9), ball(-13, 2, -5, 12, 5.5, 3, { roll: 0.42 }), ball(13, 2, -5, 12, 5.5, 3, { roll: k.twitch * 0.2 - 0.42 })], { ramp: coat, wet: true, mark: (x, y) => (y < 0 && (spotted ? Math.hypot(((Math.abs(x) + 1) % 7) - 3.5, ((y + 63) % 7) - 3.5) < 1.2 : Math.abs(x) > 8 && ruled(y + Math.abs(x) * 0.4, 4)) ? belly : undefined) }, 6)
  k.head([ball(0, 4, 3, 9, 7.5, 8)], belly)
  k.mouth(6.4, 5, 11, 1.8, 0.08, belly[0])
  k.stamp([0, 2.4, 11], 'n..n', { n: belly[1] })
  k.eyePair(k.pick(GAZES.ray), 6.4, -3.6, 7.6, k.pickSkin(IRISES))
  k.head(bothSides((s) => tube([[s * 4, -9, 3], [s * 5.4, -14, 5], [s * 4.4, -17, 7]], 1.8, 0.8)), coat, 1)
  k.shoulders = { wide: 18, high: 6, neck: 6 }
  k.at = [28, 28]
}

/* A seahorse from the side: a coronet, a long pipe of a snout, a ringed neck in a proud curve and a fin along its back. */
export function seahorse(k: FaceKit): void {
  const coat = k.coat('seahorse')
  const fin = k.accent(FINS)
  const belly = k.pickSkin(BELLIES)
  const t = k.twitch
  k.yaw = -0.98
  k.head(Array.from({ length: 6 }, (_, i) => ball(0, 4 + i * 4, -14 - Math.sin(i * 0.6) * 3 - (i === 2 ? t : 0), 1.4, 3.6, 5.4, { pitch: 0.4 })), { ramp: fin, mark: webbed(fin) }, 0.4)
  k.head(tube([[0, 0, -3], [0, 10, -8], [0, 20, -7], [0, 32, -1]], 8, 9.5), { ramp: coat, mark: (_x, y, z) => (z > 0 + y * 0.12 ? belly : ruled(y - z * 0.3, 5) ? darker(coat) : undefined) }, 2)
  k.head([ball(0, -2, 0, 8.6, 8.8, 9.4), ball(0, 1.6, 5, 6.4, 6, 6)], coat, 4)
  k.head(tube([[0, 2.6, 8], [0, 4.6, 16], [0, 5.4, 22]], 3.4, 2.4), { ramp: coat, mark: (_x, _y, z) => (z > 12 && ruled(z, 4) ? darker(coat) : undefined) }, 2)
  k.head([ball(0, 5.6, 24, 3.4, 3.4, 1.8)], coat, 0.8)
  for (const [y, z, tall] of [[-9, 6, 6], [-10, 1, 9], [-9, -4, 8], [-6, -8, 6]] as const) {
    k.head(tube([[0, y, z], [0, y - tall - (z === 1 ? t : 0), z * 1.5]], 2, 0.8), fin, 0.6)
  }
  k.eyePair('round', 7.6, -2, 3.6, k.pickSkin(IRISES))
  k.shoulders = { wide: 17, high: 4, neck: 0 }
  k.at = [33, 21]
}

function fishHead(k: FaceKit, coat: Ramp, fin: Ramp, wide: number): void {
  const belly = k.pickSkin(BELLIES)
  const pattern = k.shape('fish', 3)
  k.head(bothSides((s) => [ball(s * 15, 2, -4, 7, 6.5, 1.6, { roll: s * (k.stir(s) * 0.25 - 0.35) })]), { ramp: fin, mark: webbed(fin) })
  k.head([ball(0, -12, -3, 2, 8, 10)], { ramp: fin, mark: (_x, _y, z) => (ruled(z, 3) ? darker(fin) : undefined) }, 1)
  k.head([ball(0, 0, 0, wide, 12, 11), ball(0, 5, 4, wide * 0.8, 7, 9)], { ramp: coat, wet: true, mark: (x, y) => (y > 7.5 ? belly : pattern === 0 && y < 1 && Math.floor(Math.abs(x) + 1) % 5 === 0 ? darker(coat) : pattern === 1 && y < -6 ? fin : undefined) }, 5)
  k.shoulders = { wide: k.of(18, 21), high: 7, neck: 7.5 }
}

export function fish(k: FaceKit): void {
  const coat = k.coat('fish')
  fishHead(k, coat, k.accent(FINS), 11.8)
  k.stamp([0, 5.8, 13.4], '.kkk. kmmmk .kkk.', { k: coat[1], m: C.maroon })
  k.eyePair(k.pick(GAZES.fish), 7.4, -1.6, 8.6, k.pickSkin(IRISES))
  k.at = [28, 29]
}

export function angler(k: FaceKit): void {
  const coat = k.coat('angler')
  const t = k.twitch
  fishHead(k, coat, k.accent(FINS), 13.4)
  k.head(tube([[0, -11, 4], [-2, -19, 9], [-9 - t, -21, 13], [-12 - t * 2, t - 16, 14]], 1, 0.8), coat, 0.4)
  k.head([ball(-12.4 - t * 2, t - 14, 14, 3)], { ramp: SKINS.glow, glow: true })
  k.mouth(5.6, 9, 13.4, 2.4, 0.06)
  for (const x of [-5, -1.5, 2, 5.5]) {
    k.stamp([x, 5.8 - (2.4 * x * x) / 81, 13.6 - x * x * 0.06], 'w', { w: C.white })
  }
  k.eyePair(k.pick(['big', 'round'] as const), 7.4, -1.6, 8.6, k.pickSkin(IRISES))
  k.at = [28, 30]
}
