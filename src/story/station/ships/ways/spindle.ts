import { barIn } from '../../look/yard/clip'
import { SHIP_BOX } from '../../plans/yard.constants'
import type { Make } from '../make'
import type { Purpose } from '../people'
import { DEPTH, type Draft } from '../kit/draft'
import { drafted } from '../kit/drafted'
import { bridge, child, garden, hoop, row } from '../parts/fittings'
import { curve, nosed, ribsOf } from '../kit/lines'
import { skinInk } from '../kit/marks'
import { berths, cargoOf, stow } from '../parts/loads'
import { arm, longGun, turret } from '../parts/rigging'
import { feeler, fins, stern } from '../parts/stern'
import { tank } from '../parts/vessels'

const Y = -44
const X0 = SHIP_BOX.left + 26

type Line = (x: number) => number
type Shape = readonly (readonly [number, number])[]

/* Where along her a people's ships are thickest, as shares of the most: like a dart, a drop, with a waist, or like a club. */
interface Build { colony: Shape; warship: Shape; nose: number; head: number; sign: readonly [number, number, number]; bridge: number }
const BUILDS: readonly Build[] = [
  { colony: [[X0, 0.4], [X0 + 260, 0.9], [X0 + 430, 1], [1180, 1], [1330, 0.66], [1476, 0.52]], warship: [[X0, 0.04], [X0 + 190, 0.42], [X0 + 420, 0.94], [X0 + 560, 1], [1290, 0.72], [1400, 0.8], [1452, 0.72]], nose: 200, head: 1, sign: [742, -72, 9], bridge: 668 },
  { colony: [[X0, 0.8], [X0 + 150, 1.02], [X0 + 330, 1.02], [1160, 0.66], [1350, 0.36], [1476, 0.42]], warship: [[X0, 0.04], [X0 + 120, 0.72], [X0 + 270, 1.16], [860, 1.06], [1180, 0.62], [1330, 0.52], [1452, 0.6]], nose: 130, head: 1.22, sign: [700, -72, 9], bridge: 640 },
  { colony: [[X0, 0.3], [X0 + 130, 0.74], [X0 + 220, 0.72], [X0 + 310, 0.5], [X0 + 420, 0.86], [1080, 1.04], [1200, 0.9], [1320, 0.46], [1476, 0.6]], warship: [[X0, 0.04], [X0 + 150, 0.72], [X0 + 250, 0.66], [X0 + 330, 0.5], [1020, 1.1], [1180, 0.9], [1310, 0.46], [1452, 0.76]], nose: 110, head: 0.92, sign: [622, 2, 6], bridge: 660 },
  { colony: [[X0, 0.06], [X0 + 200, 0.26], [X0 + 380, 0.62], [1130, 1.02], [1300, 1.06], [1476, 0.72]], warship: [[X0, 0.04], [X0 + 260, 0.24], [X0 + 480, 0.6], [1200, 1.2], [1340, 1.2], [1452, 0.92]], nose: 20, head: 0.72, sign: [1206, -6, 5], bridge: 806 },
]
const buildOf = (d: Draft): Build => d.folk.one(11, BUILDS)
const girth = (shape: Shape, r: number): Line => curve(...shape.map(([x, f]) => [x, f * r] as const))

/* A dart: one long smooth line from a needle to its fins, skinned in planks. */
const about = (r: Line): { top: Line; foot: Line } => ({ top: (x) => Y - r(x), foot: (x) => Y + r(x) })

function warship(d: Draft): Make {
  const { dress, dice } = d
  const [r, x1] = [dice.between(1, 78, 92), 1452]
  const line = girth(buildOf(d).warship, r)
  const end = line(x1 - 1)
  const body = d.body({ ribs: ribsOf(X0, x1, 47), ...about(line), tiling: 'slab', plate: 44, back: true, facets: 7, ink: skinInk(dress, { x0: X0, x1, nose: 64, sign: { x: 1092, y: Y - 32, px: 6 } }), ribbed: { bulge: 11, long: [-1.4, -0.7, 0, 0.7, 1.4] } })
  feeler(d, SHIP_BOX.left, X0 + 30, Y, 0.1)
  d.put(DEPTH.on + 1, 0.5, { x0: 566, y0: Y + r * 0.72 - 16, x1: 1120, y1: Y + r * 0.72 + 34 }, (p) => longGun(p, 574, 1110, Math.round(Y + r * 0.72 + 14), 15, dress.second, dress.dyes.mid))
  for (const x of [724, 900, 1070]) {
    d.put(DEPTH.on, 0.48, { x0: x - 8, y0: Y, x1: x + 8, y1: Y + r }, (p) => barIn(p, x, Y + line(x) * 0.6, x, Y + r * 0.72 + 10, 13, dress.second[1]))
  }
  for (const [x, k] of [[820, 13], [960, 16], [1246, 14]] as const) {
    d.put(DEPTH.on + 2, d.when(x), { x0: x - 60, y0: Y - 24, x1: x + 24, y1: Y + 24 }, (p) => turret(p, x, Y - 4, k, -1, dress.second, dress.dyes.mid))
  }
  fins(d, { x: 1240, root: 190, y: Y, half: line(1330) * 0.94, span: 168 - line(1330) * 0.94, when: 0.62 })
  stern(d, { x: x1, y: Y, r: end, at: 0.5, long: 110 })
  bridge(d, body, Math.max(762, buildOf(d).bridge + 60), Y - 14, 34)
  row(d, body, [1010, 1230, Y + 22, 22], 0.35)
  return drafted(d, { x0: X0 + 80, x1: x1 - 20, y: Y, half: 8 })
}

/* How her gardens lie: two rows of long ones, one row of tall ones, or a band of small ones over another. */
const GARDENS: readonly (readonly [number, number, readonly number[]])[] = [[29, 16, [-56, 4]], [39, 34, [-28]], [16, 13, [-66, -30, 6]]]

function colony(d: Draft): Make {
  const { dress, dice } = d
  const [r, x1] = [dice.between(1, 142, 158), 1476]
  const build = buildOf(d)
  const shape = girth(build.colony, r)
  const line: Line = (x) => shape(x) * nosed(x, X0, build.nose, 1)
  const [g0, g1] = [900, 1180]
  const body = d.body({ ribs: ribsOf(X0, x1, 48), ...about(line), tiling: 'plank', plate: 46, back: true, ink: skinInk(dress, { x0: X0, x1, nose: 34, sign: { x: build.sign[0], y: Y + build.sign[1], px: build.sign[2] } }), ribbed: { bulge: 17, long: [-1.5, -1.1, -0.6, -0.2, 0.2, 0.6, 1.1] } })
  const [w, h, ys] = d.folk.one(12, GARDENS)
  for (const y of ys) {
    const n = Math.floor((g1 - g0) / (w * 2 + 14))
    for (let k = 0; k < n; k++) {
      const x = Math.round(g0 + ((k + 0.5) * (g1 - g0)) / n)
      if (Math.min(line(x - w), line(x + w)) > Math.abs(y) + h + 12) {
        garden(d, body, x, Y + y, w, h)
      }
    }
  }
  for (const x of [g0 - 12, g1 + 4]) {
    d.put(DEPTH.on, d.when(x), { x0: x, y0: Y - r, x1: x + 10, y1: Y + r }, (p) => hoop(p, dress, x, Y, line(x)))
  }
  row(d, body, [690, 1290, Y + 62, 19], 0.24)
  row(d, body, [690, 1290, Y + 84, 19], 0.24)
  row(d, body, [1210, 1330, Y - 20, 21], 0.2)
  bridge(d, body, build.bridge, Y - 20, 40)
  fins(d, { x: 1306, root: 150, y: Y, half: line(1390) * 0.92, span: 170 - line(1390) * 0.92, when: 0.7 })
  for (const [n, x] of [820, 960, 1100].entries()) {
    const thick = Math.min(76, line(x) - 10, line(x + 58) - 10, line(x + 116) - 10)
    d.put(DEPTH.within, 0.16 + n * 0.09, { x0: x, y0: Y - 80, x1: x + 116, y1: Y + 80 }, (p) => tank(p, { x0: x, x1: x + 116, y: Y, r: thick }, dress.second, dress.dyes.mid, dress.bone))
  }
  stern(d, { x: x1, y: Y, r: line(x1 - 1) * 0.96, at: 0.48, long: 100 })
  return drafted(d, { x0: X0 + 60, x1: x1 - 10, y: Y, half: 8 })
}

/* How the freighters of a people follow one another: where her waist begins and ends and how thick it is, where she ends, in how many holds she bears, and where these lie (heights from her axis). */
interface Laden { waist: readonly [number, number, number]; x1: number; r: number; holds: readonly [number, number]; lie: 'under' | 'both' | 'within' | 'about' }
const LADEN: readonly Laden[] = [
  { waist: [820, 1270, 34], x1: 1470, r: 104, holds: [2, 4], lie: 'under' },
  { waist: [760, 1290, 26], x1: 1486, r: 84, holds: [2, 3], lie: 'both' },
  { waist: [790, 1240, 146], x1: 1460, r: 112, holds: [1, 3], lie: 'within' },
  { waist: [830, 1170, 24], x1: 1384, r: 128, holds: [1, 2], lie: 'about' },
]

function freighter(d: Draft): Make {
  const { dress, dice, folk } = d
  const { waist: [a, b, slim], x1, r: most, holds, lie } = LADEN[dice.turn(4, folk.whole(5, 0, 3))]
  const r = most * dice.between(1, 0.94, 1.06)
  const { head, nose } = buildOf(d)
  const line: Line = (x) => curve([X0, nose > 100 ? 40 : 8], [X0 + 90, r * 0.8 * head], [a - 72, r * 0.86 * head], [a, slim + 10], [a + 40, slim], [b - 40, slim], [b + 20, slim * 0.6 + 40], [b + 90, r * (1.8 - head * 0.8)], [x1, r * 0.7])(x) * nosed(x, X0, nose > 100 ? 70 : 1, 1)
  const ribs = ribsOf(X0, x1, 47)
  const open = lie === 'within' ? (bay: number, n: number): boolean => n > 0 && n < 6 && ribs[bay] > a && ribs[bay + 1] < b : undefined
  const body = d.body({ ribs, ...about(line), tiling: 'plank', plate: 46, back: true, open, ink: skinInk(dress, { x0: X0, x1, nose: 40, sign: { x: b + 60, y: Y - 40, px: 8 } }), ribbed: { bulge: 11, long: [-1.4, -0.7, 0, 0.7, 1.4] } })
  const load = cargoOf(d)
  const [from, to] = lie === 'within' ? [a + 30, b - 20] : [a + 8, b - 4]
  berths(from, to, dice.whole(4, ...holds), 14).forEach(([x0, x1], k) => {
    const at = 0.16 + k * 0.1
    if (lie === 'within') {
      stow(d, load, { x0, x1, y0: Y - 112, y1: Y + 112, at, z: DEPTH.within }, k)
    } else if (lie === 'about') {
      stow(d, load, { x0, x1, y0: Y - 170, y1: Y - slim + 6, at, z: DEPTH.behind + 3 }, k)
      stow(d, load, { x0, x1, y0: Y + slim - 6, y1: Y + 172, at: at + 0.02, z: DEPTH.behind + 3 }, k)
      for (const x of [x0 + 24, x1 - 34]) {
        d.put(DEPTH.on, d.when(x), { x0: x, x1: x + 10, y0: Y - 40, y1: Y + 40 }, (p) => hoop(p, dress, x, Y, slim + 5))
      }
    } else {
      stow(d, load, { x0, x1, y0: Y + slim + 14, y1: Y + (lie === 'both' ? 150 : 176), at, z: DEPTH.on, from: Y + slim - 8 }, k)
      stow(d, load, { x0, x1, y0: Y - (lie === 'both' ? 150 : 106), y1: Y - slim + 8, at, z: DEPTH.behind + 3, far: lie === 'under' }, k + 1)
    }
  })
  feeler(d, SHIP_BOX.left, X0 + 20, Y, 0.1)
  bridge(d, body, dice.one(6, [660, 676, 700]), Y - 18, 34)
  row(d, body, [640, Math.min(790, a - 10), Y + 30, 19], 0.2)
  row(d, body, [b + 60, x1 - 20, Y + 44, 19], 0.2)
  fins(d, { x: x1 - 140, root: 130, y: Y, half: line(x1 - 70) * 0.92, span: 172 - line(x1 - 70) * 0.92, when: 0.72 })
  stern(d, { x: x1, y: Y, r: r * 0.68, at: 0.5 })
  return drafted(d, { x0: X0 + 60, x1: x1 - 10, y: Y, half: 8 })
}

function builder(d: Draft): Make {
  const { dress, dice } = d
  const [r, x1] = [dice.between(1, 128, 142), 1440]
  const [a, b] = [806, 1236]
  const { head, nose } = buildOf(d)
  const line: Line = (x) => curve([X0, nose > 100 ? r * 0.6 : 10], [X0 + 170, r * 0.86 * Math.min(1.1, head)], [a, r], [b, r], [1340, r * (1.44 - head * 0.72)], [x1, r * 0.5])(x) * nosed(x, X0, nose > 100 ? 120 : 1, 1)
  const ribs = ribsOf(X0, x1, 48)
  const open = (bay: number, n: number): boolean => n > 0 && ribs[bay] > a && ribs[bay + 1] < b
  const body = d.body({ ribs, ...about(line), tiling: 'plank', plate: 46, back: true, open, ink: skinInk(dress, { x0: X0, x1, nose: 40, sign: { x: 700, y: Y - 12, px: 8 } }), ribbed: { bulge: 15, long: [-1.4, -0.9, 0.9, 1.4], twin: true } })
  child(d, [a + 40, b - 40, Y, 40])
  for (const [n, [x, up]] of ([[a + 46, -1], [a + 190, 1], [b - 90, -1]] as const).entries()) {
    const from = Y + up * r * 0.86
    d.put(DEPTH.within + 6, 0.44 + n * 0.08, { x0: x - 60, y0: Math.min(from, Y), x1: x + 80, y1: Math.max(from, Y) }, (p) => arm(p, [[x, from], [x + 44, Y + up * 74], [x + 14, Y + up * 50]], dress.bone, dress.dyes.mid))
  }
  bridge(d, body, 690, Y - 44, 38)
  row(d, body, [650, 800, Y + 66, 19], 0.2)
  row(d, body, [1250, 1390, Y + 34, 19], 0.2)
  fins(d, { x: 1296, root: 130, y: Y, half: line(1360) * 0.94, span: 172 - line(1360) * 0.94, when: 0.72 })
  stern(d, { x: x1, y: Y, r: r * 0.5, at: 0.5 })
  return drafted(d, { x0: X0 + 60, x1: x1 - 10, y: Y, half: 6 })
}

export const spindle = (d: Draft, purpose: Purpose): Make => ({ warship, colony, freighter, builder })[purpose](d)
