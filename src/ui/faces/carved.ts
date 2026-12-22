import { C } from '../../render/palette'
import { darker, type FaceKit } from './kit'
import { SKINS, type Ramp } from './skins.constants'
import { ball, bothSides, box, tube, type Solid } from './solids'
import { GAZES } from './traits.constants'

/* Peoples of stone, ice and crystal (LB-134): cut faces and a glow in the eyes. */

const GLOWS = ['teal', 'gold', 'rose', 'moss', 'orange'] as const

const shard = (x: number, y: number, long: number, r: number, roll: number): Solid[] => tube([[x, y, -1], [x + Math.sin(roll) * long, y - Math.cos(roll) * long, -1]], r, 0.5)
const cut = (ramp: Ramp) => ({ ramp, facet: true, wet: true })

/* The face of every ice and crystal people. */
function gem(k: FaceKit, glow: Ramp, smiles: boolean): void {
  k.head([ball(0, 0, 0, 11, 11.5, 10.5), ...tube([[0, 4, 1], [0, 15, 3]], 8.4, 2)], cut(k.skin), 1.5)
  if (smiles) {
    k.mouth(7, 3, 9.6, 1.2, 0.08)
  }
  k.eyePair(k.pick(['lamp', 'human', 'doe']), 5, -0.6, 9.6, glow)
  if (k.chance(0.6)) {
    k.stamp([0, -6, 10], '.h. hjh .h.', { h: glow[3], j: C.white })
  }
  k.shoulders = { wide: 19, high: 7, neck: 5 }
  k.at = [28, 30]
}

const CROWNS: readonly (readonly (readonly [number, number, number, number, number])[])[] = [
  [[-8, -4, 13, 4.4, -0.55], [-3, -7, 17, 4.8, -0.12], [5, -6, 14, 4.6, 0.3], [10, -1, 10, 3.6, 0.75]],
  [[-6, -6, 18, 5, -0.3], [6, -6, 18, 5, 0.3]],
  [[-10, 0, 9, 4, -1], [-6, -7, 9, 4.4, -0.5], [0, -8, 20, 6, 0], [6, -7, 9, 4.4, 0.5], [10, 0, 9, 4, 1]],
]

export function crystal(k: FaceKit): void {
  const coat = k.coat('crystal')
  const crown = CROWNS[k.shape('crystal', CROWNS.length)]
  crown.forEach(([x, y, long, r, roll], i) => k.head(shard(x, y, long + (i === 1 ? k.twitch : 0), r, roll), cut(coat), 0.4))
  gem(k, k.accent(GLOWS), true)
}

export function icicles(k: FaceKit): void {
  const coat = k.coat('icicles')
  for (const [x, y, long, r, roll] of [[-10, -2, 16, 3, -0.5], [-6, -6, 17, 3.2, -0.25], [0, -8, 17, 3.6, 0], [6, -6, 16, 3.2, 0.25], [10, -2, 14, 3, 0.55]] as const) {
    k.head(shard(x, y, long, r, roll), cut(coat), 0.4)
  }
  gem(k, k.accent(GLOWS), false)
  const beard = coat === SKINS.frost ? SKINS.pale : SKINS.frost
  for (const [x, long] of [[-6, 7], [-2, 10], [2.4, 11 + k.twitch], [6, 7]] as const) {
    k.head(tube([[x, 7, 8], [x, 8 + long, 9]], 2, 0.5), beard, 0.3)
  }
}

export function snow(k: FaceKit): void {
  const coat = k.coat('snow')
  const arms = coat === SKINS.frost ? SKINS.pale : SKINS.frost
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + (i === 1 ? k.twitch * 0.1 : 0)
    const [x, y] = [Math.sin(a), -Math.cos(a)]
    k.head(tube([[x * 8, y * 8 - 2, -5], [x * 22, y * 21 - 2, -5]], 1.8, 0.8), arms, 0.3)
    k.head(bothSides((s) => tube([[x * 16, y * 16 - 2, -5], [x * 19.5 - y * s * 4.4, y * 19.5 - 2 + x * s * 4.4, -5]], 1.1, 0.7)), arms, 0.3)
  }
  gem(k, k.accent(GLOWS), true)
  k.at = [28, 27]
}

/* A mountain with one great snowy horn, or a jagged range of three over a mossy beard. */
export function peak(k: FaceKit): void {
  const coat = k.coat('peak')
  const glow = k.accent(GLOWS)
  const lone = k.shape('peak', 2) === 0
  const horns = lone ? tube([[-1, 4, 0], [0, -9, 0], [3, -25, -1]], 14, 1.4) : [...tube([[-7, 3, 0], [-11, -6, 0], [-13, -14, -1]], 9, 1.4), ...tube([[1, 3, 0], [1, -8, -1], [0, -20, -2]], 10, 1.6), ...tube([[8, 3, 0], [12, -4, 0], [14, -9, -1]], 9, 1.4)]
  k.head([...horns, ball(0, 7, 1, lone ? 12.4 : 14.4, 8, 10)], { ramp: coat, facet: true, mark: (x, y) => (y < (lone ? -12 : -7.6 - Math.max(0, 6 - Math.abs(x)) * 0.8) + Math.sin(x * 1.3) * 2 ? SKINS.frost : undefined) }, 2)
  k.head([ball(0, 3.6, 12, lone ? 2 : 3.4, 3, 2.4)], { ramp: coat, facet: true })
  k.line([[-4.4, 8.6, 11.4], [0, 9.6, 12.4], [4.4, 8.6, 11.4]], coat[0])
  k.head(bothSides((s) => [ball(s * 5.4, -3, 10.4, 4, 1.7, 2.4, { roll: s * 0.12 })]), { ramp: coat, facet: true })
  k.eyePair(k.pick(GAZES.rock), 5.2, 0.6, 11.4, glow)
  if (!lone) {
    k.head(tube([[-8, 9, 8], [-4, 15, 10], [4, 15, 10], [8, 9, 8]], 3, 3), { ramp: SKINS.moss, mark: (x) => (Math.floor(x + 60) % 4 === 0 ? darker(SKINS.moss) : undefined) }, 1.5)
  } else {
    k.head([ball(9 + k.twitch, -17, 4, 6, 1.8, 2), ball(13 + k.twitch, -18.4, 4, 3.4, 1.6, 1.8)], SKINS.pale, 1)
  }
  k.shoulders = { wide: 23, high: 8, neck: 9 }
  k.at = [28, lone ? 33 : 30]
}

/* A tower with battlements, square or round, and a door bolt for a nose. */
export function tower(k: FaceKit): void {
  const coat = k.coat('tower')
  const glow = k.accent(GLOWS)
  const round = k.shape('tower', 2) === 1
  const fat = round ? 10.6 : 9.6
  const bricks = (x: number, y: number): Ramp | undefined => {
    const row = Math.floor(y + 60)
    const joint = row % 4 === 0 || Math.floor(x + 60 + (Math.floor(row / 4) % 2) * 4) % 8 === 0
    return joint && !(y > -3 && y < 9 && Math.abs(x) < 8.5) ? darker(coat) : undefined
  }
  k.head(round ? Array.from({ length: 9 }, (_, i) => ball(0, i * 2.6 - 9, 0, fat, 3, fat)) : [box(0, 1, 0, fat, 11.5, 9.5)], { ramp: coat, mark: bricks })
  if (round) {
    k.head(tube([[0, -11, 0], [0, -17, 0], [0, -26, 0]], 13, 0.8), { ramp: k.pickSkin(['brown', 'sea', 'red']), mark: (_x, y) => (Math.floor(y + 60) % 4 === 0 ? SKINS.bark : undefined) }, 1)
  } else {
    k.head([box(0, -10.5, 0, 12.5, 2, 11.5)], coat)
    k.head([-10, -3.4, 3.4, 10].flatMap((x) => [box(x, -15, 10, 2.1, 3, 1.6), box(x, -15, -10, 2.1, 3, 1.6)]), coat)
    k.head(tube([[2, -13, 0], [2, -24, 0]], 0.7), SKINS.brown)
    k.head([ball(6.5, -22, 0, 4.6, 2.2 - k.twitch * 0.6, 1)], glow)
  }
  k.head([box(0, 3.4, 10, 1.7, 3, 1.8)], coat)
  k.line([[-5, 8, 10], [-4, 9, 10], [4, 9, 10]], coat[0])
  if (k.chance(0.4)) {
    k.head(tube([[-8, 9, 9], [-3, 13, 11], [3, 13, 11], [8, 9, 9]], 2), SKINS.moss, 1)
  }
  k.eyePair(k.pick(['lamp', 'mid', 'human']), 5, 0, 10.6, glow)
  k.shoulders = { wide: 20, high: 7, neck: 8 }
  k.at = [29, 32]
  k.pitch = 0.18
}

