import { C } from '../../render/palette'
import { FURRED, type FurredCharge } from './furred.constants'
import { darker, ruled, type FaceKit } from './kit'
import type { Marking } from './sculptor'
import { PALER, SKINS, type Ramp } from './skins.constants'
import { ball, bothSides, tube } from './solids'
import { GAZES } from './traits.constants'

/* Furred peoples (LB-134): a muzzle, ears, and on the head what their shield bears. */

const paler = (coat: Ramp): Ramp => {
  const name = (Object.keys(SKINS) as (keyof typeof SKINS)[]).find((n) => SKINS[n] === coat)
  return SKINS[(name !== undefined ? PALER[name] : undefined) ?? 'bone']
}

/* Plain, a blaze, rings about the eyes, a pale chin; and the big cats' stripes and spots. */
function coatMark(pattern: number, pale: Ramp, blaze: number): Marking | undefined {
  switch (pattern) {
    case 1:
      return (x, y) => (Math.abs(x) < blaze && y < 3 ? pale : undefined)
    case 2:
      return (x, y, z) => (z > 0 && Math.hypot(Math.abs(x) - 5.8, y + 0.4) < 4.6 ? pale : undefined)
    case 3:
      return (_x, y) => (y > 6 ? pale : undefined)
    case 4:
      return (x, y) => ((y < -4 - ((Math.abs(x) * 7) % 3) && Math.abs(((Math.abs(x) + 1.6) % 4) - 2) < 0.8) || (Math.abs(x) > 7.5 && Math.floor(y + 40) % 4 === 0) ? SKINS.ink : undefined)
    case 5:
      return (x, y) => (y < 2 && Math.hypot(((x + 63) % 6) - 3, ((y + 64 + (Math.floor((x + 63) / 6) % 2) * 3) % 6) - 3) < 1.25 ? SKINS.bark : undefined)
    default:
      return undefined
  }
}

function ears(k: FaceKit, charge: FurredCharge, inner: Ramp): void {
  const { rx, ry, x, y, roll } = FURRED[charge].ear
  for (const s of [-1, 1]) {
    const turn = { roll: s * (roll + k.stir(s) * 0.4), yaw: s * 0.3 }
    k.head([ball(s * x, y, -2, rx, ry, 2.4, turn)], k.skin)
    k.head([ball(s * x, y + 0.6, -0.6, rx * 0.52, ry * 0.66, 2, turn)], inner)
  }
}

/* The head, the muzzle, the ears, the nose and mouth, and the eyes; what a charge adds comes before or after. */
function face(k: FaceKit, charge: FurredCharge, pattern: number): Ramp {
  const look = FURRED[charge]
  const coat = k.skin
  const pale = paler(coat)
  const wide = k.of(look.wide - 1, look.wide + 1)
  const long = k.of(0, 2)
  k.head([ball(0, -1, 0, wide, 11.5 + long / 2, 11), ball(0, 5, 1, wide - 1.2, 8, 9.5)], { ramp: coat, mark: coatMark(pattern, pale, k.of(1.4, 2.4)) }, 5)
  k.head(look.muzzle.map(([x, y, z, rx, ry, rz]) => ball(x, y, z, rx, ry, rz)), pale)
  ears(k, charge, k.pickSkin(['coral', 'peach', 'rose']))
  const [, ny, nz] = look.nose
  k.stamp(look.nose, look.noseRows, { n: charge === 'rabbit' ? SKINS.coral[1] : C.abyss, h: C.haze })
  k.line([[0, ny + 1.6, nz], [0, ny + look.lip, nz - 1.4]], pale[0])
  k.mouth(ny + look.lip + 0.6, 3.6, nz - 1.4, k.of(0.6, 1.8), 0.12, pale[0])
  k.eyePair(k.pick(GAZES[look.gaze]), look.eyes, -1.4, 9.6, k.pickSkin(['gold', 'moss', 'sky', 'orange', 'brown']), k.chance(0.3) ? 1 : 0)
  k.shoulders = { wide: k.of(19, 23), high: k.of(6, 10), neck: 7 }
  k.at = [29, look.stand]
  k.pitch = 0.06
  return pale
}

export function stag(k: FaceKit): void {
  k.coat('stag')
  face(k, 'stag', k.shape('stag', 4))
  const spread = k.of(0.85, 1.12)
  const tined = k.chance(0.5)
  for (const s of [-1, 1]) {
    k.head(
      [
        ...tube([[s * 4.5, -10, 1], [s * 8, -15, -1], [s * 12.5 * spread, -18, -2], [s * 13 * spread, -25, -1]], 1.7, 0.9),
        ...tube([[s * 6.5, -13, 0], [s * 5.5, -18.5, 1.5], [s * 6.2, -22, 2]], 1.3, 0.7),
        ...(tined ? tube([[s * 11.8 * spread, -18, -2], [s * 17 * spread, -20, 0], [s * 18 * spread, -23.5, 0]], 1.2, 0.7) : []),
      ],
      SKINS.bone,
      0.6,
    )
  }
}

/* A big cat: stripes, spots or a mane, and cheek tufts. */
export function paw(k: FaceKit): void {
  k.coat('paw')
  const kind = k.shape('paw', 3)
  if (kind === 2) {
    k.head(
      Array.from({ length: 15 }, (_, i) => {
        const a = (i / 15) * Math.PI * 2
        return ball(Math.sin(a) * 14.5, 1 - Math.cos(a) * 13.5, -4 + (i % 2) * 1.4, 5.4, 5.4, 4)
      }),
      k.pickSkin(['brown', 'grey']),
      0.5,
    )
  }
  const pale = face(k, 'paw', kind === 2 ? 0 : 4 + kind)
  if (kind !== 2) {
    k.head(bothSides((s) => [ball(s * 10.5, 5.5, 2, 4.5, 6, 5, { roll: s * -0.5 })]), pale, 1.5)
  }
}

export function rabbit(k: FaceKit): void {
  k.coat('rabbit')
  face(k, 'rabbit', k.shape('rabbit', 4))
  k.stamp([0, 9.2, 13.2], 'ww ww', { w: C.white })
}

/* A squirrel under an acorn's cap: a slim face with full cheeks, long teeth, and its tail curling up behind. */
export function acorn(k: FaceKit): void {
  const coat = k.coat('acorn')
  const t = k.twitch
  k.body(tube([[13, -2, -10], [21, -16, -12], [20, -32, -12], [13, -40 - t, -11], [10 - t, -34 - t, -10]], 5.4, 7.6), { ramp: coat, mark: (x, y) => (Math.floor(x * 0.7 + y * 0.8 + 90) % 5 === 0 ? darker(coat) : undefined) }, 1)
  const pale = face(k, 'acorn', 3)
  k.head(bothSides((s) => [ball(s * 7.4, 6.4, 5, 5.2, 4.4, 5)]), pale, 2)
  k.head([ball(0, -9, -0.5, 12.4, 5.6, 12)], { ramp: SKINS.brown, mark: (x, y, z) => ((Math.floor((x + z) * 0.5 + 40) + Math.floor(y * 0.6 + 40)) % 2 === 0 ? SKINS.bark : undefined) })
  k.head(tube([[0, -14, 0], [1.5, -18, 0]], 1.4, 1), SKINS.brown, 0.5)
  k.stamp([0, 8.8, 12.4], 'ww ww ww', { w: C.white })
}

export function ram(k: FaceKit): void {
  k.coat('ram')
  face(k, 'ram', k.shape('ram', 4))
  k.head(bothSides((s) => tube([[s * 5, -9, 2], [s * 11, -14, -1], [s * 17, -9, -1], [s * 17.5, -1, 2], [s * 13, 3, 5], [s * 11, -1, 6]], 3.6, 1.2)), { ramp: SKINS.tan, mark: (_x, y, z) => (Math.floor(y * 0.8 + z * 0.3 + 40) % 4 === 0 ? SKINS.brown : undefined) }, 0.5)
  k.head([ball(0, -10, 2, 7, 4.5, 6), ball(-4, -8.5, 6, 3), ball(3.5, -8.8, 6, 3.2, 3, 3), ball(0, -7.8, 8, 3, 2.6, 2.6)], SKINS.bone, 0.8)
}

export function fox(k: FaceKit): void {
  const coat = k.coat('fox')
  const pale = paler(coat)
  const wide = k.of(11, 13)
  k.head([ball(0, -1, 0, wide, 12, 11), ball(0, 5, 1, wide + 0.3, 8, 9.5), ...bothSides((s) => [ball(s * 10, 5.5, -1, 5, 4, 5, { roll: s * 0.5 })])], { ramp: coat, mark: (x, y, z) => (z > 1 && y > 5 - Math.abs(x) * 0.35 ? pale : undefined) }, 5)
  k.head([ball(0, 5.6, 8, 5.4, 4.6, 6), ball(0, 5.4, 13, 3.2, 3, 4)], { ramp: coat, mark: (_x, y) => (y > 6.4 ? pale : undefined) })
  ears(k, 'fox', SKINS.slate)
  k.stamp([0, 4, 16.6], 'hnnn nnnn .nn.', { n: C.abyss, h: C.haze })
  k.mouth(8, 2.6, 15.2, k.of(0.6, 1.8), 0.3, pale[0])
  k.eyePair(k.pick(GAZES.fur), 5.9, -1.4, 9.6, k.pickSkin(['gold', 'moss', 'sky', 'brown']), k.chance(0.3) ? 1 : 0)
  k.shoulders = { wide: k.of(19, 23), high: k.of(6, 10), neck: 7 }
  k.at = [29, 28]
}

/* A bear: all breadth, with a square muzzle, small ears set wide and small eyes under a heavy brow. */
export function bear(k: FaceKit): void {
  const coat = k.coat('bear')
  const bib = k.shape('bear', 2) === 1
  k.head([ball(0, -2, -1, 15.4, 11.4, 12), ball(0, 5, 0, 15, 8.4, 10.6)], coat, 5)
  k.head(bothSides((s) => [ball(s * 4, -4.6, 8, 5.2, 2.6, 4, { roll: s * 0.14 })]), coat, 3)
  const pale = paler(coat)
  k.head([ball(0, 6.4, 9.6, 7.6, 5.8, 6.4)], pale)
  ears(k, 'bear', SKINS.coral)
  k.stamp([0, 3.2, 16], 'hnnnn nnnnn .nnn.', { n: C.abyss, h: C.haze })
  k.line([[0, 5, 16], [0, 8.4, 15]], pale[0])
  k.mouth(9, 4.4, 14.6, 1.4, 0.1, pale[0])
  k.eyePair(k.pick(GAZES.bear), 7, -1.4, 10.6, k.pickSkin(['gold', 'moss', 'sky']))
  if (bib) {
    k.neckSkin = pale
  }
  k.shoulders = { wide: 25, high: 10, neck: 11 }
  k.at = [28, 26]
}

export function mammoth(k: FaceKit): void {
  const coat = k.coat('mammoth')
  k.head([ball(0, -1, 0, 12, 12, 11), ball(0, 5, 1, 11, 8, 9.5)], { ramp: coat, mark: coatMark(k.shape('mammoth', 3), paler(coat), 2) }, 5)
  ears(k, 'mammoth', SKINS.bark)
  k.head([ball(0, -10, 0, 9, 6.5, 8), ball(-3.5, -7.5, 7, 3, 4, 3, { roll: 0.3 }), ball(2, -7.8, 8, 3.2, 4.4, 3, { roll: -0.2 })], coat === SKINS.brown ? SKINS.bark : SKINS.brown, 1.2)
  const swing = k.twitch * 2.5
  const crease: Ramp = [coat[0], coat[0], coat[1], coat[2], coat[3]]
  k.head(tube([[0, 3, 9], [0, 9, 14], [swing * 0.3 - 1, 17, 15], [swing - 3, 24, 14], [swing - 7, 27, 15]], 4.6, 2.2), { ramp: coat, mark: (_x, y) => (y > 6 && ruled(y, 4) ? crease : undefined) }, 0.8)
  k.head(bothSides((s) => tube([[s * 6, 7, 8], [s * 9.5, 14, 11], [s * 9, 20, 16], [s * 5.5, 21, 20]], 2.1, 0.8)), SKINS.bone, 0.5)
  k.eyePair(k.pick(GAZES.mammoth), 7, -1.4, 9.6, k.pickSkin(['gold', 'moss', 'sky', 'orange']))
  k.shoulders = { wide: k.of(20, 23), high: 8, neck: 8.5 }
  k.at = [29, 24]
  k.pitch = 0.06
}

/* A camel: a small head held high on a long neck, a long face with hanging split lips, heavy lids and a woolly crown. */
export function camel(k: FaceKit): void {
  const coat = k.coat('camel')
  const pale = paler(coat)
  const wool = coat === SKINS.brown ? SKINS.bark : SKINS.brown
  k.head(tube([[0, 2, -4], [0, 14, -9], [0, 28, -8]], 6.6, 9), { ramp: coat, mark: (_x, _y, z) => (z > 0.4 ? darker(coat) : undefined) }, 3)
  k.head([ball(0, -3, 0, 9.4, 8.6, 9.4), ball(0, 1, 6, 7, 6.6, 7)], coat, 4)
  k.head([ball(0, 4.4, 12, 6, 5.4, 6.4), ball(-2.8, 8, 15, 3.6, 4.6, 4), ball(2.8, 8, 15, 3.6, 4.6, 4)], pale, 1.2)
  ears(k, 'camel', SKINS.peach)
  k.head([ball(0, -10.4, 0, 7.4, 4.6, 7), ball(-3.4, -9.4, 5, 3.4, 4, 3, { roll: 0.3 }), ball(2.6, -10.4, 5, 3.6, 4, 3, { roll: -0.3 }), ball(0, -13.6, 1, 4, 3, 4)], wool, 1)
  k.stamp([0, 4.4, 18.6], 'n...n .n.n.', { n: pale[0] })
  k.line([[0, 6.4, 19], [0, 11.6, 18.6]], pale[0])
  k.line([[-5, 9.6, 15], [-3, 11.4, 17.4]], pale[0])
  k.eyePair(k.pick(GAZES.camel), 6.6, -2.6, 8, SKINS.brown)
  k.shoulders = { wide: k.of(18, 20), high: 4, neck: 8 }
  k.neckSkin = coat
  k.at = [27, 21]
}
