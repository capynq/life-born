import type { RGB } from '../../../base/math'
import { barIn } from '../../look/yard/clip'
import { SHIP_BOX } from '../../plans/yard.constants'
import type { Make } from '../make'
import type { Purpose } from '../people'
import type { Body, Cell } from '../kit/body'
import { DEPTH, type Draft, type SignAt } from '../kit/draft'
import { drafted } from '../kit/drafted'
import { FROST } from '../kit/dress.constants'
import { child, eye, garden, over } from '../parts/fittings'
import { ribsOf } from '../kit/lines'
import { skinInk } from '../kit/marks'
import { cargoOf, stow } from '../parts/loads'
import { arm, beam, dish } from '../parts/rigging'
import { stern } from '../parts/stern'
import { tank } from '../parts/vessels'

const Y = -44
const X1 = 1484
/* So steep the side of a disc is, in cells of height for one along her. */
const SIDE = 4
/* Two discs so near each other stand on a neck, not so far under the smaller one that he could not see over it. */
const NECK = { near: 50, deep: 28 } as const
/* Two ribs to a disc. */
const BY = 48

interface Disc { x0: number; x1: number; r: number }

/* How thick she is where discs of so many sizes stand on a mast. */
const stack = (discs: readonly Disc[], mast: number) => (x: number): number => {
  let r = mast
  for (const { x0, x1, r: R } of discs) {
    const out = x < x0 ? x0 - x : x >= x1 ? x - x1 + 1 : 0
    const rim = out > 0 ? 0 : Math.max(0, 7 - Math.min(x - x0, x1 - 1 - x))
    r = Math.max(r, R - out * SIDE - 9 - (out > 0 ? 0 : rim * rim * 0.18 - 9))
  }
  const k = discs.findIndex(({ x1 }, n) => n < discs.length - 1 && x >= x1 && x < discs[n + 1].x0)
  if (k >= 0 && discs[k + 1].x0 - discs[k].x1 < NECK.near) {
    r = Math.max(r, Math.min(discs[k].r, discs[k + 1].r) - NECK.deep)
  }
  return r
}

/* How a people's discs are laid out, bow to stern: how many more or fewer than most, how far apart, and how large each is. */
interface Stack { more: number; gap: number; size: (t: number, k: number) => number }
const STACKS: readonly Stack[] = [
  { more: 0, gap: 30, size: (t) => 0.71 + 0.29 * Math.sin(t * Math.PI) },
  { more: -3, gap: 44, size: (_, k) => (k % 2 === 0 ? 1 : 0.76) },
  { more: 3, gap: 24, size: (t) => 1 - 0.46 * t },
  { more: 0, gap: 34, size: (t) => 1 - 0.46 * Math.sin(t * Math.PI) },
  { more: 2, gap: 22, size: (t) => 0.54 + 0.46 * t },
]
const stackOf = (d: Draft): Stack => d.folk.one(2, STACKS)

/* The shield at her bow: a shallow bowl that everything else hides behind. */
function shield(d: Draft, x: number, y: number, r: number): void {
  const { dress } = d
  const deep = 46
  const face = skinInk(dress, { x0: x, x1: x + deep, tone: dress.nature === 'ice' ? FROST : dress.skin, plain: true, nose: 9 })
  d.body({
    ribs: [x, x + 23, x + deep], top: (at) => y - r * Math.sqrt(Math.max(0, 1 - (1 - (at - x + 1) / deep) ** 2)), foot: (at) => y + r * Math.sqrt(Math.max(0, 1 - (1 - (at - x + 1) / deep) ** 2)), tiling: 'hex', plate: 38,
    ink: (at) => (at.x > x + deep - 7 ? dress.second[at.x > x + deep - 3 ? 1 : 3] : face(at)), relief: ({ v, x: at }) => [at > x + deep - 7 ? 0.5 : -0.3 + ((at - x) / deep) * 0.4, v * 0.8, 0.6], ribbed: { bulge: 3, long: [-0.9, 0, 0.9] },
  }, 2)
  for (const v of [-0.62, 0.62]) {
    d.put(DEPTH.within, 0.1, { x0: x + 20, x1: x + 150, y0: y - r, y1: y + r }, (p) => beam(p, [x + deep - 4, y + v * r, x + 136, y + v * r * 0.4], 12, dress.bone, 20))
  }
}

/* One disc behind another: each has its colour, and the mast is dark between them. */
function drums(d: Draft, discs: readonly Disc[], { mast, y, from, sign }: { mast: number; y: number; from: number; sign: SignAt }, ink?: (at: Cell) => RGB | null): Body {
  const { dress } = d
  const line = stack(discs, mast)
  const base = skinInk(dress, { x0: from, x1: X1, plain: true, sign })
  const which = (x: number): number => discs.findIndex((k) => x >= k.x0 && x < k.x1)
  return d.body({
    ribs: ribsOf(from, X1, BY), top: (x) => y - line(x), foot: (x) => y + line(x), tiling: 'hoop', plate: 36, back: true,
    ink: over(ink ?? ((): null => null), (at) => {
      const n = which(at.x)
      if (n < 0) {
        return dress.shade[(at.y + 400) % 12 < 2 ? 2 : 1]
      }
      const { x0, x1 } = discs[n]
      return at.x - x0 < 5 || x1 - at.x < 6 ? dress.second[3] : (n + dress.mark) % 4 === 1 && at.x > x0 + 8 && at.x < x0 + 20 ? dress.dyes.mid : base(at)
    }), ribbed: { bulge: 14, long: [-1.45, -0.5, 0.5, 1.45] },
  })
}

/* A column of windows: a deck of folk who live round the mast. */
function decks(d: Draft, body: Body, { x0, x1, r }: Disc, y: number, by: number): void {
  for (let x = x0 + 13; x < x1 - 8; x += 15) {
    for (let v = -r * 0.6; v < r * 0.8; v += by) {
      if (d.dice.at(500 + x * 3 + Math.round(v)) > 0.3) {
        d.window(body, 'round', x, Math.round(y + v), 4, 4)
      }
    }
  }
}

function colony(d: Draft): Make {
  const { dress, dice } = d
  const { more, gap, size } = stackOf(d)
  const n = dice.whole(1, 6, 7) + more
  const by = 760 / n
  const discs = Array.from({ length: n }, (_, k): Disc => {
    const r = 172 * size(k / (n - 1), k) * dice.between(30 + k, 0.88, 1)
    return { x0: Math.round(636 + k * by), x1: Math.round(636 + (k + 1) * by - gap), r }
  })
  const all = [...discs, { x0: 1416, x1: X1, r: 78 }]
  const body = drums(d, all, { mast: 52, y: Y, from: discs[0].x0, sign: { x: discs[2].x0 + 9, y: Y - 38, px: 7 } })
  shield(d, SHIP_BOX.left + 4, Y, 170)
  discs.forEach((it, k) => {
    if (k % 3 === 1) {
      const wide = it.x1 - it.x0
      const across = wide > 130 ? 2 : 1
      const w = wide / across / 2 - 12
      for (const f of [-0.52, 0, 0.52]) {
        for (let q = 0; q < across; q++) {
          garden(d, body, Math.round(it.x0 + ((q + 0.5) * wide) / across), Math.round(Y + f * it.r), Math.round(w), Math.round(Math.min(w * 0.56, it.r * 0.2)))
        }
      }
    } else if (k !== 2) {
      decks(d, body, it, Y, 21)
    }
  })
  stern(d, { x: X1, y: Y, r: 76, at: 0.5, long: 104, flat: dress.fin === 2 })
  return drafted(d, { x0: discs[0].x0 + 24, x1: X1 - 10, y: Y, half: 8 })
}

/* How the freighters of a people follow one another: how long the gaps between her discs are, against each other, how thick the discs and the mast are, and whether she bears under the mast, all about it, or by turns under and over it. */
interface Laden { gaps: readonly number[]; thick: number; mast: number; lie: 'under' | 'about' | 'turns' }
const LADEN: readonly Laden[] = [
  { gaps: [1, 1, 1], thick: 54, mast: 58, lie: 'under' }, { gaps: [1, 1], thick: 40, mast: 34, lie: 'about' },
  { gaps: [0.13, 0.13, 1.6], thick: 46, mast: 52, lie: 'under' }, { gaps: [1, 1.5, 1, 0.7], thick: 30, mast: 40, lie: 'turns' },
]

/* Her first disc begins with her: before it he would stand as in a pit. */
const BOW = 612

/* Great discs far apart, and freight about the mast between them. */
function freighter(d: Draft): Make {
  const { dice, folk } = d
  const no = dice.turn(4, folk.whole(5, 0, 3))
  const { gaps, thick, mast, lie } = LADEN[no]
  const order = dice.yes(6) ? gaps : [...gaps].reverse()
  const n = order.length
  const long = 1388 - BOW - n * thick
  const sum = order.reduce((a, b) => a + b, 0)
  const size = STACKS[dice.turn(STACKS.length, folk.whole(2, 0, 4))].size
  let x = BOW
  const discs = [...order, 0].map((gap, k): Disc => {
    const it = { x0: Math.round(x), x1: k === n ? X1 : Math.round(x + thick), r: k === n ? 96 : 100 + (72 * (size(k / n, k) - 0.54)) / 0.46 }
    x += thick + (gap / sum) * long
    return it
  })
  const body = drums(d, discs, { mast, y: Y, from: BOW, sign: { x: X1 - 82, y: Y - 34, px: 7 } })
  shield(d, SHIP_BOX.left + 4, Y, Math.max(120, discs[0].r))
  const load = cargoOf(d)
  discs.slice(1).forEach((it, k) => {
    const [x0, x1, at] = [discs[k].x1 + 10, it.x0 - 10, 0.18 + k * 0.1]
    if (x1 - x0 < 60) {
      return
    }
    if (lie === 'about') {
      stow(d, load, { x0, x1, y0: Y - 168, y1: Y - mast + 8, at, z: DEPTH.behind + 3 }, k)
      stow(d, load, { x0, x1, y0: Y + mast - 8, y1: Y + 170, at: at + 0.02, z: DEPTH.behind + 3 }, k)
      return
    }
    const up = lie === 'turns' && k % 2 === 1
    stow(d, load, { x0, x1, y0: Y - 156, y1: Y - mast + 10, at, z: DEPTH.behind + 3, far: !up }, k)
    if (!up) {
      stow(d, load, { x0, x1, y0: Y + 20, y1: Y + 172, at: at + 0.02, z: DEPTH.on + 2 }, k)
    }
  })
  for (const it of discs.slice(0, -1)) {
    if (thick > 34) {
      decks(d, body, it, Y, 24)
    }
  }
  stern(d, { x: X1, y: Y, r: 90, at: 0.5, long: 104 })
  return drafted(d, { x0: 630, x1: X1 - 10, y: Y, half: 8 })
}

/* Disc behind disc, each wider than the one before it, with guns that look out over it. */
function warship(d: Draft): Make {
  const { dress, dice } = d
  const { more, gap } = stackOf(d)
  const n = dice.whole(1, 5, 6) + Math.max(-2, Math.min(2, more))
  const by = 690 / n
  const swell = d.folk.one(3, [0.85, 2.4, 0.4])
  const most = dice.between(2, 150, 168)
  const discs = Array.from({ length: n }, (_, k): Disc => ({ x0: Math.round(648 + k * by), x1: Math.round(648 + (k + 1) * by - gap), r: 62 + ((most - 62) * (k / (n - 1)) ** swell) }))
  const x0 = SHIP_BOX.left + 22
  const body = drums(d, [{ x0, x1: 624, r: 44 }, ...discs, { x0: 1376, x1: X1, r: 92 }], { mast: 40, y: Y, from: x0, sign: { x: 1390, y: Y - 40, px: 8 } }, ({ x }) => (x < x0 + 30 ? dress.dyes.mid : null))
  discs.forEach((it, k) => {
    const x = it.x0 + 4
    const long = 74 + k * 7
    const rows = k === 0 ? [] : k < 3 ? [0.62] : [0.5, 0.8]
    for (const f of rows) {
      for (const up of [-1, 1] as const) {
        const y = Math.round(Y + up * f * it.r)
        const inner = Math.abs(y - Y) < discs[k - 1].r
        if (up === -1 && !inner) {
          continue
        }
        d.put(DEPTH.on + 3, d.when(x), { x0: x - long, x1: x + 20, y0: y - 12, y1: y + 12 }, (p) => {
          barIn(p, x - long, y, x + 8, y, 7, dress.second[1])
          barIn(p, x - long, y, x - long + 9, y, 11, dress.second[3])
          barIn(p, x - 6, y, x + 16, y, 19, dress.bone[1])
          barIn(p, x - 2, y, x + 12, y, 9, dress.dyes.mid)
        })
      }
    }
    if (k % 2 === 1) {
      decks(d, body, { ...it, r: it.r * 0.8 }, Y, 28)
    }
  })
  eye(d, body, x0 + 34, Y - 4, 12)
  stern(d, { x: X1, y: Y, r: 88, at: 0.5, long: 108 })
  return drafted(d, { x0: x0 + 40, x1: X1 - 10, y: Y, half: 8 })
}

/* Workshops on a mast, each as large as its work; under them hangs what they make. */
function builder(d: Draft): Make {
  const { dress, dice } = d
  const mast = -116
  const from = SHIP_BOX.left + 26
  const discs: Disc[] = []
  for (let x = from + 12, k = 0; x < 1330; k++) {
    const wide = dice.whole(20 + k, 44, 104)
    discs.push({ x0: x, x1: x + wide, r: dice.between(40 + k, 62, 96) })
    x += wide + 34
  }
  const last = { x0: 1376, x1: X1, r: 90 }
  const body = drums(d, [...discs.filter((k) => k.x1 < 1350), last], { mast: 48, y: mast, from, sign: { x: 1390, y: mast - 38, px: 8 } })
  child(d, [664, 1010, 62, 58], 0.5)
  discs.filter((k) => k.x1 < 1350).forEach((it, k) => {
    const x = (it.x0 + it.x1) / 2
    decks(d, body, it, mast, 22)
    if (x > 680 && x < 1010) {
      d.put(DEPTH.within + 8, 0.42 + k * 0.03, { x0: x - 60, x1: x + 60, y0: mast + it.r - 10, y1: 30 }, (p) => arm(p, [[x, mast + it.r - 4], [x + (k % 2 === 0 ? 34 : -34), mast + it.r + 28], [x + (k % 2 === 0 ? 10 : -10), 8]], dress.bone, dress.dyes.mid))
    } else if (x >= 1010) {
      d.put(DEPTH.within + 3, 0.3 + k * 0.03, { x0: it.x0, x1: it.x1, y0: mast + it.r - 8, y1: 134 }, (p) => {
        barIn(p, x, mast + it.r - 8, x, 60, 9, dress.bone[2])
        tank(p, { x0: it.x0 - 8, x1: it.x1 + 8, y: 56, r: 40 }, k % 2 === 0 ? dress.second : dress.skin, dress.dyes.mid, dress.bone)
      })
    }
  })
  d.put(DEPTH.within, 0.3, { x0: 620, x1: 1420, y0: 110, y1: 134 }, (p) => beam(p, [628, 122, 1400, 122], 18, dress.bone))
  for (const x of [630, 1040, 1396]) {
    d.put(DEPTH.within - 1, 0.28, { x0: x - 8, x1: x + 8, y0: mast, y1: 126 }, (p) => beam(p, [x, mast + 30, x, 124], 14, dress.bone, 20))
  }
  d.put(DEPTH.on + 3, 0.72, { x0: 1410, x1: 1480, y0: -30, y1: 60 }, (p) => dish(p, 1446, mast + 86, 28, dress.second, -1), true)
  stern(d, { x: X1, y: mast + 8, r: 80, at: 0.5, long: 100 })
  return drafted(d, { x0: from + 50, x1: X1 - 10, y: mast, half: 8 })
}

export const discs = (d: Draft, purpose: Purpose): Make => ({ warship, colony, freighter, builder })[purpose](d)
