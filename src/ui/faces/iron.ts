import { darker, type FaceKit } from './kit'
import { SKINS, type Ramp } from './skins.constants'
import { around, ball, bothSides, box, tube, type Solid } from './solids'
import { GAZES } from './traits.constants'

/* Peoples of the open sea with no body like ours (LB-134): living water, and iron that woke up. */

/* A wave with one curl, a peak, or three crests. */
function crestOf(form: number, t: number): Solid[] {
  switch (form) {
    case 0:
      return tube([[-3, -6, -1], [2, -14, -1], [10, -18, -1], [15 + t, -13, 0], [12 + t, -9, 1]], 8, 1.8)
    case 1:
      return tube([[0, -6, 0], [1 + t * 0.6, -16, 0], [3 + t, -25, 0]], 9, 1)
    default:
      return [...bothSides((s) => tube([[s * 6, -6, 0], [s * 12, -13, 0], [s * 17, -14, 0], [s * 18.5, -10, 0]], 5.4, 1.5)), ...tube([[0, -8, -1], [0.5, -17 - t, -1]], 6, 1.6)]
  }
}
const FOAM_FROM = [-15.5, -17, -11.6] as const

export function wave(k: FaceKit): void {
  const coat = k.coat('wave')
  const t = k.twitch
  const form = k.shape('wave', 3)
  const foam = coat === SKINS.frost ? SKINS.sky : SKINS.frost
  const wide = k.of(10.8, 13.4)
  const lit: Ramp = [coat[1], coat[2], coat[3], coat[4], coat[4]]
  k.head([ball(0, 1, 0, wide, 12, 11), ball(0, 8, 1, wide - 2.4, 7, 9), ...crestOf(form, t)], { ramp: coat, wet: true, shine: 0.06, mark: (x, y) => (y < FOAM_FROM[form] + Math.sin(x) && (form > 0 || x > -4) ? foam : Math.sin(y * 0.9 + Math.sin(x * 0.4)) > 0.9 && y > 4 ? lit : undefined) }, 5)
  for (const [x, y] of [[17, -21], [-13, -16], [19, -4]] as const) {
    k.head([ball(x, y - t, 0, 1.6, 2, 1.6)], foam, 0.2)
  }
  if (k.chance(0.25)) {
    k.head(bothSides((s) => tube([[s * 3, 8, 11], [s * 8, 10, 9], [s * 12, 7, 6]], 2.6, 1)), foam, 0.4)
  } else {
    k.mouth(6.4, 4, 11, 1.8, 0.06)
  }
  k.eyePair(k.pick(GAZES.wave), 5.4, -0.4, 10, k.pickSkin(['gold', 'moss', 'rose']))
  if (k.chance(0.5)) {
    k.stampPair(7.6, 4, 8, 'cc', { c: foam[3] })
  }
  k.shoulders = { wide: k.of(17, 21), high: 6, neck: 8 }
  k.at = [27, 32]
}

const rivet = (x: number, y: number): boolean => Math.floor(y + 60) % 5 === 0 && Math.floor(x + 60) % 4 === 0

/* A riveted helmet of a head: round, square or bell-shaped, with portholes for eyes. */
function helmet(k: FaceKit, shape: number, plate: Ramp): void {
  const coat = k.skin
  const seams = (x: number, y: number): Ramp | undefined => (Math.abs(y + 6) < 0.6 || (Math.abs(x) < 0.6 && y < -6) ? darker(coat) : rivet(x, y) && (y > 8 || (shape === 1 && Math.abs(x) > 9)) ? plate : undefined)
  if (shape === 1) {
    k.head([box(0, 2, 0, 11.6, 10.6, 9.4)], { ramp: coat, mark: seams })
  } else if (shape === 2) {
    k.head([ball(0, -2, 0, 11, 11, 10.4), ball(0, 8, 1, 13, 6.4, 10)], { ramp: coat, wet: true, mark: seams }, 2)
  } else {
    k.head([ball(0, 0, 0, 12.4, 11.4, 11), ball(0, 6, 0, 11, 7, 9.6)], { ramp: coat, wet: true, mark: seams })
  }
  const glow = k.pickSkin(['gold', 'teal', 'moss', 'sky'])
  if (k.chance(0.25)) {
    k.head([ball(0, -0.6, 8.8, 7, 6.4, 3.4)], plate, 0.3)
    k.head([ball(0, -0.6, 10.6, 5.4, 4.8, 2.6)], SKINS.ink, 0.3)
    k.eyes.push({ kind: 'big', at: [0, -0.6, 13.4], iris: glow, lid: 0 })
  } else {
    for (const s of [-1, 1]) {
      k.head([ball(s * 5.6, -0.4, 8.6, 5, 5, 3.4)], plate, 0.3)
      k.head([ball(s * 5.8, -0.4, 10.4, 3.7, 3.7, 2.6)], SKINS.ink, 0.3)
    }
    k.eyePair(k.pick(GAZES.porthole), 5.8, -0.4, 13, glow)
  }
  if (shape === 0) {
    for (const x of [-3, -1, 1, 3]) {
      k.stamp([x, 7.4, 10], 'g', { g: coat[3] })
    }
    for (const y of [6.2, 8.8]) {
      k.line([[-4.4, y, 9.4], [4.4, y, 9.4]], coat[0])
    }
  } else {
    k.mouth(8.4, 4.4, 10.6, 1.6, 0.04)
  }
  k.head(bothSides((s) => [ball(s * 12.6, 1, 0, 2.6, 4, 4)]), plate, 0.5)
  k.shoulders = { wide: k.of(19, 23), high: 8, neck: 7 }
  k.at = [28, 33]
}

const PLATES = ['gold', 'coral', 'bone', 'sea', 'red'] as const

export function anchor(k: FaceKit): void {
  const coat = k.coat('anchor')
  const plate = k.accent(PLATES)
  const shape = k.shape('anchor', 3)
  const iron = coat === SKINS.iron ? SKINS.grey : SKINS.iron
  helmet(k, shape, plate)
  const top = shape === 0 ? -24 : -20
  k.head([ball(0, -11, 0, 8, 2.6, 7)], plate, 0.5)
  k.head(tube([[0, -10, 0], [0, top, 0]], 1.3), iron, 0.3)
  if (shape === 2) {
    k.head(bothSides((s) => tube([[0, -13, 0], [s * 7, -14, 0], [s * 9, -19 - k.stir(s), 0]], 1.4, 0.8)), iron, 0.3)
  } else {
    k.head(tube([[-5, top + 4, 0], [5, top + 4, 0]], 1.1), iron, 0.3)
  }
  k.head(around(14, (a) => ball(Math.sin(a) * 2.6, top - 2.4 - Math.cos(a) * 2.6, 0, 1.1)), iron, 0.2)
}

/* A little ship for a hat: a square sail, a steamer's funnels, or a yacht. */
export function ship(k: FaceKit): void {
  k.coat('ship')
  const plate = k.accent(PLATES)
  const hat = k.shape('ship', 3)
  const t = k.twitch
  const striped = plate === SKINS.bone ? SKINS.coral : plate
  helmet(k, (hat + 1) % 3, plate)
  if (hat === 0) {
    k.head([...tube([[-15, -11, 0], [-8, -8.4, 0], [8, -8.4, 0], [15, -11, 0]], 2.8), ball(0, -8.6, 0, 12, 3, 9)], SKINS.brown, 1)
    k.head(tube([[1, -10, 0], [1, -27, 0]], 0.9, 0.7), SKINS.tan, 0.2)
    k.head([ball(6.4 + t * 0.7, -18.5, 0, 5.4 + t, 5.6, 1.4)], { ramp: SKINS.bone, mark: (_x, y) => (Math.floor(y + 60) % 4 < 2 ? striped : undefined) }, 0.2)
    k.head([ball(-3.4, -17, 0, 3.4, 4.6, 1)], SKINS.bone, 0.2)
  } else if (hat === 1) {
    k.head([ball(0, -10, 0, 11, 2.6, 9)], SKINS.slate, 1)
    for (const x of [-4.6, 4]) {
      k.head(tube([[x, -11, 0], [x, -19, 0]], 2.8, 2.6), { ramp: plate, mark: (_x, y) => (y < -18 ? SKINS.ink : undefined) }, 0.3)
      k.head([ball(x + 2 + t, -24, 0, 2.6, 2, 2), ball(x + 5 + t, -26.6, 0, 1.8, 1.6, 1.6)], SKINS.pale, 1)
    }
  } else {
    k.head([ball(0, -10, 0, 10, 3, 9)], SKINS.brown, 1)
    k.head(tube([[-1, -10, 0], [-1, -28, 0]], 0.9, 0.7), SKINS.tan, 0.2)
    for (let j = 0; j < 6; j++) {
      k.head([box(5.5 - j * 0.7, j * 2.4 - 26, 0, 1.4 + j * 0.9, 1.3, 0.8)], j % 3 === 1 ? plate : SKINS.bone)
    }
  }
}
