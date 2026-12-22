import { C } from '../../render/palette'
import { darker, ruled, type FaceKit } from './kit'
import { SKINS, type Ramp } from './skins.constants'
import { around, ball, bothSides, tube, type V3 } from './solids'
import { GAZES } from './traits.constants'

/* Peoples that grew (LB-134): the flower, the leaf, the trunk or the hat is the head itself, with eyes where a plant could carry them and no nose. */

const IRISES = ['gold', 'rose', 'sky', 'orange'] as const

const blade = (x: number, y: number, z: number, rx: number, ry: number, roll: number) => ball(x, y, z, rx, ry, 1.6, { roll })

/* A disc of seeds for a face, with a ring of petals. */
export function flower(k: FaceKit): void {
  const petal = k.accent(['gold', 'coral', 'pale', 'plum', 'red', 'sky', 'rose'])
  k.coat('flower')
  const coat = k.skin
  const seeds = k.pickSkin(['brown', 'gold', 'bark', 'sand'])
  const n = 8 + k.shape('flower', 3) * 3
  const rx = n > 11 ? 3.4 : n > 8 ? 4.4 : 6.2
  for (const back of [1, 0]) {
    k.head(around(n, (a, i) => { const at = a + back * (Math.PI / n); return blade(Math.sin(at) * (15 + back * 1.5), -1 - Math.cos(at) * (15 + back * 1.5), -4 - back * 2, rx, 8.4, at + (i === 2 ? k.twitch * 0.16 : 0)) }), back === 1 ? darker(petal) : petal, 0.8)
  }
  k.head([ball(0, 0, 0, 12.6, 12.6, 8)], { ramp: seeds, mark: (x, y) => ((Math.round(Math.hypot(x, y) * 1.1) + Math.round(Math.atan2(y, x) * 5)) % 3 === 0 ? darker(seeds) : undefined) })
  k.head([ball(0, 1, 3, 9.6, 9, 6.8)], coat, 1)
  k.mouth(5, 3.6, 9.4, 1.6, 0.06)
  k.eyePair(k.pick(['big', 'bead', 'goat', 'doe']), 5.6, -0.6, 8.6, k.pickSkin(IRISES))
  k.shoulders = { wide: k.of(15, 17), high: 5, neck: 3 }
  k.neckSkin = SKINS.moss
  k.at = [28, 28]
}

/* An egg of a head in a cup of petals that opens in front of it. */
export function tulip(k: FaceKit): void {
  const coat = k.coat('tulip')
  const petal = k.accent(['red', 'gold', 'rose', 'pale', 'plum'])
  const vein: { ramp: Ramp; mark: (x: number, y: number) => Ramp | undefined } = { ramp: petal, mark: (x) => (Math.abs(((x + 60) % 7) - 3.5) < 0.5 ? darker(petal) : undefined) }
  const shut = k.shape('tulip', 2) === 1
  k.head([blade(-8, -9, -6, 7, 14, -0.24), blade(8, -9, -6, 7, 14, 0.24 + k.twitch * 0.14), blade(0, -13, -8, 7, 13, 0)], darker(petal), 0.8)
  k.head([ball(0, -2, 0, 10, 12, 9)], coat, 4)
  k.head([ball(-9, 9, 5, 8, 10, 4, { roll: 0.34 }), ball(9, 9, 5, 8, 10, 4, { roll: -0.34 }), ball(0, 13, 8, 8, shut ? 11 : 8, 3.4)], vein, 1)
  if (shut) {
    k.head([blade(-12, -4, 1, 4, 12, -0.1), blade(12, -4, 1, 4, 12, 0.1)], vein, 0.8)
  }
  k.eyePair(k.pick(['doe', 'big', 'sleepy', 'bead']), 4.8, -3, 8.6, k.pickSkin(IRISES))
  k.shoulders = { wide: k.of(14, 17), high: 4, neck: 3.4 }
  k.neckSkin = SKINS.moss
  k.at = [28, 29]
}

/* A long leaf for a head: a keel down the middle, ribs, and slit eyes on either side of it. */
export function leaf(k: FaceKit): void {
  const coat = k.coat('leaf')
  const lobed = k.shape('leaf', 2) === 1
  const vein = darker(coat)
  const back = k.accent(['orange', 'gold', 'moss', 'red'])
  k.head(bothSides((s) => [blade(s * 12, 1, -7, 5, 12, s * 0.6 + k.stir(s) * 0.12), blade(s * 9, -9, -8, 4.6, 12, s * 0.34)]), { ramp: back, mark: (x, y) => (ruled(y + Math.abs(x) * 0.7, 5) ? darker(back) : undefined) }, 0.6)
  k.head(
    [...tube([[0, 17, 2], [0, 6, 1], [0, -8, 0], [2, -23, -3]], 4, 1), ball(0, 1, 0, 13, 11, 6.6), ball(0, -7, -1, 9.4, 11, 5.6), ball(0, 9, 1, 8, 9, 6), ...(lobed ? bothSides((s) => [ball(s * 13, -5, -1, 4, 4, 3), ball(s * 13.6, 5, -1, 4, 4, 3)]) : [])],
    { ramp: coat, mark: (x, y) => (Math.abs(x - Math.max(0, -y - 8) * 0.12) < 0.7 || (Math.abs(x) > 3 && ruled(y + Math.abs(x) * 0.8, 6) && (Math.abs(x) > 9 || y < -6 || y > 8)) ? vein : undefined) },
    4,
  )
  k.eyePair(k.pick(['slit', 'goat', 'bead']), 6.4, -0.6, 7, k.pickSkin(IRISES))
  k.mouth(9, 3.4, 7.4, 1.6, 0.06)
  k.shoulders = { wide: k.of(15, 18), high: 6, neck: 3.4 }
  k.at = [28, 29]
}

/* A trunk with a knot for a mouth, deep lit eyes and its own crown: tiers of fir, or a round one. */
export function tree(k: FaceKit): void {
  const coat = k.coat('tree')
  const crown = k.accent(['moss', 'orange', 'olive', 'teal'])
  const fir = k.shape('tree', 2) === 0
  k.head([ball(0, 3, 0, 9.8, 15, 9.4), ball(0, 14, 0, 11, 8, 9.6), ...bothSides((s) => tube([[s * 8, 1, 0], [s * 14, -2, -1], [s * 18, -7 - k.stir(s), -2]], 2.6, 1))], { ramp: coat, mark: (x, y) => (Math.sin(x * 1.5 + Math.sin(y * 0.35) * 1.6) > 0.72 && (Math.abs(x) > 7 || y > 10 || y < -5) ? darker(coat) : undefined) }, 2)
  k.head(bothSides((s) => [ball(s * 17.4, -8.6 - k.stir(s), -2, 3.6, 3, 3)]), crown, 0.6)
  if (fir) {
    for (const [y, r] of [[-6, 15], [-12, 11.4], [-18, 7.6]] as const) {
      k.head([ball(0, y, 0, r, 5, r * 0.86)], crown, 1)
      k.swell(around(9, (a, i) => ball(Math.sin(a + y) * r * 0.9 + (i === 3 ? k.twitch * 0.8 : 0), y + 2.6, Math.cos(a + y) * r * 0.78, 2.7, 3, 2.7)), crown, 1)
    }
    k.head(tube([[0, -20, 0], [0.6, -27, 0]], 3.8, 0.8), crown, 1)
  } else {
    k.head([ball(0, -13, -2, 15, 8, 11), ...[[-11, -11], [-6, -18], [2, -20], [9, -16], [13, -10]].map(([x, y], i) => ball(x, y - (i === 3 ? k.twitch : 0), 1, 6.4, 5.6, 6))], { ramp: crown, mark: (x, y) => (Math.sin(x * 1.3) + Math.cos(y * 1.5 + x * 0.4) > 1.35 ? darker(crown) : undefined) }, 0.7)
  }
  k.head(bothSides((s) => [ball(s * 5, 0.4, 7.6, 3.6, 3.2, 2.4)]), SKINS.ink, 0.4)
  k.eyePair('ember', 5, 0.6, 10.6, k.pickSkin(['gold', 'sky', 'orange']))
  k.stamp([0, 8.6, 9.6], '.kkkk. kddddk kddddk .kkkk.', { k: coat[0], d: C.crust })
  k.shoulders = { wide: k.of(17, 20), high: 6, neck: 8 }
  k.at = [28, 32]
}

/* An ear of wheat: rows of grains around bead eyes, long bristles above. */
export function wheat(k: FaceKit): void {
  const coat = k.coat('wheat')
  const bristle = k.accent(['bone', 'gold', 'sand', 'tan'])
  const full = k.shape('wheat', 2) === 0
  const t = k.twitch
  for (let i = -3; i <= 3; i++) {
    k.head(tube([[i * 2, -14, -3], [i * 4 + (i === 2 ? t : 0), -25, -4], [i * 6 + (i === 2 ? t * 2 : 0), -31 + Math.abs(i) * 1.6, -5]], 0.9, 0.7), bristle, 0.2)
  }
  k.head([ball(0, -2, 0, 9, 16, 8)], coat)
  for (let row = 0; row < 6; row++) {
    const y = -14 + row * 5
    const out = full ? 9.4 - Math.abs(row - 3) * 0.9 : 7.6 - Math.abs(row - 2.5) * 0.6
    if (row < 2 || row > 3) {
      k.head([ball(0, y - 1, 6.6, 2.8, 4, 3)], coat, 0.3)
    }
    k.head(bothSides((s) => [ball(s * out, y, 2, full ? 4.6 : 3.4, 5, 3.6, { roll: s * 0.5 })]), coat, 0.3)
  }
  k.eyePair(k.pick(['bead', 'dot', 'doe']), 4, -0.6, 9.4, k.pickSkin(IRISES))
  k.mouth(4.8, 2.4, 9.4, 1, 0.08)
  k.shoulders = { wide: k.of(14, 17), high: 5, neck: 3 }
  k.at = [28, 32]
}

/* A coconut with a round surprised mouth under a crown of fronds. */
export function palm(k: FaceKit): void {
  const coat = k.coat('palm')
  const frond = k.accent(['moss', 'olive', 'teal', 'orange'])
  const nuts = k.shape('palm', 2) === 0
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.46 + (i === 2 ? k.twitch * 0.12 : 0)
    k.head(tube([[i * 0.6, -9, -2 - Math.abs(i)], [Math.sin(a) * 13, -14 - Math.cos(a) * 9, 1], [Math.sin(a) * 23, -8 - Math.cos(a) * 6 + Math.abs(i) * 1.6, 3]], 3.4, 1, 0.5), { ramp: frond, mark: (x, y) => (ruled(x + y * 0.6, 4) ? darker(frond) : undefined) }, 0.3)
  }
  k.head([ball(0, 1, 0, 12.4, 11.6, 11)], { ramp: coat, mark: (x, y) => (Math.sin(x * 2.1 + Math.sin(y * 0.7) * 1.2) > 0.8 && (Math.abs(x) > 6 || y < -4 || y > 8) ? darker(coat) : undefined) })
  k.head([ball(0, 2, 5, 9, 7.8, 7)], coat === SKINS.sand ? SKINS.bone : SKINS.sand, 1)
  if (nuts) {
    k.head(bothSides((s) => [ball(s * 11, -9.6, 5, 4, 4, 4)]), k.pickSkin(['brown', 'orange', 'moss']), 0.3)
  }
  k.eyePair(k.pick(['bead', 'doe', 'big']), 4.8, -0.6, 11.4, k.pickSkin(IRISES))
  k.stamp([0, 5.6, 12.4], '.dd. dddd .dd.', { d: C.crust })
  k.shoulders = { wide: k.of(15, 18), high: 5, neck: 5 }
  k.at = [28, 32]
}

const CAP_SPOTS: readonly V3[] = [[-9, -8, 2.8], [1, -13, 3.2], [10, -7, 2.8], [-3, -5, 1.8], [6, -3, 1.6], [-15, -3, 2]]

export function mushroom(k: FaceKit): void {
  const coat = k.coat('mushroom')
  const cap = k.accent(['red', 'teal', 'gold', 'plum', 'orange', 'brown'])
  const tall = k.shape('mushroom', 3) * 3
  const brim = 20 - tall * 0.6
  const gills = darker(SKINS.bone)
  const spotted = k.chance(0.75)
  k.head([ball(0, -8 - tall / 2, 0, brim, 9.5 + tall, 14)], { ramp: cap, wet: true, mark: (x, y, z) => (y > -2.4 ? gills : spotted && z > 0 && CAP_SPOTS.some(([sx, sy, r]) => Math.hypot(x - sx, (y - sy) * 1.1) < r) ? SKINS.bone : undefined) })
  k.head([ball(0, 5, 0, 9.4, 10.5, 9), ball(0, 11, 0, 8.6, 7, 8)], coat)
  if (k.chance(0.5)) {
    for (const s of [-1, 1]) {
      const w = k.stir(s) * 1.5
      k.head(tube([[s * 13, -4, 4], [s * 13 + w, 4, 5]], 0.7), cap, 0.3)
      k.head([ball(s * 13 + w, 6, 5, 2.4, 2.8, 2.4)], SKINS.gold, 0.3)
    }
  }
  k.mouth(8.6, 3, 8.6, 1.4, 0.08)
  k.eyePair(k.pick(GAZES.mushroom), 4.6, 3.6, 8.2, k.pickSkin(IRISES))
  k.stampPair(5.8, 7, 7.4, 'cc', { c: SKINS.coral[3] })
  k.shoulders = { wide: k.of(16, 19), high: 5, neck: 6.5 }
  k.at = [28, 28]
}

export function cactus(k: FaceKit): void {
  const coat = k.coat('cactus')
  const bloom = k.accent(['rose', 'gold', 'red', 'pale'])
  const armed = k.shape('cactus', 2) === 0
  const lift = k.twitch * 0.6
  k.head([ball(0, 0, 0, 11, 16, 10)], { ramp: coat, mark: (x, y) => (Math.abs(((x + 60.5) % 5) - 2.5) < 0.6 && (y < -5 || Math.abs(x) > 8 || y > 10) ? darker(coat) : undefined) })
  if (armed) {
    k.head(bothSides((s) => tube([[s * 9, 2, -2], [s * 16, 2, -2], [s * 17 + k.stir(s), s === 1 ? -8 : -5, -2]], 3.2, 3)), coat, 1)
  }
  for (const at of [[-8, -9, 6], [-3, -14, 6], [5, -12, 6], [9, -5, 6], [-10, 8, 6], [8, 9, 6]] as const) {
    k.stamp(at, 'h', { h: C.starPale })
  }
  k.head(around(6, (a) => ball(2 + Math.sin(a) * 3.6, Math.cos(a) * 1.4 - 16.5 - lift, 2 + Math.cos(a) * 3, 2.7, 3, 2.6, { roll: Math.sin(a) * 0.6 })), bloom, 0.3)
  k.head([ball(2, -17.6 - lift, 3, 1.8)], SKINS.gold, 0.3)
  k.mouth(6, 3.4, 9.6, 1.6, 0.08)
  k.eyePair(k.pick(GAZES.cactus), 4.8, -0.4, 8.8, k.pickSkin(IRISES), k.chance(0.3) ? 1 : 0)
  k.shoulders = { wide: 18, high: 5, neck: 8 }
  k.at = [28, 28]
}
