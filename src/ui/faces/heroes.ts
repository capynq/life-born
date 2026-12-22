import { C } from '../../render/palette'
import { darker, ruled, type FaceKit } from './kit'
import { SKINS, type Ramp } from './skins.constants'
import { around, ball, bothSides, box, tube } from './solids'

/* The faces of the first eight special peoples (ui/nodText.ts, LB-134). Each takes up a kind of character, never a film's own creature. */

/* Very long level ears, a tidy knot of hair, one raised brow. */
export function logic(k: FaceKit): void {
  const skin = (k.skin = SKINS.sand)
  const hair = SKINS.slate
  for (const s of [-1, 1]) {
    const w = k.stir(s) * 2.4
    k.head(tube([[s * 9, 0, -1], [s * 16, -7 - w * 0.4, -2], [s * 21, -17 - w, -3]], 4.4, 0.9, 0.7), skin, 0.6)
    k.head(tube([[s * 11.4, -2.4, 1.6], [s * 16.4, -7.6 - w * 0.4, 0], [s * 19, -12 - w * 0.8, -1]], 2, 0.7), SKINS.coral, 0.4)
  }
  k.head([ball(0, 0, 0, 10.4, 12, 10), ball(0, 7, 2, 7, 6.6, 8)], skin, 5)
  k.head([ball(0, -7, -2.4, 11, 7.4, 10)], { ramp: hair, mark: (x) => (ruled(x, 3) ? darker(hair) : undefined) })
  k.head([ball(0, -16, -2, 4.4)], hair, 0.5)
  k.head([ball(0, -12.6, -2, 4, 1.4, 4)], SKINS.gold, 0.4)
  k.swell([ball(0, 3, 9.8, 1.6, 2.8, 2)], skin)
  k.eyePair('human', 5, 0.4, 9, SKINS.teal)
  k.line([[-7, -3.4, 8], [-3, -3, 9.6]], hair[0])
  k.line([[3, -5, 9.4], [5, -6.2, 8.8], [7.4, -5.4, 8]], hair[0])
  k.line([[-2.6, 8.6, 9.6], [2.6, 8.6, 9.6]], skin[0])
  k.shoulders = { wide: 17, high: 7, neck: 4.6 }
  k.at = [28, 32]
}

/* A bull-necked singer: tusks up, a red beard in ringed plaits, a dented pot for a hat. */
export function warrior(k: FaceKit): void {
  const skin = (k.skin = SKINS.sand)
  const red = SKINS.red
  const pot = SKINS.iron
  k.head([ball(0, 0, 0, 13, 11, 11), ball(0, 6, 2, 12, 7, 10)], skin, 5)
  k.head(bothSides((s) => tube([[s * 12, 0, -1], [s * 15, 8, 0], [s * 13, 16, 2]], 3.6, 2)), red, 1)
  k.swell([ball(0, 3.4, 11, 3.8, 3, 3)], SKINS.peach)
  k.head([ball(0, 13, 4, 10, 4.4, 7)], red, 2)
  for (const [x, long] of [[-6.4, 6], [0.4, 9], [6.6, 6]] as const) {
    k.head(tube([[x, 14, 8], [x * 1.05, 15 + long, 9]], 2.7, 1.5), red, 0.4)
    k.head([ball(x * 1.03, 13.4 + long, 9, 2.6, 1.4, 2.4)], SKINS.gold, 0.3)
  }
  k.head(bothSides((s) => tube([[s * 1, 7, 13], [s * 5, 7.6, 12], [s * 10, 5, 9]], 1.9, 0.8)), red, 0.4)
  for (const s of [-1, 1]) {
    k.head(tube([[s * 4.6, 11, 12.4], [s * 6.6, 8.6, 13.4], [s * 6.4, 5, 13]], 1.8, 0.8), SKINS.bone, 0.3)
    k.line([[s * 9, -4.6, 9], [s * 4, -3.4, 11]], red[1])
    k.line([[s * 9, -5.4, 9], [s * 4, -4.2, 11]], red[2])
  }
  k.line([[-3.4, 10.4, 12.4], [3.4, 10.4, 12.4]], C.crust)
  k.head([ball(0, -8.6, 0, 14.4, 2.4, 12.4), ball(0, -13, 0, 11.4, 6.6, 10.6)], { ramp: pot, wet: true, mark: (x, y) => (Math.hypot(x + 3, y + 15) < 2.2 ? darker(pot) : undefined) }, 1)
  k.head(bothSides((s) => [ball(s * 15.4, -9.6, 0, 2.6 + k.stir(s) * 0.6, 2, 2)]), pot, 0.5)
  k.eyePair('mid', 5.8, -0.4, 10, SKINS.moss)
  k.shoulders = { wide: 23, high: 9, neck: 9 }
  k.at = [28, 28]
}

/* A box with one lamp, and a little door with somebody in it. */
export function cube(k: FaceKit): void {
  const skin = (k.skin = SKINS.frost)
  const onEdge = (v: number): number => (Math.abs(v) > 12.6 ? 1 : 0)
  const plates = (x: number, y: number, z: number): Ramp | undefined => (onEdge(x) + onEdge(y) + onEdge(z) >= 2 ? SKINS.iron : z < 13 && (Math.abs(x - 2.4) < 0.5 || Math.abs(y - 1.4) < 0.5) ? darker(skin) : undefined)
  k.yaw = -0.5
  k.pitch = 0.3
  k.head([box(0, 0, 0, 14, 14, 14)], { ramp: skin, mark: plates })
  k.head([ball(-3, -4, 13.6, 5.4, 5.4, 2)], SKINS.iron, 0.4)
  k.eyes.push({ kind: 'big', at: [-3, -4, 16], iris: SKINS.gold, lid: 0 })
  k.stamp([6.4, 5.6, 14.4], 'oooooo oyyyyo oyoyoo oyyyyo oyppyo oyyyyo oooooo', { o: C.void, y: C.starYellow, p: C.rust })
  k.line([[-8, 7, 14.4], [-6, 8.4, 14.4], [-1, 8.4, 14.4], [1, 7, 14.4]], C.navy)
  for (const x of [8, 4]) {
    k.stamp([x, -9, 14.4], 'cc', { c: k.twitch === 1 ? C.starYellow : C.cyan })
  }
  k.head(tube([[6, -13, -4], [6, -21, -4]], 0.8), SKINS.iron, 0.2)
  k.head([ball(6, -22 - k.twitch, -4, 2)], SKINS.gold, 0.2)
  k.shoulders = { wide: 19, high: 4, neck: 6 }
  k.at = [28, 28]
}

/* A friendly ringed worm in a sun shawl, with round milk teeth. */
export function worm(k: FaceKit): void {
  const skin = (k.skin = SKINS.sand)
  k.yaw = -0.4
  k.head([ball(0, 0, 0, 13, 12, 12), ball(0, 9, -1, 12.6, 8, 11), ball(0, 17, -2, 12, 8, 10)], { ramp: skin, mark: (_x, y) => (ruled(y * 0.9, 5) ? darker(skin) : undefined) }, 2)
  k.head([ball(0, 4.4, 9.4, 6, 5.4, 4)], SKINS.peach, 1)
  k.head([ball(0, 4.4, 11.8, 3.7, 3.4, 2.6)], SKINS.throat, 0.4)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    k.stamp([Math.sin(a) * 3.1, 4.4 - Math.cos(a) * 2.8, 14], 'w', { w: C.white })
  }
  k.eyePair('doe', 6.6, -4, 9.6, SKINS.moss)
  k.head([ball(0, -8.6, -3, 14.6, 8.4, 12.6)], { ramp: SKINS.coral, mark: (_x, y) => (ruled(y, 5) ? SKINS.red : undefined) })
  k.head([ball(12.4, 5 + k.twitch, -4, 4.6, 12, 7, { roll: -0.12 })], SKINS.coral, 1)
  k.head([ball(0, -8.4, 9.6, 2, 2, 1.4)], SKINS.gold, 0.4)
  k.shoulders = { wide: 19, high: 7, neck: 9 }
  k.at = [27, 29]
}

const FRECKLES = [[-5, 3], [-3.4, 5], [5, 3], [3.4, 5], [0, -7], [-2, -8.6], [2, -8.6]] as const

/* A very tall, slim, mossy face: leaf ears that hang, vines and blossom for hair. */
export function tall(k: FaceKit): void {
  const skin = (k.skin = SKINS.bone)
  const leaf = SKINS.moss
  k.head([ball(0, -1, 0, 8.6, 13, 9), ball(0, 7, 1, 6, 7.4, 7.4)], { ramp: skin, mark: (x, y) => (FRECKLES.some(([a, b]) => Math.hypot(x - a, y - b) < 0.8) ? SKINS.teal : ruled(y, 6) && Math.abs(x) > 5.6 ? SKINS.tan : undefined) }, 5)
  k.swell([ball(0, 2, 9, 1.2, 2.8, 1.6)], skin)
  for (const s of [-1, 1]) {
    k.head([ball(s * 13, 2 + k.stir(s), -2, 3, 8, 1.6, { roll: s * -0.5 })], { ramp: leaf, mark: (x, y) => (Math.abs(Math.abs(x) - 13 - (y - 2) * 0.5) < 0.6 ? darker(leaf) : undefined) })
  }
  for (const [x, long, z] of [[-7, 22, -4], [7.4, 26, -4], [9.4, 18, -5], [-9, 15, -5]] as const) {
    k.head(tube([[x * 0.6, -10, z], [x * 1.1, 0, z], [x * 1.3 + (x > 9 ? k.twitch * 1.4 : 0), long, z + 3]], 1.8, 1.2), leaf, 0.3)
  }
  k.head([ball(0, -10.4, -1, 8.4, 5, 8)], { ramp: leaf, mark: (x, y) => (Math.floor(x + y + 80) % 4 === 0 ? darker(leaf) : undefined) })
  for (const [x, y, z] of [[-6, -11, 5], [1, -13.6, 5], [7, -10, 4]] as const) {
    k.head(around(5, (a) => ball(x + Math.sin(a) * 2, y - Math.cos(a) * 2, z, 1.5)), SKINS.rose, 0.2)
    k.stamp([x, y, z + 2], 'y', { y: C.starYellow })
  }
  k.eyePair('doe', 4, -1.6, 7.6, SKINS.brown)
  k.mouth(8.6, 2, 8, 0.8, 0.1)
  k.shoulders = { wide: 15, high: 3, neck: 3.6 }
  k.at = [28, 24]
}

/* A small ball of cream wool with a log on its shoulder. */
export function furry(k: FaceKit): void {
  const skin = (k.skin = SKINS.tan)
  const wool = SKINS.bone
  k.head(around(13, (a, i) => ball(Math.sin(a) * 11.6, -Math.cos(a) * 11, (i % 2) * 2 - 2, 5.4)), wool, 0.7)
  k.head([ball(0, 0, 0, 10, 9.4, 9), ball(0, 3.6, 5, 6, 4.6, 5.4)], skin)
  k.head([ball(-3.6, -8.4, 6, 4), ball(3, -9, 6, 4.2), ball(0, -6.4, 8.4, 3.2, 2.8, 2.6)], wool, 0.6)
  k.head(bothSides((s) => [ball(s * 13.4, -8 - k.stir(s), -1, 3.8, 3.2, 2.6, { roll: s * 0.6 })]), skin, 0.5)
  k.stamp([0, 1.6, 11], 'hnn nnn .n.', { n: C.crust, h: C.haze })
  k.mouth(5.8, 2.4, 10, 1, 0.1)
  k.eyePair('big', 5, -1, 7.8, SKINS.gold)
  k.body(tube([[6, -20, 10], [27, -30, 4]], 5), { ramp: SKINS.brown, mark: (x, y) => (ruled(x * 0.42 - y * 0.9, 4) ? SKINS.bark : undefined) }, 0.4)
  k.body([ball(5, -19.4, 11.4, 4.4, 4.6, 3)], { ramp: SKINS.sand, mark: (x, y) => (Math.abs(Math.hypot(x - 5, y + 19.4) - 2.35) < 0.55 ? SKINS.tan : undefined) })
  k.body([ball(13, -15.6, 13, 3.6, 3, 3)], skin, 0.4)
  k.body(tube([[16, -26, 8], [18, -32, 9]], 0.8), SKINS.moss, 0.2)
  k.body([ball(19, -33, 9, 2.8, 1.6, 1)], SKINS.moss, 0.2)
  k.shoulders = { wide: 15, high: 2, neck: 7 }
  k.at = [26, 37]
}

/* A wind-up toy soldier whose tall hat has slipped. */
export function empire(k: FaceKit): void {
  const skin = (k.skin = SKINS.peach)
  k.head([ball(0, 0, 0, 10.8, 11, 10), ball(0, 5, 1, 9.6, 7, 9)], { ramp: skin, wet: true }, 4)
  k.swell([ball(0, 3, 10.4, 2)], skin, 1.4)
  k.stampPair(6.4, 4.2, 8.4, '.cc. cccc .cc.', { c: C.ember })
  k.head(bothSides((s) => tube([[s * 1, 6, 10], [s * 5, 6.6, 9.4], [s * 8.6, 4.4, 8]], 1.7, 0.7)), SKINS.slate, 0.3)
  k.line([[-2, 9, 9.6], [2, 9, 9.6]], skin[0])
  k.head([box(1.6, -15, 0, 9.4, 9, 9, { roll: 0.16 })], { ramp: SKINS.sea, mark: (_x, y) => (y > -9.4 ? SKINS.gold : undefined) })
  k.head([ball(-0.6, -6.6, 6, 10.6, 1.8, 6, { roll: 0.16 })], SKINS.slate, 0.4)
  k.head(around(6, (a) => ball(0.6 + Math.sin(a) * 2.6, -15 - Math.cos(a) * 2.6, 9.4, 1.5)), SKINS.gold, 0.4)
  k.head([ball(5 + k.twitch, -27, 0, 3, 5, 3)], SKINS.red, 0.4)
  k.head(bothSides((s) => tube([[s * 10, -5, 3], [s * 9.4, 6, 4], [s * 4, 12, 6]], 0.7)), SKINS.gold, 0.2)
  k.eyePair('mid', 4.8, -0.6, 8.8, SKINS.sky)
  k.shoulders = { wide: 18, high: 8, neck: 5 }
  k.at = [28, 34]
}

/* A round balloon face, patched, on a string, flying goggles pushed up. */
export function rebel(k: FaceKit): void {
  const skin = (k.skin = SKINS.coral)
  k.head([ball(0, -2, 0, 15, 15, 14), ball(0, 9, 0, 7.4, 7, 7)], { ramp: skin, wet: true, shine: 0.05 }, 6)
  k.head([ball(0, 16.6, 0, 3, 1.8, 3)], SKINS.red, 0.4)
  k.head(tube([[0, 17, 2], [2 + k.twitch, 21, 4], [-1, 26, 6]], 0.8), SKINS.bone, 0.2)
  k.stamp([8, -9.4, 9.6], 'pppppp pmpmpp ppmpmp pppppp', { p: C.sand, m: C.ochre })
  k.head(around(26, (a) => ball(Math.sin(a) * 14.6, -9 - Math.cos(a) * 0.6, Math.cos(a) * 13.4, 1.3)), SKINS.brown, 0.4)
  for (const s of [-1, 1]) {
    k.head([ball(s * 4.8, -10.6, 11.4, 4.8, 4.2, 2.6)], SKINS.tan, 0.3)
    k.head([ball(s * 4.9, -10.6, 13, 3.3, 2.8, 1.6)], { ramp: SKINS.sky, wet: true }, 0.3)
  }
  k.eyePair('big', 5.4, -1, 12.4, SKINS.moss)
  k.mouth(5.4, 5.4, 12.6, 3, 0.06)
  k.line([[-3.4, 5, 13], [3.4, 5, 13]], C.white)
  k.stampPair(9.6, 3.4, 9.6, 'cc', { c: C.starPale })
  k.shoulders = { wide: 18, high: 6, neck: 0 }
  k.at = [28, 26]
}
