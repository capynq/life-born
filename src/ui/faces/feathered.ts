import { darker, type FaceKit } from './kit'
import { ball, bothSides, tube } from './solids'
import { GAZES } from './traits.constants'
import type { Marking } from './sculptor'

/* Feathered peoples (LB-134): a beak, a crest and round eyes. */

function birdHead(k: FaceKit, mark: Marking): void {
  const wide = k.of(10.5, 12)
  k.head([ball(0, 0, 0, wide, 11.5, 11), ball(0, 7, 0, wide - 2, 8, 9)], { ramp: k.skin, mark }, 5)
  k.shoulders = { wide: k.of(18, 21), high: k.of(7, 9), neck: 7 }
}

export function bird(k: FaceKit): void {
  const coat = k.coat('bird')
  const face = k.pickSkin(['bone', 'pale', 'sand', 'peach'])
  const mask = k.shape('bird', 3)
  birdHead(k, (x, y) => (mask === 0 ? (y > 5 ? face : undefined) : mask === 1 ? (Math.abs(x) > 3 && Math.abs(y - 3) < 2.2 ? face : undefined) : y < -7 ? darker(coat) : undefined))
  const beak = k.pickSkin(['orange', 'gold', 'bone', 'coral'])
  const hook = k.of(2, 6)
  k.head([...tube([[0, 1, 8], [0, 1.4, 15], [0, 2.6 + hook * 0.4, 22], [0, 4 + hook, 24]], 4, 0.9), ball(0, 6, 11, 2.6, 1.8, 4)], beak, 1)
  k.line([[-3, 5, 11], [0, 5.4, 17]], beak[0])
  k.eyePair(k.pick(GAZES.bird), 6.2, -2, 9, k.pickSkin(['gold', 'orange', 'sky', 'moss']))
  const plume = k.accent(['gold', 'rose', 'teal', 'red', 'sky'])
  const feathers = k.rng.int(4, 7)
  const long = k.of(7, 12)
  const lean = k.of(0.3, 1.1)
  for (let i = feathers - 1; i >= 0; i--) {
    const a = (i / (feathers - 1)) * lean * 1.5 - 0.25 + (i === 1 ? k.twitch * 0.18 : 0)
    const l = long * (1 - i * 0.06)
    const back = 3 - i * 2.4
    k.head(tube([[i * 0.4, -7, back], [Math.sin(a) * l * 0.6, -9 - Math.cos(a) * l * 0.6, back - 1], [Math.sin(a) * l * 1.3, -9 - Math.cos(a) * l * 1.1, back - 2]], 3.4, 1), { ramp: plume, mark: (x, y) => (Math.hypot(x, y + 9) > l * 0.85 ? coat : undefined) }, 0.5)
  }
  k.at = [30, 30]
}

export function owl(k: FaceKit): void {
  const coat = k.coat('owl')
  const face = k.accent(['bone', 'peach', 'pale', 'sand'])
  birdHead(k, (x, y, z) => (z > 0 && Math.hypot(Math.abs(x) - 5, y + 1) < 7.2 ? face : undefined))
  k.head(bothSides((s) => tube([[s * 5, -8, 3], [s * 9.5, -12.5, 1], [s * (13 + k.stir(s) * 2), -17.5, -1]], 4.6, 1.3)), coat, 1)
  k.head([ball(0, 3.4, 11.5, 2.2, 4, 3)], k.pickSkin(['gold', 'slate']), 1)
  k.eyePair('owl', 5.4, -1.5, 9.8, k.pickSkin(['gold', 'orange', 'sky', 'moss']))
  k.at = [30, 30]
}

export function duck(k: FaceKit): void {
  const coat = k.coat('duck')
  const face = k.pickSkin(['bone', 'pale', 'sand', 'peach'])
  const mask = k.shape('duck', 3)
  birdHead(k, (x, y) => (mask === 0 ? (y > 5 ? face : undefined) : mask === 1 ? (Math.abs(x) > 3 && Math.abs(y - 3) < 2.2 ? face : undefined) : y < -5 ? darker(coat) : undefined))
  const beak = k.pickSkin(['orange', 'gold', 'coral'])
  k.head([ball(0, 5.4, 13, 5.6, 1.7, 7), ball(0, 4, 9, 4.2, 3.2, 5)], beak, 2)
  k.line([[-4.6, 6.6, 15], [0, 6.4, 20], [4.6, 6.6, 15]], beak[1])
  k.eyePair(k.pick(GAZES.duck), 6, -2.2, 9.4, k.pickSkin(['gold', 'sky', 'moss']))
  k.head(tube([[0, -10, -1], [3, -14, -4], [8, k.twitch * 2 - 15, -6]], 2.4, 0.8), coat, 1)
  k.at = [30, 27]
}

export function penguin(k: FaceKit): void {
  k.coat('penguin')
  const face = k.pickSkin(['pale', 'bone'])
  birdHead(k, (x, y, z) => (z > 0 && Math.hypot((Math.abs(x) - 5.4) * 1.1, y - 1.5) < 6 ? face : undefined))
  k.head(tube([[0, 3, 9], [0, 4, 15], [0, 6.2, 19]], 2.6, 0.8), k.pickSkin(['orange', 'coral']), 1.5)
  k.eyePair(k.pick(GAZES.penguin), 5.4, -0.5, 9.4, k.pickSkin(['gold', 'orange', 'sky']))
  const brow = k.accent(['gold', 'rose', 'sky', 'orange'])
  if (k.shape('penguin', 2) === 0) {
    k.head(bothSides((s) => tube([[s * 7, -6, 6], [s * 11, -8, 2], [s * 16, k.stir(s) * 2 - 7, -2]], 1.8, 0.7)), brow, 1)
  } else {
    k.head([-0.5, 0, 0.5].flatMap((a, i) => tube([[0, -9, 2], [Math.sin(a) * 8, -14 - Math.cos(a) * 3, 0], [Math.sin(a) * 13 + (i === 2 ? k.twitch * 2 : 0), -13 - Math.cos(a) * 8, -2]], 2.2, 0.8)), brow, 0.6)
  }
  k.at = [30, 28]
}
