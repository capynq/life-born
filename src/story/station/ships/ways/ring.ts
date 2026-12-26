import { barIn } from '../../look/yard/clip'
import { SHIP_BOX } from '../../plans/yard.constants'
import type { Make } from '../make'
import type { Purpose } from '../people'
import type { Body } from '../kit/body'
import { DEPTH, type Draft } from '../kit/draft'
import { drafted } from '../kit/drafted'
import { FROST } from '../kit/dress.constants'
import { bridge, child, eye, hoop, row } from '../parts/fittings'
import { curve, nosed, ribsOf } from '../kit/lines'
import { skinInk } from '../kit/marks'
import { berths, cargoOf, stow } from '../parts/loads'
import { arm, beam, cellWing, dish, longGun } from '../parts/rigging'
import { fins, stern } from '../parts/stern'
import { tank } from '../parts/vessels'
import { wheel, type Wheel } from '../parts/wheel'

const Y = -44
const X0 = SHIP_BOX.left + 18
const X1 = 1484

/* How her head is shaped: a ball, a bell that is open in front, a wedge, or a drum. */
const BOWS = {
  ball: { line: [[0, 0.8], [96, 1], [170, 0.94]], over: 92, blunt: 1 },
  bell: { line: [[0, 1.25], [44, 1.02], [120, 0.74], [180, 0.72]], over: 7, blunt: 1 },
  wedge: { line: [[0, 0.16], [120, 0.72], [196, 1.16]], over: 16, blunt: 1 },
  drum: { line: [[0, 0.9], [30, 1], [176, 1]], over: 26, blunt: 2 },
} as const

const HEADS = ['ball', 'bell', 'wedge', 'drum'] as const
/* The head a people gives this ship: each purpose has another, and each people begins with another. */
const headOf = (d: Draft, no: number): keyof typeof BOWS => HEADS[(d.folk.whole(11, 0, 3) + no) % 4]

/* How the wheels to live in stand: from where on, how wide, how large, and which have gardens. */
type Stand = readonly (readonly [x: number, wide: number, r: number, garden: boolean])[]
const STANDS: readonly Stand[] = [
  [[930, 92, 174, true], [1166, 92, 174, false]],
  [[868, 66, 154, false], [1036, 66, 176, true], [1204, 66, 154, false]],
  [[940, 212, 172, true]],
  [[846, 44, 174, false], [956, 44, 174, true], [1066, 44, 174, false], [1176, 44, 174, true]],
  [[850, 96, 176, true], [1040, 74, 132, false], [1190, 58, 94, false]],
  [[850, 58, 92, false], [986, 74, 132, false], [1142, 96, 176, true]],
]

/* A slim clad spine with a round head and a strong tail: all else turns about it. */
function spine(d: Draft, bow: keyof typeof BOWS, head: number, r: number, tail: number): Body {
  const { dress } = d
  const { line: at, over, blunt } = BOWS[bow]
  const line = (x: number): number => curve(...at.map(([u, f]) => [X0 + u, head * f] as const), [X0 + 250, r], [1290, r], [1380, tail], [X1, tail * 0.92])(x) * nosed(x, X0, over, blunt)
  const body = d.body({
    ribs: ribsOf(X0, X1, 47), top: (x) => Y - line(x), foot: (x) => Y + line(x), tiling: 'hoop', plate: 38, back: true,
    ink: skinInk(dress, { x0: X0, x1: X1, nose: 30, sign: { x: X0 + 88, y: Y - 26, px: 7 } }), ribbed: { bulge: 9, long: [-1.4, -0.6, 0.2, 1] },
  })
  for (const [x, k] of [[X0 + 196, 0.94], [1300, 1.02]] as const) {
    d.put(DEPTH.on, d.when(x), { x0: x, x1: x + 10, y0: Y - 90, y1: Y + 90 }, (p) => hoop(p, dress, x, Y, line(x) * k + 1))
  }
  stern(d, { x: X1, y: Y, r: tail * 0.86, at: 0.5, long: 106 })
  return body
}

const finish = (d: Draft): Make => drafted(d, { x0: X0 + 60, x1: X1 - 10, y: Y, half: 6 })
const of = (d: Draft, it: Partial<Wheel> & { x: number }): Wheel => ({ y: Y, r: 170, wide: 62, turn: 40, thick: 22, ink: d.dress.skin, belt: d.dress.dyes.mid, spokes: 3, ...it })

/* Two or three wheels, one behind another, to live in as if on the ground. */
function colony(d: Draft): Make {
  const { dress, dice, folk } = d
  const stand = folk.one(12, STANDS)
  const body = spine(d, headOf(d, 0), 88, folk.between(13, 28, 46), folk.between(14, 60, 96))
  const turn = dice.between(3, 30, 46)
  for (const [k, [x, wide, r, green]] of stand.entries()) {
    wheel(d, of(d, { x, wide, turn: turn * (r / 176), r, spokes: folk.whole(15, 2, 5), belt: green ? null : dress.dyes.mid }), [0.12 + k * 0.16, 0.44 + k * 0.15], green ? 'garden' : 'round')
  }
  eye(d, body, X0 + 56, Y - 8, 15)
  row(d, body, [X0 + 40, X0 + 190, Y + 52, 17])
  row(d, body, [1330, 1470, Y + 22, 17])
  d.put(DEPTH.on + 4, 0.7, { x0: 1390, x1: 1460, y0: 20, y1: 100 }, (p) => dish(p, 1420, Y + 60, 30, dress.second, -1), true)
  return finish(d)
}

/* How the freighters of a people follow one another: where the wheels for her folk stand, from where to where she bears, in how many holds, and how high these are over and under her spine. */
interface Laden { wheels: readonly (readonly [x: number, wide: number, r: number])[]; holds: readonly (readonly [number, number, number])[]; over: number; under: number }
const LADEN: readonly Laden[] = [
  { wheels: [[850, 60, 168]], holds: [[930, 1296, 2]], over: 160, under: 172 },
  { wheels: [[1040, 96, 172]], holds: [[782, 958, 1], [1128, 1296, 1]], over: 150, under: 166 },
  { wheels: [[1150, 40, 128], [1244, 40, 128]], holds: [[780, 1092, 3]], over: 0, under: 174 },
  { wheels: [[806, 26, 172], [1262, 26, 172]], holds: [[850, 1222, 2]], over: 138, under: 138 },
]

/* Wheels for its folk, and what it bears along the spine. */
function freighter(d: Draft): Make {
  const { dress, dice, folk } = d
  const no = dice.turn(4, folk.whole(5, 0, 3))
  const { wheels, holds, over, under } = LADEN[no]
  const body = spine(d, headOf(d, 1 + no), dice.between(1, 62, 84), 26, dice.between(2, 66, 88))
  const turn = dice.between(3, 24, 38)
  wheels.forEach(([x, wide, r], k) => wheel(d, of(d, { x, wide, r, turn: turn * (r / 170), spokes: folk.whole(15, 2, 5) }), [0.14 + k * 0.14, 0.5 + k * 0.08], wide > 30 ? 'round' : null))
  const load = cargoOf(d)
  holds.flatMap(([a, b, n]) => berths(a, b, n, 14)).forEach(([x0, x1], k) => {
    if (over > 0) {
      stow(d, load, { x0, x1, y0: Y - over, y1: Y - 24, at: 0.18 + k * 0.1, z: DEPTH.behind + 2 }, k)
    }
    stow(d, load, { x0, x1, y0: Y + 40, y1: Y + under, at: 0.22 + k * 0.1, z: DEPTH.on + 1, from: Y + 16 }, k + 1)
  })
  if (no === 3) {
    for (const y of [Y - 152, Y + 152]) {
      d.put(DEPTH.on + 2, 0.4, { x0: 806, x1: 1262, y0: y - 8, y1: y + 8 }, (p) => beam(p, [810, y, 1258, y], 12, dress.bone, 20))
    }
  }
  bridge(d, body, X0 + 62, Y - 22, 32)
  row(d, body, [X0 + 40, X0 + 170, Y + 42, 17])
  row(d, body, [1350, 1470, Y + 30, 17])
  fins(d, { x: 1360, root: 110, y: Y, half: 78, span: 90, when: 0.72 })
  return finish(d)
}

/* A thick wheel of armour stands before it, and a gun as long as the ship looks through. */
function warship(d: Draft): Make {
  const { dress, dice } = d
  const body = spine(d, headOf(d, 2), 66, 44, 82)
  const armour = { ink: dress.nature === 'ice' ? FROST : dress.skin, wide: 104, turn: 26, thick: 34, spokes: 4 }
  wheel(d, of(d, { x: 812, r: dice.between(2, 158, 172), ...armour }), [0.12, 0.46], null)
  wheel(d, of(d, { x: 1180, r: dice.between(3, 108, 134), ...armour, wide: 74, belt: null }), [0.3, 0.6], 'round')
  for (const [k, dy] of [-62, 62].entries()) {
    const y = Y + dy
    d.put(k === 0 ? DEPTH.behind + 6 : DEPTH.on + 5, 0.4 + k * 0.06, { x0: SHIP_BOX.left + 4, x1: 1330, y0: y - 18, y1: y + 18 }, (p) => {
      longGun(p, SHIP_BOX.left + 12, 1320, y, 12, dress.second, dress.dyes.mid)
      for (const x of [930, 1050, 1290]) {
        barIn(p, x, y, x, Y + dy * 0.4, 9, dress.bone[2])
      }
    })
  }
  bridge(d, body, X0 + 132, Y - 38, 30)
  row(d, body, [930, 1120, Y + 14, 22], 0.35)
  fins(d, { x: 1346, root: 124, y: Y, half: 80, span: 92, when: 0.72 })
  return finish(d)
}

/* Thin wheels in a row, and rails from one to the next: what it builds hangs in the middle of them. */
function builder(d: Draft): Make {
  const { dress, dice } = d
  const body = spine(d, headOf(d, 3), dice.between(7, 72, 86), 24, dice.between(8, 62, 78))
  const n = dice.whole(2, 4, 5)
  const [a, b] = [dice.whole(4, 800, 836), 1262]
  const [wide, r] = [dice.whole(5, 14, 30), dice.whole(6, 156, 173)]
  for (let k = 0; k < n; k++) {
    wheel(d, of(d, { x: a + (k * (b - a)) / (n - 1), wide, turn: 36, thick: 14, r, belt: null, spokes: k === 0 || k === n - 1 ? 3 : 0, ink: dress.second }), [0.1 + k * 0.09, 0.24 + k * 0.09], null)
  }
  for (const [k, v] of [-1.25, -0.42, 0.42, 1.25].entries()) {
    const [y, x] = [Y + Math.sin(v) * (r - 8), Math.cos(v) * 34]
    d.put(DEPTH.front + 2, 0.4 + k * 0.03, { x0: a, x1: b + 40, y0: y - 8, y1: y + 8 }, (p) => beam(p, [a + x, y, b + x, y], 11, dress.bone, 20))
  }
  child(d, [a + 66, b - 74, 40, 44], 0.52)
  for (const [k, x] of [a + 116, a + 250, b - 104].entries()) {
    d.put(DEPTH.on + 4, 0.46 + k * 0.06, { x0: x - 40, x1: x + 50, y0: Y, y1: 134 }, (p) => arm(p, [[x, 112], [x + 28, 92], [x + 6, 72]], dress.bone, dress.dyes.mid))
  }
  for (const [k, x] of [a + 40, a + 150, a + 262].entries()) {
    d.put(DEPTH.behind + 6, 0.3 + k * 0.05, { x0: x, x1: x + 96, y0: -170, y1: -80 }, (p) => (k === 1 ? tank(p, { x0: x, x1: x + 92, y: -122, r: 34 }, dress.second, dress.dyes.mid, dress.bone) : cellWing(p, x, -158, x + 92, -92, dress.bone, dress.nature === 'desert')))
  }
  eye(d, body, X0 + 54, Y - 6, 15)
  row(d, body, [X0 + 40, X0 + 180, Y + 46, 17])
  row(d, body, [1340, 1470, Y + 24, 17])
  return finish(d)
}

export const ring = (d: Draft, purpose: Purpose): Make => ({ warship, colony, freighter, builder })[purpose](d)
