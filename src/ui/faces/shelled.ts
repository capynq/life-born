import { C } from '../../render/palette'
import { darker, ruled, type FaceKit } from './kit'
import { SKINS, type Ramp } from './skins.constants'
import { around, ball, bothSides, tube } from './solids'
import { GAZES } from './traits.constants'

/* Peoples with a hard shell (LB-134): plates, feelers, bead or many-sided eyes. */

const FACES = ['bone', 'peach', 'sand', 'pale'] as const
const GEMS = ['red', 'teal', 'plum', 'moss', 'sea', 'orange'] as const
const IRISES = ['gold', 'sky', 'moss'] as const

function feelers(k: FaceKit, long: number, out: number, thick: number, tip: { size: number; ramp: Ramp }): void {
  for (const s of [-1, 1]) {
    const sway = k.stir(s) * 2.5
    const x = s * (6 + out) + sway
    const y = -9 - long + sway * 0.4
    k.head(tube([[s * 3.5, -9, 5], [s * (5 + out * 0.3), -9 - long * 0.7, 6], [x, y, 4]], thick, thick * 0.8), k.skin, 0.3)
    k.head([ball(x, y, 4, tip.size)], tip.ramp, 0.3)
  }
}

export function crab(k: FaceKit): void {
  const coat = k.coat('crab')
  const face = k.pickSkin(FACES)
  k.head([ball(0, 2, 0, 16, 9, 10), ball(0, -2, 1, 12, 7, 9)], { ramp: coat, wet: true, mark: (x, y) => (y > 6.5 || Math.hypot(Math.abs(x) - 11, y + 1) < 1.7 ? face : undefined) }, 4)
  for (const x of [-14, -8, 8, 14]) {
    const y = Math.abs(x) * 0.2
    k.head(tube([[x, y - 4, 3], [x * 1.12, y - 8, 4]], 1.8, 0.7), coat, 1)
  }
  for (const s of [-1, 1]) {
    k.head(tube([[s * 4.6, -6, 6], [s * 5.4, -13, 8]], 1.8), coat, 0.4)
    k.head([ball(s * 5.6, -14.5, 8.5, 4.4, 4.4, 4)], face, 0.4)
  }
  k.eyePair(k.pick(GAZES.crab), 5.6, -14.4, 12, k.pickSkin(IRISES))
  k.mouth(4.6, 6, 10.4, 2)
  const side = k.shape('crab', 2) === 0 ? 1 : -1
  const x = side * 20 + 2
  k.body(tube([[side * 15, 4, 8], [x, -6, 10], [x, -13, 10]], 3, 2.6), coat, 1)
  k.body([ball(x - 3.4, -19.5 - k.twitch, 10, 3.2, 5.6, 3.4, { roll: -0.3 }), ball(x + 2.6, -20, 10, 3.8, 6, 3.6, { roll: 0.25 }), ball(x, -15.5, 10, 4.6, 3.4, 3.6)], { ramp: coat, wet: true }, 0.4)
  k.shoulders = { wide: 19, high: 5, neck: 6 }
  k.at = [28, 32]
}

/* A shrimp: its ringed back arches up behind it to a fan of a tail; a saw on the brow, eyes on stalks and whips for feelers. */
export function shrimp(k: FaceKit): void {
  const coat = k.coat('shrimp')
  const face = k.pickSkin(FACES)
  const whip = k.accent(GEMS)
  const t = k.twitch
  k.yaw = -0.62
  for (const [i, roll] of [-0.7, -0.1, 0.5].entries()) {
    k.body([ball(8 + i * 5.6, -47 + i * 1.6 - (i === 1 ? t : 0), -14, 2.8, 6, 1.6, { roll: roll - 0.5 })], { ramp: whip, wet: true }, 0.3)
  }
  k.body(tube([[8, -4, -12], [19, -10, -14], [23, -22, -14], [21, -33, -14], [15, -41, -13]], 9, 4), { ramp: coat, wet: true, mark: (x, y) => (ruled(Math.atan2(y + 20, x - 4) * 11, 5) ? darker(coat) : undefined) }, 1)
  k.head([ball(0, 0, -2, 9, 10, 11), ball(0, 4, 6, 6.4, 6.2, 9)], { ramp: coat, wet: true, mark: (_x, y, z) => (y > 7 ? face : z < 0 && ruled(z * 0.8, 4) ? darker(coat) : undefined) }, 4)
  k.head(tube([[0, -8, 2], [0, -9.6, 12], [0, -14, 23]], 2.8, 0.7), coat, 1)
  for (const z of [6, 11, 16]) {
    k.head([ball(0, -11 - z * 0.12, z, 0.9, 2, 1.2)], coat, 0.4)
  }
  for (const s of [-1, 1]) {
    k.head(tube([[s * 4, -3, 8], [s * 8.6, -5, 11]], 1.7), coat, 0.4)
    k.head([ball(s * 9.6, -5.4, 11.4, 3.7)], face, 0.3)
    k.head(tube([[s * 2.4, 4, 14], [s * 5, 7, 22], [s * 10, 13, 25], [s * 13 + k.stir(s) * 2, 24, 23]], 0.9, 0.7), whip, 0.3)
  }
  k.eyePair('bead', 10, -5.4, 14.6, SKINS.gold)
  for (const x of [-3, -1, 1, 3]) {
    k.head(tube([[x, 8, 11], [x * 1.4, 15 - Math.abs(x) * 0.5, 12]], 1.2, 0.8), whip, 0.2)
  }
  k.mouth(6, 3.4, 14.4, 1.2, 0.1)
  k.shoulders = { wide: 16, high: 6, neck: 7 }
  k.at = [25, 30]
}

export function beetle(k: FaceKit): void {
  const coat = k.coat('beetle')
  const face = k.pickSkin(FACES)
  const t = k.twitch
  k.head([ball(0, 0, 0, 12, 10.5, 10)], { ramp: coat, wet: true, mark: (x, y) => (Math.abs(x) < 0.8 && y < -2 ? darker(coat) : undefined) })
  k.head([ball(0, 4, 4, 8, 6.5, 7)], face, 1.5)
  if (k.shape('beetle', 2) === 0) {
    k.head(tube([[0, -8, 6], [0, -15, 10], [0, -21 - t, 7], [0, -24, 2]], 3, 1), { ramp: coat, wet: true }, 1)
  } else {
    k.head(bothSides((s) => [...tube([[s * 4, -8, 4], [s * 11, -14, 5], [s * 10, -21, 6], [s * 5, -24 - k.stir(s), 7]], 2.4, 0.9), ...tube([[s * 10.6, -17, 5], [s * 6, -17, 6]], 1.4, 0.8)]), { ramp: coat, wet: true }, 0.6)
  }
  k.head(bothSides((s) => [ball(s * 9, 0, 5.6, 4, 5, 4)]), { ramp: k.accent(GEMS), wet: true }, 0.4)
  k.stampPair(9.2, -1.4, 9.4, 'hh h.', { h: C.white })
  k.eyePair(k.pick(GAZES.beetle), 3.8, 1.6, 10.4, k.pickSkin(IRISES))
  k.mouth(6.4, 2.8, 10.6, 1.2, 0.1, face[0])
  k.shoulders = { wide: 21, high: 9, neck: 6 }
  k.at = [29, 32]
}

/* A scorpion with four eyes, its tail curled over its shoulder. */
export function scorpion(k: FaceKit): void {
  const coat = k.coat('scorpion')
  const face = k.pickSkin(FACES)
  const t = k.twitch * 1.5
  k.body(tube([[12, -4, -8], [23, -14, -10], [23, -30, -10], [15, -42, -9], [7 + t, -44, -6]], 4.4, 2.4), { ramp: coat, wet: true, mark: (_x, y) => (Math.floor(y + 90) % 6 === 0 ? darker(coat) : undefined) }, 0.4)
  k.body(tube([[8 + t, -45, -6], [3 + t, -44, -4], [1 + t, -39, -2]], 2.8, 0.7), k.accent(['gold', 'orange', 'teal']), 0.4)
  k.head([ball(0, 0, 0, 11.6, 9.8, 10), ball(0, 5, 3, 8.4, 6, 8)], { ramp: coat, mark: (x, y) => (y > 5 ? face : Math.abs(x) < 1 && y < 0 ? darker(coat) : undefined) }, 4)
  k.eyePair(k.pick(GAZES.scorpion), 5.4, 0.6, 9.4, k.pickSkin(IRISES))
  k.stampPair(7, -5.4, 8.4, 'hp pp', { h: C.white, p: C.void })
  k.mouth(6.4, 4.4, 11, 1.8, 0.1)
  k.shoulders = { wide: 19, high: 7, neck: 6 }
  k.at = [26, 28]
}

/* What a bee and a butterfly share: a round head, great many-sided eyes, a pale face and a ruff. */
function wingedFace(k: FaceKit, band: Ramp | null, gem: Ramp, ruff: Ramp): void {
  const face = k.pickSkin(FACES)
  k.head([ball(0, 0, 0, 11, 10.5, 10)], { ramp: k.skin, mark: (_x, y) => (band !== null && y < -4 && y > -7 ? band : undefined) })
  k.head([ball(0, 4.4, 4, 7, 6, 7)], face, 1.5)
  k.head(bothSides((s) => [ball(s * 8, -1.4, 5, 5, 6.4, 4.6, { roll: s * -0.2 })]), { ramp: gem, wet: true }, 0.4)
  k.stampPair(8.4, -3.2, 9.8, 'hh. h..', { h: C.white })
  for (const s of [-1, 1]) {
    k.stamp([s * 8.4 + 1, 1.4, 9.4], 'j.j .j.', { j: gem[3] })
  }
  k.mouth(6, 3, 10.6, 1.6, 0.1, face[0])
  if (k.chance(0.7)) {
    k.stampPair(4.6, 5, 10, 'cc', { c: SKINS.coral[3] })
  }
  k.body(around(9, (a) => ball(Math.sin(a) * 8, Math.cos(a) * 2 - 15, Math.cos(a) * 6 + 2, 3.6, 3.4, 3.4)), ruff, 0.8)
  k.at = [28, 29]
}

export function bee(k: FaceKit): void {
  k.coat('bee')
  k.body(bothSides((s) => [ball(s * 19, k.stir(s) - 24, -14, 9, 13, 1.4, { roll: s * (0.7 + k.stir(s) * 0.1) })]), { ramp: SKINS.frost, mark: (x, y) => (Math.floor(x * 0.7 + y + 90) % 6 === 0 ? SKINS.grey : undefined) })
  const eyes = k.accent(['brown', 'teal', 'plum'])
  wingedFace(k, SKINS.brown, eyes, SKINS.bone)
  feelers(k, 9, 4, 0.9, { size: 1.8, ramp: eyes })
  k.shoulders = { wide: 19, high: 7, neck: 5 }
}

export function butterfly(k: FaceKit): void {
  const coat = k.coat('butterfly')
  const wing = k.accent(['orange', 'sky', 'rose', 'gold', 'teal'])
  k.body(
    bothSides((s) => [ball(s * (17 - k.twitch), -28, -14, 13 - k.twitch * 1.5, 15, 1.6, { roll: s * 0.5 }), ball(s * 17, -10, -14, 9, 10, 1.6, { roll: s * -0.3 })]),
    {
      ramp: wing,
      mark: (x, y) => {
        const ring = Math.hypot(Math.abs(x) - 21, y + 31)
        return ring < 3.2 ? darker(coat) : ring < 4.6 ? SKINS.bone : Math.hypot((Math.abs(x) - 15) / 1.2, (y + 24) / 1.7) > 10.6 ? darker(coat) : undefined
      },
    },
    1,
  )
  const eyes = k.pickSkin(GEMS)
  wingedFace(k, null, eyes, k.pickSkin(['bone', 'peach', 'rose', 'gold']))
  feelers(k, 12, 5, 0.9, { size: 2, ramp: eyes })
  k.shoulders = { wide: 16, high: 7, neck: 5 }
}
