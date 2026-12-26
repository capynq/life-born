import { barIn } from '../../look/yard/clip'
import { SHIP_BOX } from '../../plans/yard.constants'
import { BODY } from '../../../../render/ships/ships.constants'
import type { Make } from '../make'
import type { Purpose } from '../people'
import type { Body } from '../kit/body'
import { DEPTH, type Draft } from '../kit/draft'
import { drafted } from '../kit/drafted'
import { COPPER, GOLD } from '../kit/dress.constants'
import { bridge, child, garden, hoop, row } from '../parts/fittings'
import { curve, nosed, ribsOf } from '../kit/lines'
import { skinInk } from '../kit/marks'
import { berths, cargoOf, stow } from '../parts/loads'
import { arm, barrels, beam, glass, longGun } from '../parts/rigging'
import { stern } from '../parts/stern'
import { crate, tank, tower } from '../parts/vessels'

const Y = -44
const X0 = SHIP_BOX.left + 18
const X1 = 1476

/* How a people makes its two hulls: alike, the upper one larger, or the lower; and how far the lower one lies back. */
const UNLIKE: readonly { more: readonly [number, number]; back: number }[] = [{ more: [0, 0], back: 0 }, { more: [15, -14], back: 96 }, { more: [-12, 16], back: -40 }, { more: [6, -10], back: 40 }]

/* From the middle to the edge of the slip, less a hoop and a bend. */
const ROOM = 173

type Line = (x: number) => number
/* The hulls, the free room between them, the middle of each, the middle of what is free, and where the lower one is past its sign. */
interface Pair { up: Body; low: Body; gap: readonly [Line, Line]; at: readonly [Line, Line]; heart: number; free: number; clear: number }

/* How two hulls lie: how thick each is, how far from the middle, how round their bows, and where the lower one begins and ends. */
interface Laid { r: readonly [number, number]; apart: number; blunt: number; low: readonly [number, number] }

/* Two hulls over one another, and the machine between them that pushes both. With horns, their bows bend toward each other like claws. */
function pair(d: Draft, { r: wished, apart: wish, blunt, low: wanted }: Laid): Pair {
  const { more, back } = d.folk.one(11, UNLIKE)
  const rs = [wished[0] + more[0], wished[1] + more[1]] as const
  const low = [Math.max(X0, wanted[0] + back), wanted[1]] as const
  const apart = Math.min(wish, ROOM - Math.max(...rs))
  const { dress, folk } = d
  const horned = dress.shape === BODY.horns
  const over = horned ? 190 : 250
  const ends = [[X0, X1], low] as const
  const hull = (k: 0 | 1): Line => {
    const [r, [a, b]] = [rs[k], ends[k]]
    const line = curve([a, horned ? r * 0.2 : r * 0.7], [a + over, r], [b - 236, r], [b, r * 0.66])
    return (x) => line(x) * nosed(x, a, horned ? 90 : over * blunt, 1)
  }
  const thick = [hull(0), hull(1)] as const
  const bend = horned ? folk.between(4, 34, 50) : -folk.between(4, 0, 16)
  const mid = (way: 1 | -1): Line => {
    const [a, b] = ends[way === -1 ? 0 : 1]
    return curve([a, Y + way * (apart - bend)], [a + 150, Y + way * (apart - bend * 0.4)], [a + 330, Y + way * apart], [b - 196, Y + way * apart], [b, Y + way * (apart - 14)])
  }
  const bodies = ([-1, 1] as const).map((way) => {
    const m = mid(way)
    const [k, t] = way === -1 ? [0, thick[0]] as const : [1, thick[1]] as const
    const [a, b] = ends[k]
    return d.body({
      ribs: ribsOf(a, b, 47), top: (x) => Math.max(SHIP_BOX.top + 1, m(x) - t(x)), foot: (x) => Math.min(SHIP_BOX.top + SHIP_BOX.h - 4, m(x) + t(x)), tiling: way === -1 ? 'hoop' : 'plank', plate: 40, back: way === -1,
      ink: skinInk(dress, { x0: a, x1: b, nose: horned ? 74 : 36, tone: way === -1 ? dress.skin : folk.yes(8) ? dress.second : dress.skin, sign: way === 1 ? { x: Math.max(820, a + 200), y: m(Math.max(840, a + 220)) - 28, px: 6 } : undefined }), ribbed: { bulge: 10, long: [-1.4, -0.5, 0.5, 1.4] },
    }, way === -1 ? 2 : 1)
  })
  const gap = [(x: number): number => mid(-1)(x) + thick[0](x), (x: number): number => mid(1)(x) - thick[1](x)] as const
  const block = 1296
  d.body({
    ribs: ribsOf(block, X1 + 6, 46), top: curve([block, Y - 34], [block + 50, Y - 58], [X1 + 6, Y - 54]), foot: curve([block, Y + 34], [block + 50, Y + 58], [X1 + 6, Y + 54]), tiling: 'slab', plate: 36,
    ink: skinInk(dress, { x0: block, x1: X1, plain: true, tone: dress.second }), ribbed: { bulge: 6, long: [0] },
  })
  stern(d, { x: X1 + 4, y: Y, r: 58, at: 0.5, long: 100 })
  for (const x of [X0 + 330, 1120, 1310]) {
    d.put(DEPTH.within + 1, 0.1 + (x - X0) / 4000, { x0: x, x1: x + 26, y0: gap[0](x) - 24, y1: gap[1](x) + 24 }, (p) => beam(p, [x + 13, gap[0](x) - 14, x + 13, gap[1](x) + 14], 24, dress.bone, 22))
  }
  for (const [way, x] of [[-1, 1236], [1, 1236], [-1, X0 + 300], [1, low[0] + 300]] as const) {
    const r = rs[way === -1 ? 0 : 1]
    d.put(DEPTH.on + 3, d.when(x), { x0: x, x1: x + 9, y0: mid(way)(x) - r - 3, y1: mid(way)(x) + r + 3 }, (p) => hoop(p, dress, x, mid(way)(x), r))
  }
  const [g0, g1] = [gap[0](1000), gap[1](1000)]
  return { up: bodies[0], low: bodies[1], gap, at: [mid(-1), mid(1)], heart: Math.round((g0 + g1) / 2), free: (g1 - g0) / 2, clear: Math.max(820, low[0] + 200) + 96 }
}

const finish = (d: Draft, from = X0 + 250): Make => drafted(d, { x0: from, x1: X1, y: Y, half: 7 })

/* Where she is steered from: high at the bow of the upper hull. */
const helm = (d: Draft, up: Body, mid: Line, from: number, wide: number): void => bridge(d, up, X0 + from, Math.round(mid(X0 + from)) - 3, wide)

/* Folk live in both, and walk over through tubes of glass. */
function colony(d: Draft): Make {
  const { dress, dice } = d
  const { up, low, gap, at, heart, free, clear } = pair(d, { r: [dice.whole(21, 54, 63), dice.whole(22, 52, 60)], apart: 116, blunt: dice.between(23, 0.6, 1), low: [X0 + dice.whole(24, 70, 130), X1 - 40] })
  const n = dice.whole(1, 2, 3)
  const by = 340 / n
  for (let k = 0; k < n; k++) {
    const [x0, x1] = [Math.round(926 + k * by), Math.round(926 + (k + 1) * by - 14)]
    d.put(DEPTH.within + 6, 0.2 + k * 0.1, { x0: x0 - 6, x1: x1 + 6, y0: heart - 62, y1: heart + 62 }, (p) => {
      const cap = Math.min(40, (x1 - x0) / 3)
      glass(p, x0, x1, heart, (x) => Math.min(52, free + 8) * Math.sqrt(Math.max(0, 1 - (Math.max(0, x0 + cap - x, x - (x1 - cap)) / cap) ** 2)), dress.bone, dress.nature === 'sea')
      for (const x of [x0 + cap, x1 - cap]) {
        barIn(p, x, heart - 54, x, heart + 54, 8, dress.second[3])
      }
    })
    d.light(0.7, 'round', x0 + 46, heart + 14, 3, 3)
    d.light(0.72, 'round', x1 - 44, heart + 8, 3, 3)
  }
  d.put(DEPTH.within + 4, 0.18, { x0: 780, x1: 870, y0: gap[0](820) - 10, y1: gap[1](820) + 10 }, (p) => tower(p, { x: 830, y0: Math.round(gap[0](830)) - 8, y1: Math.round(gap[1](830)) + 8, r: 24 }, dress.skin, dress.dyes.mid, 22))
  for (let k = 0; k < 4; k++) {
    garden(d, up, 930 + k * 74, Math.round(at[0](1040)) + 4, 30, 15)
  }
  helm(d, up, at[0], 118, 38)
  const [u, l] = [Math.round(at[0](900)), Math.round(at[1](1040))]
  row(d, up, [X0 + 200, 890, u + 24, 18])
  row(d, up, [X0 + 200, 890, u + 4, 18])
  row(d, low, [clear, 1220, l - 12, 18])
  row(d, low, [clear, 1220, l + 8, 18])
  return finish(d)
}

/* How the freighters of a people follow one another: how thick her hulls are, how far apart, where the lower one lies, in how many holds, and whether one is only an outrigger that a hull bears. */
interface Laden { laid: Laid; holds: readonly [number, number]; from: number; helm: number }
const LADEN: readonly Laden[] = [
  { laid: { r: [44, 44], apart: 132, blunt: 0.42, low: [X0 + 200, X1 + 10] }, holds: [3, 4], from: 366, helm: 124 },
  { laid: { r: [30, 30], apart: 146, blunt: 0.9, low: [X0 + 60, X1 - 20] }, holds: [1, 2], from: 236, helm: 104 },
  { laid: { r: [64, 26], apart: 134, blunt: 1.1, low: [X0 + 430, X1 + 20] }, holds: [2, 3], from: 300, helm: 134 },
  { laid: { r: [30, 62], apart: 134, blunt: 0.7, low: [X0, X1 - 60] }, holds: [2, 5], from: 330, helm: 110 },
]

/* What they bear lies between them, held from above and below. */
function freighter(d: Draft): Make {
  const { dress, dice, folk } = d
  const { laid, holds, from, helm: head } = LADEN[dice.turn(4, folk.whole(5, 0, 3))]
  const { up, low, gap, at, clear } = pair(d, laid)
  const load = cargoOf(d)
  const [a, b] = [X0 + from, 1286]
  berths(a, b, dice.whole(1, ...holds), 16).forEach(([x0, x1], k) => {
    const [y0, y1] = [Math.round(Math.max(gap[0](x0), gap[0](x1))) + 5, Math.round(Math.min(low.has(x0) ? gap[1](x0) : 130, gap[1](x1), 130)) - 5]
    stow(d, load, { x0, x1, y0, y1, at: 0.14 + k * 0.1, z: DEPTH.within + 5 }, k)
    for (const x of [x0 - 8, x1 + 8]) {
      d.put(DEPTH.within + 3, 0.12 + k * 0.1, { x0: x - 4, x1: x + 4, y0: y0 - 14, y1: y1 + 14 }, (p) => barIn(p, x, y0 - 12, x, low.has(x) ? y1 + 12 : y0 + 40, 7, dress.bone[2]))
    }
  })
  helm(d, up, at[0], head, 32)
  row(d, up, [X0 + 200, 1220, Math.round(at[0](900)) + 10, 26], 0.4)
  row(d, low, [clear, 1220, Math.round(at[1](1000)) + 4, 24], 0.4)
  return finish(d, X0 + from - 40)
}

/* The gun is as long as she is, and lies between the two that aim it. */
function warship(d: Draft): Make {
  const { dress, dice } = d
  const r = dice.between(1, 52, 62)
  const { up, low, at, heart, clear } = pair(d, { r: [r, r], apart: 98, blunt: 1.25, low: [X0, X1 - 8] })
  d.put(DEPTH.on + 5, 0.4, { x0: X0 + 20, x1: 1320, y0: heart - 32, y1: heart + 32 }, (p) => longGun(p, X0 + 40, 1310, heart, 23, dress.second, dress.dyes.mid))
  for (const [k, x] of [X0 + 230, 900, 1060, 1210].entries()) {
    d.put(DEPTH.on + 4, 0.3 + k * 0.04, { x0: x - 12, x1: x + 12, y0: heart - 60, y1: heart + 60 }, (p) => barIn(p, x, heart - 46, x, heart + 46, 17, dress.second[k % 2 === 0 ? 1 : 2]))
  }
  const n = dice.whole(2, 3, 4)
  for (let k = 0; k < n; k++) {
    const x = Math.round(970 + (k * 260) / n)
    for (const way of [-1, 1] as const) {
      const y = Math.round(at[way === -1 ? 0 : 1](x))
      d.put(DEPTH.on + 6, d.when(x), { x0: x - 70, x1: x + 24, y0: y - 16, y1: y + 16 }, (p) => barrels(p, x, y, [44, 12], dress.second, dress.dyes.mid))
    }
  }
  helm(d, up, at[0], 150, 34)
  row(d, up, [X0 + 210, 900, Math.round(at[0](900)) + 12, 22], 0.35)
  row(d, low, [clear, 1290, Math.round(at[1](1000)) + 22, 22], 0.35)
  return finish(d)
}

/* The slip is she herself: a ship is laid down between her two hulls. */
function builder(d: Draft): Make {
  const { dress, dice } = d
  const { up, low, gap, at, heart, free, clear } = pair(d, { r: [50, 30], apart: 126, blunt: 0.75, low: [X0 + 60, X1 - 90] })
  const x0 = dice.whole(1, 890, 920)
  child(d, [x0 + 24, 1290, heart, Math.min(50, free - 14)], 0.46)
  for (const [k, x] of [x0 + 60, x0 + 150, x0 + 240, x0 + 320].entries()) {
    const way = k % 2 === 0 ? 0 : 1
    const from = way === 0 ? gap[0](x) - 4 : gap[1](x) + 4
    const s = way === 0 ? 1 : -1
    d.put(DEPTH.within + 9, 0.4 + k * 0.05, { x0: x - 40, x1: x + 50, y0: Math.min(from, heart), y1: Math.max(from, heart) }, (p) => arm(p, [[x, from + s * 6], [x + (k > 1 ? -28 : 28), from + s * 26], [x + (k > 1 ? -4 : 6), heart - s * Math.min(40, free - 24)]], dress.bone, dress.dyes.mid))
    d.light(0.62, 'long', x + 34, Math.round(from + s * 8), 12, 2)
  }
  const stock = X0 + 200
  for (let k = 0; k < 3; k++) {
    d.put(DEPTH.within + 5, 0.24 + k * 0.05, { x0: stock, x1: stock + 124, y0: heart - 92, y1: heart + 92 }, (p) => {
      const y = heart - 56 + k * 56
      if (k === 1) {
        tank(p, { x0: stock + 6, x1: stock + 112, y, r: 25 }, dress.second, dress.dyes.mid, dress.bone)
      } else {
        for (let q = 0; q < 4; q++) {
          crate(p, stock + 6 + q * 28, y - 22 + (q % 2) * 8, stock + 31 + q * 28, y + 24, [dress.second, GOLD, dress.skin, COPPER][(q + k) % 4], null)
        }
      }
    })
  }
  helm(d, up, at[0], 122, 30)
  row(d, up, [X0 + 200, 1220, Math.round(at[0](900)) + 8, 24], 0.35)
  row(d, low, [clear, 1180, Math.round(at[1](900)), 21], 0.35)
  return finish(d)
}

export const twin = (d: Draft, purpose: Purpose): Make => ({ warship, colony, freighter, builder })[purpose](d)
