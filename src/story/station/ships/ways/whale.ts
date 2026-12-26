import type { RGB } from '../../../base/math'
import { barIn } from '../../look/yard/clip'
import { SHIP_BOX } from '../../plans/yard.constants'
import type { Make } from '../make'
import type { Purpose } from '../people'
import { angleOf, type Body, type BodyPlan, type Bounds, type Cell } from '../kit/body'
import { DEPTH, type Draft } from '../kit/draft'
import { drafted } from '../kit/drafted'
import { bridge, child, eye, garden, hoop, over, row } from '../parts/fittings'
import { curve, nosed, ribsOf } from '../kit/lines'
import { skinInk } from '../kit/marks'
import { berths, cargoOf, stow, type Cargo } from '../parts/loads'
import { arm, beam, fin, sheet, turret } from '../parts/rigging'
import { stern } from '../parts/stern'
import { tank } from '../parts/vessels'

const Y = -44
const X0 = SHIP_BOX.left + 18
const TAIL = 1500
/* How long its tail is before the fluke, and how thick. */
const STOCK = { r: 32, y: -62 } as const

type Line = (x: number) => number
type Pt = readonly [number, number]

/* What beast a people's ships are like, as shares of the most, nose to tail: a whale, a shark, a turtle that bears its house, or a tadpole. */
type Shape = readonly (readonly [number, number])[]
interface Kind { colony: Shape; brow: readonly [number, number]; tail: readonly [number, number]; over: number; gardens: number; fin: number }
const KINDS: readonly Kind[] = [
  { colony: [[X0, 0.8], [780, 1], [1010, 0.9], [1250, 0.5]], brow: [0.8, 1], tail: [1, 0.7], over: 190, gardens: 4, fin: 150 },
  { colony: [[X0, 0.1], [690, 0.52], [880, 0.84], [1060, 0.8], [1260, 0.46]], brow: [0.34, 0.86], tail: [0.96, 0.62], over: 26, gardens: 3, fin: 220 },
  { colony: [[X0, 0.3], [700, 0.6], [930, 0.97], [1130, 0.94], [1290, 0.58]], brow: [0.5, 0.9], tail: [0.98, 0.92], over: 90, gardens: 4, fin: 100 },
  { colony: [[X0, 0.92], [700, 1], [850, 0.98], [1010, 0.62], [1180, 0.36]], brow: [0.98, 1], tail: [0.84, 0.4], over: 230, gardens: 2, fin: 120 },
]
const kindOf = (d: Draft): Kind => d.folk.one(11, KINDS)

/* A great soft body with a high brow and a slim tail; its fluke steers it, and it is clad in scales. */
interface Beast { mid: Line; r: Line; foot?: Line; mouth: Line | null; to: number; sign: { x: number; y: number; px: number } }

/* Its pale throat in long pleats, and the line of its mouth. */
function throat(d: Draft, { mouth, to }: Beast): { ink: (at: Cell) => RGB | null; relief: (at: Cell) => readonly [number, number] } {
  const { dress: { skin, dyes } } = d
  const pale = (x: number, v: number): boolean => v > 0.34 + Math.max(0, (x - to + 260) / 260) * 0.7
  /* Asked for cell by cell, down one column after another. */
  let [last, m] = [NaN, 0]
  const pleat = (v: number): number => (angleOf(v) * 14 + 20) % 1
  return {
    ink: ({ x, y, v }) => {
      if (x !== last) {
        last = x
        m = mouth !== null && x < to - 300 ? mouth(x) : -999
      }
      return Math.abs(y - m) < 2.6 ? dyes.deep : y < m || !pale(x, v) ? null : skin[pleat(v) < 0.16 ? 1 : 3]
    },
    relief: ({ x, v }) => (pale(x, v) ? [0, (pleat(v) - 0.58) * 0.9] : [0, 0]),
  }
}

function beast(d: Draft, it: Beast, plan: Partial<BodyPlan> = {}): Body {
  const { dress } = d
  const { ink, relief } = throat(d, it)
  return d.body({
    ribs: ribsOf(X0, TAIL, 47), top: (x) => Math.max(SHIP_BOX.top + 2, it.mid(x) - it.r(x)), foot: it.foot ?? ((x) => it.mid(x) + it.r(x)), tiling: 'scale', plate: 40, back: true,
    ink: over(ink, skinInk(dress, { x0: X0, x1: TAIL, sign: it.sign })), relief, ribbed: { bulge: 18, long: [-1.4, -0.9, -0.3, 0.3, 0.9, 1.3] }, ...plan,
  })
}

/* The fluke, the fin on its back and the one at its side. */
function limbs(d: Draft, { mid, r }: Beast, at: { back: number; side: number; far: number }): void {
  const { dress: { second, dyes }, folk } = d
  for (const up of [-1, 1] as const) {
    const y = STOCK.y + up * STOCK.r * 0.5
    const tip = up === -1 ? folk.whole(60, 112, 143) : folk.whole(61, 128, 178)
    const pts: Pt[] = [[1384, y], [1478, y], [1524, y + up * tip * 0.55], [1584, y + up * tip], [1530, y + up * tip * 0.93], [1462, y + up * tip * 0.62], [1410, y + up * tip * 0.24]]
    d.put(DEPTH.behind + 2, 0.66, { x0: 1384, x1: 1584, y0: Math.min(y, y + up * tip), y1: Math.max(y, y + up * tip) }, (p) => fin(p, pts, second, dyes.mid, y + up * tip * 0.72), true)
  }
  const top = mid(at.back + 40) - r(at.back + 40)
  const high = Math.min(64, top + 218)
  if (high > 18) {
    d.put(DEPTH.behind + 3, 0.7, { x0: at.back, x1: at.back + 150, y0: top - high, y1: top + 26 }, (p) => fin(p, [[at.back, top + 24], [at.back + 120, top + 24], [at.back + 128, top - high], [at.back + 84, top - high * 0.8]], second, dyes.mid, top - high * 0.5))
  }
  const foot = mid(at.side) + r(at.side) * 0.62
  d.put(DEPTH.on + 3, 0.74, { x0: at.side - 10, x1: at.side + at.far + 60, y0: foot - 20, y1: foot + 100 }, (p) => {
    const down = Math.min(134, foot + 78)
    sheet(p, [[at.side, foot], [at.side + 74, foot - 12], [at.side + at.far * 0.8, foot + 26], [at.side + at.far + 50, down], [at.side + at.far * 0.7, down - 14], [at.side + 24, foot + 24]], (x, y, edge) => (edge < 2 ? second[3] : x > at.side + at.far * 0.86 ? dyes.mid : (x + y) % 23 === 0 ? second[0] : second[2]), [0.1, 0.25, 0.85])
  }, true)
}

const end = (d: Draft): void => stern(d, { x: TAIL - 6, y: STOCK.y, r: 46, at: 0.5, long: 78 })
const finish = (d: Draft): Make => drafted(d, { x0: X0 + 80, x1: TAIL - 10, y: Y, half: 8 })

function colony(d: Draft): Make {
  const { dice, dress } = d
  const r = dice.between(1, 160, 172)
  const kind = kindOf(d)
  const n = Math.min(kind.gardens, dice.whole(4, 3, 4))
  const shape = curve(...kind.colony.map(([x, f]) => [x, f * r] as const), [1400, STOCK.r + 6], [TAIL, STOCK.r])
  const it: Beast = {
    r: (x) => shape(x) * nosed(x, X0, kind.over, 1.1),
    mid: curve([X0, -30], [800, -44], [1200, -58], [TAIL, STOCK.y]), mouth: curve([X0, 0], [660, 16], [780, 44], [880, 34]), to: 1180, sign: { x: 790 + n * 88, y: -104, px: 7 },
  }
  const body = beast(d, it)
  for (let k = 0; k < n; k++) {
    const x = 800 + k * 88
    garden(d, body, x, -96 + Math.round(k * k * 1.6), 36 - k * 3, 30 - k * 3)
  }
  row(d, body, [770, 1240, -28, 18])
  row(d, body, [792, 1200, -8, 18])
  eye(d, body, 690, -14, 14)
  for (const [k, x] of [850, 990, 1120].entries()) {
    d.put(DEPTH.within, 0.16 + k * 0.1, { x0: x, x1: x + 110, y0: -140, y1: 40 }, (p) => tank(p, { x0: x, x1: x + 110, y: Y, r: 70 - k * 12 }, dress.second, dress.dyes.mid, dress.bone))
  }
  limbs(d, it, { back: 1220, side: 850, far: kind.fin })
  end(d)
  return finish(d)
}

/* How the freighters of a people follow one another. */
const LADEN: readonly ((d: Draft, load: Cargo) => Beast)[] = [agape, flank, slung, belly]

/* The line of a freighter's back and sides, `deep` as thick as the people's own beast allows. */
function bulk(d: Draft, deep: number, x1 = 1390): Line {
  const { brow, tail } = kindOf(d)
  const line = curve([X0, deep * 0.92 * brow[0]], [740, deep * 0.98 * brow[1]], [1000, deep * Math.min(1, tail[0] + 0.1)], [1200, deep * tail[1]], [x1, STOCK.r + 8], [TAIL, STOCK.r])
  return (x) => line(x) * nosed(x, X0, 150, 1.2)
}

/* Dark ribs and walls behind an opening. */
function hollow(d: Draft, { x0, y0, x1, y1 }: Bounds): void {
  d.put(DEPTH.within - 1, 0.12, { x0, y0, x1, y1 }, (p) => sheet(p, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], (x, y) => d.dress.shade[(x + 700) % 44 < 4 || (y + 400) % 40 < 3 ? 2 : 0], [0, 0, 1]))
}

/* It opens its mouth and is laden through it. */
function agape(d: Draft, load: Cargo): Beast {
  const { dress, dice } = d
  const upper = bulk(d, dice.between(1, 158, 170))
  const mid = curve([X0, -34], [800, -44], [1200, -56], [TAIL, STOCK.y])
  const it: Beast = { r: upper, mid, mouth: null, to: 1260, sign: { x: 986, y: -112, px: 10 } }
  const lip = curve([X0, -34], [610, -16], [830, -10], [872, 20], [900, 90], [930, mid(930) + upper(930)])
  const body = beast(d, it, { foot: (x) => Math.min(mid(x) + upper(x), lip(x) + (x > 930 ? 900 : 0)) })
  const jaw = d.body({
    ribs: ribsOf(598, 912, 45), top: curve([598, 80], [760, 76], [860, 62], [912, 30]), foot: curve([598, 98], [700, 122], [800, 130], [912, 124]), tiling: 'scale', plate: 30,
    ink: over(({ x, v }) => (v < -0.75 || x < 624 ? dress.dyes.mid : null), skinInk(dress, { x0: X0, x1: TAIL, plain: true, tone: dress.skin })), ribbed: { bulge: 6, long: [0] },
  })
  hollow(d, { x0: 700, x1: 930, y0: -30, y1: 90 })
  stow(d, load, { x0: 676, x1: 890, y0: 2, y1: 76, at: 0.2, z: DEPTH.within }, 0)
  for (const x of [700, 770, 840]) {
    d.light(0.6, 'long', x, -4, 16, 2)
  }
  eye(d, body, 690, -92, 15)
  row(d, body, [960, 1200, 30, 19])
  row(d, body, [960, 1180, 50, 19])
  row(d, jaw, [690, 850, 104, 22])
  return it
}

/* Its flank stands open between its ribs, and the load lies within. */
function flank(d: Draft, load: Cargo): Beast {
  const { dice } = d
  const r = bulk(d, dice.between(1, 150, 172))
  const mid = curve([X0, -34], [800, -46], [1200, -58], [TAIL, STOCK.y])
  const [from, to] = [dice.one(2, [5, 6]), dice.one(3, [12, 14])]
  const [x0, x1] = [X0 + from * 47 + 6, X0 + to * 47 - 4]
  const it: Beast = { r, mid, mouth: curve([X0, 10], [660, 30], [760, 58], [860, 50]), to: 900, sign: { x: x1 + 26, y: -92, px: 6 } }
  const body = beast(d, it, { open: (bay, k) => bay >= from && bay < to && k > 0 && k < 5, relief: undefined })
  hollow(d, { x0, x1, y0: -134, y1: 62 })
  const n = dice.whole(4, 1, 3)
  berths(x0, x1, n, 8).forEach(([a, b], k) => stow(d, load, { x0: a, x1: b, y0: Math.max(-128, mid(b) - r(b) + 34), y1: Math.min(56, mid(b) + r(b) - 20), at: 0.14 + k * 0.08, z: DEPTH.within }, k))
  for (const x of [x0 + 40, (x0 + x1) / 2, x1 - 40]) {
    d.light(0.62, 'long', Math.round(x), -126 + Math.round(Math.max(0, (x - 1000) * 0.12)), 18, 2)
  }
  eye(d, body, 676, -44, 16)
  row(d, body, [700, x0 - 14, -10, 18])
  return it
}

/* A slim one that swims with its load in a cradle under it, held by strong hoops. */
function slung(d: Draft, load: Cargo): Beast {
  const { dice, dress } = d
  const deep = dice.between(1, 92, 106)
  const r = bulk(d, deep)
  const mid = curve([X0, -84], [760, -110], [1180, -100], [TAIL, STOCK.y])
  const it: Beast = { r, mid, mouth: curve([X0, -62], [660, -52], [740, -34], [840, -46]), to: 960, sign: { x: 1000, y: -136, px: 7 } }
  const body = beast(d, it)
  const [x0, x1, n] = [dice.whole(2, 690, 740), dice.whole(3, 1160, 1240), dice.whole(4, 1, 3)]
  const top = Math.round(mid(960) + r(960)) - 26
  berths(x0, x1, n, 26).forEach(([a, b], k) => stow(d, load, { x0: a, x1: b, y0: top, y1: 116, at: 0.16 + k * 0.1, z: DEPTH.behind + 6 }, k))
  d.put(DEPTH.within, 0.12, { x0: x0 - 30, x1: x1 + 30, y0: 112, y1: 134 }, (p) => beam(p, [x0 - 24, 124, x1 + 24, 124], 16, dress.bone))
  for (const x of [x0 - 16, x0 + (x1 - x0) * 0.33, x0 + (x1 - x0) * 0.67, x1 + 10]) {
    const [at, half] = [mid(x), r(x)]
    d.put(DEPTH.on + 2, d.when(x), { x0: x - 2, x1: x + 14, y0: at - half - 3, y1: 122 }, (p) => {
      hoop(p, dress, x, at, half, 11)
      barIn(p, x + 5, at + half - 2, x + 5, 122, 7, dress.second[2])
    })
  }
  eye(d, body, 676, -104, 14)
  row(d, body, [770, 990, -92, 18])
  row(d, body, [1040, 1230, -84, 18])
  return it
}

/* Its belly is cut out, and what it bears is set in from below. */
function belly(d: Draft, load: Cargo): Beast {
  const { dice, dress } = d
  const r = bulk(d, dice.between(1, 160, 172))
  const mid = curve([X0, -36], [760, -44], [1300, -56], [TAIL, STOCK.y])
  const [a, b] = [dice.whole(2, 800, 880), dice.whole(3, 1150, 1230)]
  const arch = curve([a - 40, 134], [a + 6, -40], [a + 60, -84], [b - 60, -84], [b - 6, -40], [b + 40, 134])
  const it: Beast = { r, mid, mouth: curve([X0, 6], [660, 26], [740, 50], [1000, 50]), to: 1000, sign: { x: 640, y: -112, px: 8 } }
  const body = beast(d, it, { foot: (x) => Math.min(mid(x) + r(x), x < a - 40 || x > b + 40 ? 900 : arch(x)) })
  berths(a + 10, b - 10, dice.whole(4, 1, 2), 12).forEach(([x0, x1], k) => stow(d, load, { x0, x1, y0: -88, y1: 100, at: 0.16 + k * 0.12, z: DEPTH.within + 1 }, k))
  d.put(DEPTH.within, 0.3, { x0: a - 40, x1: b + 40, y0: 96, y1: 128 }, (p) => beam(p, [a - 30, 112, b + 30, 112], 22, dress.bone))
  eye(d, body, 668, -30, 15)
  row(d, body, [760, 1180, -112, 20])
  return it
}

/* A beast that bears, each in another way than the last. */
function freighter(d: Draft): Make {
  const { dice, folk } = d
  const it = LADEN[dice.turn(4, folk.whole(5, 0, 3))](d, cargoOf(d))
  limbs(d, it, { back: dice.whole(6, 1150, 1250), side: it.to > 1200 ? 980 : dice.whole(7, 1190, 1220), far: kindOf(d).fin * 0.7 })
  end(d)
  return finish(d)
}

/* A brow like a hammer, thick slabs, and guns at its side. */
function warship(d: Draft): Make {
  const { dress, dice } = d
  const r = dice.between(1, 128, 142)
  const { brow, tail, fin: far } = kindOf(d)
  const it: Beast = {
    r: (x) => curve([X0, r * (0.4 + brow[0] * 0.64)], [900, r * (0.4 + brow[1] * 0.6)], [1120, r * (0.3 + tail[1] * 0.66)], [1340, STOCK.r + 14], [TAIL, STOCK.r])(x) * nosed(x, X0, 46, 1.6),
    mid: curve([X0, -58], [900, -60], [1200, -62], [TAIL, STOCK.y]), mouth: null, to: 900, sign: { x: 940, y: -112, px: 8 },
  }
  const body = beast(d, it, { tiling: 'slab', facets: 6, plate: 46, relief: undefined, ink: skinInk(dress, { x0: X0, x1: TAIL, nose: 52, sign: it.sign }) })
  const jaw = d.body({ ribs: ribsOf(620, 1010, 48), top: curve([620, 88], [900, 74], [1010, 40]), foot: curve([620, 104], [900, 116], [1010, 86]), tiling: 'slab', plate: 26, facets: 3, ink: skinInk(dress, { x0: 620, x1: 1010, plain: true, tone: dress.second, nose: 22 }), ribbed: { bulge: 4, long: [0] } })
  for (const [k, y] of [-108, -66, -24].entries()) {
    d.put(DEPTH.behind + 8, 0.52, { x0: SHIP_BOX.left, x1: X0 + 60, y0: y - 9, y1: y + 9 }, (p) => {
      barIn(p, SHIP_BOX.left + 2, y, X0 + 50, y, 13 - (k % 2) * 3, dress.second[1])
      barIn(p, SHIP_BOX.left + 2, y, SHIP_BOX.left + 9, y, 17 - (k % 2) * 3, dress.second[3])
    })
  }
  for (const [x, y, k] of [[740, -18, 18], [860, -18, 18], [1080, -30, 14], [1180, -36, 12]] as const) {
    d.put(DEPTH.on + 2, d.when(x), { x0: x - 64, x1: x + 24, y0: y - 24, y1: y + 24 }, (p) => turret(p, x, y, k, -1, dress.second, dress.dyes.mid))
  }
  bridge(d, body, 700, -104, 36)
  row(d, body, [960, 1210, -26 + 40, 20], 0.4)
  row(d, jaw, [690, 960, 94, 27], 0.3)
  limbs(d, it, { back: 1130, side: 1010, far: far * 0.86 })
  end(d)
  return finish(d)
}

/* Head and tail under one long back; what it builds hangs between them. */
function builder(d: Draft): Make {
  const { dress, dice } = d
  const r = dice.between(1, 156, 168)
  const mid = curve([X0, -36], [760, -44], [1300, -56], [TAIL, STOCK.y])
  const { brow, tail, fin: far } = kindOf(d)
  const half: Line = (x) => curve([X0, r * brow[0]], [760, r * brow[1]], [1100, r * 0.98], [1290, r * (0.3 + tail[1] * 0.52)], [1410, STOCK.r + 8], [TAIL, STOCK.r])(x) * nosed(x, X0, 180, 1.1)
  const [a, b] = [842, 1196]
  const arch = curve([a - 40, 134], [a + 20, -60], [a + 90, -108], [b - 90, -108], [b - 10, -60], [b + 40, 134])
  const it: Beast = { r: half, mid, mouth: curve([X0, 6], [660, 26], [740, 50], [1000, 50]), to: 1040, sign: { x: 640, y: -112, px: 8 } }
  const body = beast(d, it, { foot: (x) => Math.min(mid(x) + half(x), x < a - 40 || x > b + 40 ? 900 : arch(x)) })
  child(d, [a + 34, b - 34, 26, 48])
  d.put(DEPTH.within, 0.3, { x0: a - 50, x1: b + 50, y0: 84, y1: 122 }, (p) => {
    beam(p, [a - 40, 102, b + 50, 102], 26, dress.bone)
  })
  for (const [k, x] of [a + 96, (a + b) / 2 + 20, b - 84].entries()) {
    d.put(DEPTH.within + 8, 0.46 + k * 0.07, { x0: x - 40, x1: x + 50, y0: -120, y1: 0 }, (p) => arm(p, [[x, -112], [x + (k === 1 ? 30 : -26), -66], [x + (k === 1 ? 4 : 0), -26]], dress.bone, dress.dyes.mid))
  }
  for (const x of [a + 120, b - 120]) {
    d.put(DEPTH.within + 2, 0.34, { x0: x - 6, x1: x + 6, y0: 60, y1: 100 }, (p) => barIn(p, x, 66, x, 92, 9, dress.bone[2]))
  }
  eye(d, body, 716, 2, 14)
  row(d, body, [890, 1160, -132, 19])
  row(d, body, [1240, 1340, -40, 19])
  row(d, body, [1240, 1320, -20, 19])
  for (const x of [a + 60, (a + b) / 2 - 40, b - 120]) {
    d.light(0.62, 'long', x, -96, 14, 2)
  }
  limbs(d, it, { back: 1250, side: 690, far: far * 0.74 })
  end(d)
  return finish(d)
}

export const whale = (d: Draft, purpose: Purpose): Make => ({ warship, colony, freighter, builder })[purpose](d)
