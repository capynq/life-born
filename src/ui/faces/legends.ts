import { C } from '../../render/palette'
import { darker, ruled, type FaceKit } from './kit'
import { SKINS } from './skins.constants'
import { around, ball, bothSides, box, tube } from './solids'

/* The faces of the other eight special peoples (ui/nodText.ts, LB-134). Each takes up a kind of character, never a film's own creature. */

/* An old reed-keeper in a deep hood, holding up a lit reed. */
export function monk(k: FaceKit): void {
  const skin = (k.skin = SKINS.coral)
  const beard = SKINS.frost
  k.head([ball(0, -2, -3, 15, 16, 13), ball(0, -14, -7, 7), ball(0, 13, -3, 16, 9, 11)], SKINS.sea, 5)
  k.head([ball(0, 1, 5, 11, 12, 7.4)], SKINS.ink, 1)
  k.head([ball(0, 1.6, 6, 9, 9.6, 8.4)], skin, 2)
  k.swell([ball(0, 3.4, 14, 2.4, 2.6, 2)], skin, 1)
  k.head([ball(0, 11.6, 11, 6, 6.6, 3.4), ...tube([[0, 14, 12], [-1, 24, 12]], 4, 1)], { ramp: beard, mark: (x) => (ruled(x, 3) ? darker(beard) : undefined) }, 2)
  k.head(bothSides((s) => tube([[s * 0.8, 6.6, 14], [s * 5, 8, 13], [s * 8, 12, 11]], 1.7, 0.8)), beard, 0.4)
  k.head(bothSides((s) => [ball(s * 4.6, -2, 13.4, 3.2, 1.2, 1.6, { roll: s * 0.24 })]), beard, 0.3)
  k.eyePair('sleepy', 4.6, 1.6, 13, SKINS.gold)
  k.body(tube([[-19, 0, 14], [-20, -40, 12]], 1.2, 1), SKINS.brown, 0.2)
  k.body([ball(-20, -44, 12, 2.8, 5.2 + k.twitch * 0.6, 2.8)], { ramp: SKINS.glow, glow: true }, 0.2)
  k.body([ball(-19, -8, 15, 3.4, 3, 3)], skin, 0.3)
  k.shoulders = { wide: 21, high: 7, neck: 7 }
  k.at = [30, 28]
}

/* A warthog behind a bush it is sure nobody notices. */
export function hunter(k: FaceKit): void {
  const skin = (k.skin = SKINS.brown)
  const t = k.twitch
  for (const s of [-1, 1]) {
    k.head([ball(s * 11, -10 - k.stir(s), -2, 3.4, 6, 2, { roll: s * (0.7 + k.stir(s) * 0.3) })], skin, 0.4)
  }
  k.head([ball(0, -1, 0, 12.4, 11, 11), ball(0, 5, 6, 8.4, 6.6, 9)], { ramp: skin, mark: (x, y) => (Math.abs(x) < 1.6 && y < -4 ? SKINS.bark : undefined) }, 5)
  k.head([ball(0, 4.6, 15.4, 5.4, 4.4, 2.6)], SKINS.coral, 0.6)
  k.stamp([0, 4.6, 18.4], 'n..n n..n', { n: C.maroon })
  for (const s of [-1, 1]) {
    k.head(tube([[s * 6, 9, 12], [s * 10.6, 8.4, 13], [s * 12, 1.6, 13]], 2.2, 0.8), SKINS.bone, 0.3)
  }
  k.head(bothSides((s) => [ball(s * 9.4, 3, 6, 2, 1.8, 2)]), SKINS.tan, 0.4)
  k.eyePair('mid', 6, -3, 9.4, SKINS.gold, 1)
  k.mouth(9.8, 4, 13, 1.6, 0.1)
  for (const [x, y, roll, z] of [[-9, -11, 1, 4], [-3, -13.4, 0.3, 5], [4, -13, t * 0.3 - 0.6, 5], [9.6, -11, -1.4, 3], [0, -16, 1, 1], [-6, -15.6, -0.6, 0], [7, -16, 0.4, 0]] as const) {
    k.head([ball(x, y, z, 2.4, 5, 1.6, { roll })], x === 9.6 ? SKINS.olive : SKINS.moss, 0.3)
  }
  for (let i = 0; i < 15; i++) {
    const x = i * 3.3 - 23
    k.body([ball(x, -3 - Math.abs(x) * 0.42 - (i % 3) * 3, 12 + (i % 3), 2.3, 5, 1.6, { roll: ((i * 7) % 5) * 0.4 - 0.8 })], i % 3 === 0 ? SKINS.olive : SKINS.moss, 0.3)
  }
  k.shoulders = { wide: 20, high: 7, neck: 9 }
  k.at = [28, 28]
}

const EGG_SPOTS = [[-6, -15], [4, -18], [8, -11], [-1, -12]] as const

/* A round hatchling with the top of its egg still on. */
export function egg(k: FaceKit): void {
  const skin = (k.skin = SKINS.moss)
  k.head([ball(0, 1, 0, 13.4, 12.4, 12), ball(0, 7, 2, 13, 7.6, 11)], { ramp: skin, wet: true, mark: (x, y) => (Math.hypot(x - 8, y + 3) < 1.4 || Math.hypot(x + 9, y - 1) < 1.2 ? darker(skin) : undefined) }, 5)
  k.head([ball(0, -8.4 - k.twitch, -0.6, 14.4, 13, 13)], { ramp: SKINS.bone, mark: (x, y) => (EGG_SPOTS.some(([a, b]) => Math.hypot(x - a, y - b) < 1.8) ? SKINS.teal : undefined) })
  k.head([ball(0, 3.6, 5.4, 12.4, 9.6, 9.4)], { ramp: skin, wet: true }, 1)
  k.eyePair('big', 5.4, -0.6, 13, SKINS.orange)
  k.head(bothSides((s) => [ball(s * 12.6, 12, 8, 3, 2.4, 2.6)]), skin, 0.4)
  k.mouth(6, 8.4, 14.4, 2.6, 0.05)
  for (const x of [-6, -3.6, -1.2, 1.2, 3.6, 6]) {
    k.stamp([x, 6.8 - (2.6 * x * x) / 70, 15 - x * x * 0.05], 'w w', { w: C.white })
  }
  k.shoulders = { wide: 17, high: 4, neck: 9 }
  k.at = [28, 30]
}

/* An old box with two big round eyes, a bent aerial and a flower. */
export function machine(k: FaceKit): void {
  const skin = (k.skin = SKINS.sage)
  const t = k.twitch
  k.pitch = 0.14
  k.head([box(0, 0, 0, 14.4, 10.6, 9.6)], { ramp: skin, mark: (x, y) => (Math.abs(x) > 12.8 || Math.abs(y) > 9.2 ? darker(skin) : undefined) })
  k.head([box(0, -1, 9.4, 11.8, 7, 0.8)], SKINS.ink)
  for (const s of [-1, 1]) {
    k.head([ball(s * 15.4, 1, 0, 2, 4, 4)], SKINS.iron, 0.3)
  }
  k.eyePair('owl', 5.4, -1.4, 11.4, SKINS.teal)
  k.line([[-3, 7.4, 10.4], [0, 6.4, 10.4], [3, 7.4, 10.4]], skin[0])
  k.line([[8.6, 3.6, 10.6], [8.6, 5.6, 10.6]], C.starBlue)
  k.head(tube([[4, -10, 0], [6, -18, 0], [12, t * 1.4 - 21, 0], [16, t * 2 - 17, 0]], 0.9, 0.8), SKINS.iron, 0.2)
  k.head([ball(16.4, t * 2 - 15, 0, 2.3)], SKINS.red, 0.2)
  k.body(tube([[-17, 2, 14], [-18, -12, 13]], 0.9, 0.8), SKINS.moss, 0.2)
  k.body(around(6, (a) => ball(Math.sin(a) * 3 - 18, -15 - Math.cos(a) * 3, 13, 2)), SKINS.rose, 0.2)
  k.body([ball(-18, -15, 15, 1.8)], SKINS.gold, 0.2)
  k.body([ball(-16.6, -4, 15, 3.2, 2.6, 2.6)], SKINS.iron, 0.3)
  k.shoulders = { wide: 18, high: 5, neck: 4.4 }
  k.at = [28, 30]
}

/* A chair, with a face. */
export function chair(k: FaceKit): void {
  const skin = (k.skin = SKINS.tan)
  const wood = SKINS.brown
  k.dressed = false
  k.yaw = -0.42
  k.pitch = 0.2
  for (const s of [-1, 1]) {
    k.head([box(s * 12, 6, 0, 2, 22, 2)], wood)
    k.head([ball(s * 12, -17.4 - k.stir(s), 0, 3)], wood, 0.3)
    k.head([box(s * 13.6, 14, 11, 2, 1.6, 11)], wood)
    k.head([box(s * 13.6, 21, 20, 1.6, 6, 1.6)], wood)
    k.head([ball(s * 13.6, 12.6, 21.4, 2.8, 2.2, 2.8)], wood, 0.3)
  }
  k.head([box(0, -2, 0, 11, 12.4, 1.6)], { ramp: skin, mark: (x) => (ruled(x + 0.5, 7) ? darker(skin) : undefined) })
  k.head([ball(0, -14.6, 0, 11, 4, 2)], wood, 0.4)
  k.head([box(0, 27, 11, 14, 2, 12)], wood)
  k.head([ball(0, 23, 11, 13, 3.6, 11.4)], SKINS.red, 0.6)
  k.swell([ball(0, 2.4, 2, 1.5, 2.6, 2)], skin, 1)
  k.eyePair('mid', 5, -3.4, 3, SKINS.moss)
  for (const s of [-1, 1]) {
    k.line([[s * 7.4, -8, 3], [s * 3, -7.2, 3]], wood[0])
  }
  k.mouth(7, 4, 3, 1.4, 0)
  k.shoulders = { wide: 16, high: 0, neck: 0 }
  k.at = [27, 27]
}

/* A small three-eyed face in a tin bell, high on three long legs, with a cold: scarf and red nose. */
export function tripod(k: FaceKit): void {
  const skin = (k.skin = SKINS.peach)
  const tin = SKINS.gold
  const leg = SKINS.frost
  k.dressed = false
  k.yaw = -0.24
  for (const s of [-1, 1]) {
    const w = k.stir(s)
    k.head(tube([[s * 7, 9, 2], [s * 18, 5 - w, 2], [s * 23, 9 - w, 2], [s * 20, 24, 2], [s * 23, 42, 2]], 2, 1.7), leg, 0.4)
    k.head([ball(s * 21, 6 - w, 5, 3.2)], SKINS.red, 0.3)
  }
  k.head(tube([[0, 10, -4], [1, 24, -4], [0, 42, -4]], 2, 1.7), leg, 0.4)
  k.head([ball(1, 25, -2, 2.8)], SKINS.red, 0.3)
  k.head([ball(0, -5, 0, 10.6, 9, 10), ball(0, 2, 0, 13, 7.4, 12)], { ramp: tin, wet: true, mark: (_x, y) => (Math.abs(y + 7) < 0.6 ? darker(tin) : undefined) }, 4)
  k.head(tube([[0, -13, 0], [0, -17, 0]], 1, 0.8), leg, 0.2)
  k.head([ball(0, -17.6 - k.twitch * 0.6, 0, 1.9)], SKINS.red, 0.2)
  k.head([ball(0, 1.4, 6, 11.2, 7.4, 7.6)], SKINS.ink, 0.4)
  k.head([ball(0, 2, 7, 10, 6.6, 8.4)], skin, 1)
  k.head([ball(0, 4.4, 15, 2.2, 1.9, 1.8)], { ramp: SKINS.red, wet: true }, 0.4)
  for (const [x, y] of [[-5.8, 0.6], [0, -1.6], [5.8, 0.6]] as const) {
    k.eyes.push({ kind: 'mid', at: [x, y, 15.4 - Math.abs(x) * 0.3], iris: SKINS.moss, lid: 0 })
  }
  k.line([[-1.6, 7.4, 14.4], [0, 7, 14.8], [1.6, 7.4, 14.4]], skin[0])
  k.head([...around(24, (a) => ball(Math.sin(a) * 9.4, 10.6, Math.cos(a) * 9, 2.4)), ...tube([[-5, 11, 9], [-6.6, 20, 10]], 2.4, 2.8)], { ramp: SKINS.sea, mark: (x, y) => (ruled(x * 0.6 + y * 0.4, 4) ? SKINS.bone : undefined) }, 0.6)
  k.shoulders = { wide: 15, high: 0, neck: 0 }
  k.at = [28, 20]
}

/* A smooth grey thinker with big round gold glasses and a fish in the pocket. */
export function dolphin(k: FaceKit): void {
  const skin = (k.skin = SKINS.sky)
  const pale = SKINS.pale
  k.yaw = -0.5
  k.head([ball(0, -3, -1, 12, 12.4, 12), ball(0, 3, 4, 10.6, 8, 10)], { ramp: skin, wet: true, mark: (x, y) => (y > 5 - Math.abs(x) * 0.05 ? pale : undefined) }, 5)
  k.head(tube([[0, 5, 10], [0, 6.4, 18], [0, 6, 24]], 4.4, 2.2), { ramp: skin, wet: true, mark: (_x, y) => (y > 7 ? pale : undefined) }, 2)
  k.line([[-3.6, 7.4, 24], [-6, 8.4, 16], [-8.6, 6.4, 9.6]], skin[0])
  k.line([[3.6, 7.4, 24], [5, 8.4, 16], [8.6, 6.4, 9.6]], skin[0])
  k.head([ball(0, -13, -6, 1.8, 6, 5, { pitch: -0.5 })], skin, 0.6)
  for (const s of [-1, 1]) {
    k.head([ball(s * 13, 7 - k.stir(s), -4, 6.6, 3, 1.8, { roll: s * (0.6 - k.stir(s) * 0.35) })], skin, 0.5)
  }
  k.eyePair('doe', 6.4, -2.6, 11, SKINS.gold)
  k.stampPair(6.4, -2.4, 12, '..gggggg.. .g......g. g........g g........g g........g g........g g........g .g......g. ..gggggg..', { g: C.starYellow })
  k.line([[-2, -4, 13.4], [0, -4.6, 13.6], [2, -4, 13.4]], C.starYellow)
  k.line([[11, -4, 9], [14, -5, 0]], C.starYellow)
  k.body([ball(9, -3, 14, 3, 5, 2, { roll: 0.3 }), ball(10.6, -8.6, 14, 3, 1.4, 1.4, { roll: 0.3 })], SKINS.orange, 0.5)
  k.shoulders = { wide: 20, high: 7, neck: 9 }
  k.at = [31, 28]
}

/* A silver-ruffed ape scholar with a digging brush behind its ear, puzzled by a great stone nose it holds up. */
export function ape(k: FaceKit): void {
  const face = (k.skin = SKINS.peach)
  const fur = SKINS.pale
  const stone = SKINS.grey
  k.head([ball(0, 0, -4, 15.4, 14.6, 10), ball(-12, 6, -3, 6, 9, 6), ball(12, 6, -3, 6, 9, 6)], { ramp: fur, mark: (x, y) => (Math.floor(Math.atan2(x, 3 - y) * 9 + 60) % 5 === 0 && Math.hypot(x, y) > 11 ? darker(fur) : undefined) }, 1)
  for (const s of [-1, 1]) {
    k.head([ball(s * 15.6, -1 - k.stir(s), -1, 4, 5, 2.4)], face, 0.4)
  }
  k.head([ball(0, 0, 3, 10.6, 9.6, 8), ball(0, 7, 6, 8.6, 6.6, 7.4)], face)
  k.head([ball(0, -4.6, 9, 8.6, 2.4, 4)], face, 1.4)
  k.head([ball(0, -10, 2, 9, 6, 7)], fur, 0.6)
  k.stamp([0, 3.2, 13], 'n.n', { n: face[0] })
  k.line([[-5.6, 9, 12], [0, 8.4, 13.4], [5.6, 9, 12]], face[0])
  k.eyePair('human', 4.8, -1.4, 11, SKINS.brown)
  k.head(tube([[17, -10, 2], [12, 2, 5]], 1), SKINS.brown, 0.2)
  k.head([ball(18.6, -13, 2, 2.4, 3.6, 1.8, { roll: 0.4 })], SKINS.sand, 0.4)
  k.body(tube([[-22, 6, 12], [-19, -4, 14]], 4, 3.4), fur, 0.5)
  k.body([...tube([[-16, -23, 15], [-14.6, -15, 18], [-14, -9, 20]], 3, 5), ball(-19.6, -7.6, 17, 3.8, 3.4, 3.4), ball(-8.6, -7.6, 17, 3.8, 3.4, 3.4)], { ramp: stone, facet: true }, 1.2)
  k.body([ball(-17.4, -5, 21, 1.7, 1.3, 1), ball(-11, -5, 21, 1.7, 1.3, 1)], SKINS.ink, 0.2)
  k.body(tube([[-24, -4, 18], [-19, -2, 21], [-14, -2.4, 21]], 2, 1.7), face, 0.3)
  k.shoulders = { wide: 21, high: 7, neck: 8 }
  k.at = [31, 28]
}
