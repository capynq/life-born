import { clamp, type RGB } from '../../../base/math'
import { ballIn, barIn } from '../../look/yard/clip'
import { SHIP_BOX } from '../../plans/yard.constants'
import type { Make } from '../make'
import type { Purpose } from '../people'
import type { Body, BodyPlan } from '../kit/body'
import { DEPTH, type Draft } from '../kit/draft'
import { drafted } from '../kit/drafted'
import { COPPER, GOLD } from '../kit/dress.constants'
import { child, eye, garden } from '../parts/fittings'
import { curve, ribsOf } from '../kit/lines'
import { skinInk } from '../kit/marks'
import { berths, cargoOf, stow } from '../parts/loads'
import { arm, barrels, beam, glass } from '../parts/rigging'
import { stern } from '../parts/stern'
import { globe } from '../parts/vessels'

const Y = -44
const X0 = SHIP_BOX.left + 24
const X1 = 1470
/* How thick the arch over them is in its middle. */
const ARCH = 58
const HIGH = -220

interface Bead { x: number; y: number; r: number }

type Line = (x: number) => number
/* What they all hang from, and one walks on: how it runs, and how thick it is there. */
interface Arch { top: Line; foot: Line }
type Bend = readonly (readonly [number, number])[]
const [L, M, R] = [X0, (X0 + X1) / 2, X1]
/* How a people bends it: as a bow, high over its first balls, with a step behind them, or level with its ends turned down; another for each purpose. */
const BENDS: readonly Bend[] = [
  [[L, 92], [L + 190, 20], [M, 0], [R - 190, 20], [R, 96]],
  [[L, 58], [L + 150, 4], [L + 300, 0], [M + 110, 22], [R - 120, 62], [R, 104]],
  [[L, 60], [L + 90, 10], [L + 170, 0], [R - 380, 0], [R - 300, 34], [R - 80, 48], [R, 96]],
  [[L, 84], [L + 110, 12], [L + 210, 2], [R - 230, 2], [R - 120, 14], [R, 92]],
]

function arch(d: Draft, no: number, high = HIGH, thick = ARCH): Arch {
  const { dress, folk } = d
  const top = curve(...BENDS[(folk.whole(1, 0, 3) + no) % 4].map(([x, y]) => [x, high + y] as const))
  const deep = curve([L, 12], [L + 170, thick], [R - 170, thick], [R, 14])
  const foot: Line = (x) => top(x) + deep(x)
  d.body({
    ribs: ribsOf(X0, X1, 47), top, foot, tiling: 'plank', plate: 30, back: true, ink: skinInk(dress, { x0: X0, x1: X1 }), ribbed: { bulge: 6, long: [-1.4, 0, 1.4] },
  })
  return { top, foot }
}

/* A ball of plates on its own ribs, held by a strong hoop from the arch. */
function bead(d: Draft, { x, y, r }: Bead, { foot }: Arch, plan: Partial<BodyPlan> & { tone?: readonly RGB[]; sign?: boolean } = {}): Body {
  const { dress } = d
  const { tone, sign, ...rest } = plan
  const h = (at: number): number => Math.sqrt(Math.max(0, r * r - (at + 0.5 - x) ** 2))
  const px = Math.max(5, Math.min(9, Math.round(r / 11)))
  const body = d.body({
    ribs: ribsOf(Math.round(x - r), Math.round(x + r), Math.min(47, r * 0.66)), top: (at) => y - h(at), foot: (at) => y + h(at), tiling: 'hex', plate: 40,
    ink: skinInk(dress, { x0: x - r, x1: x + r, plain: true, tone: tone ?? dress.skin, sign: sign === true ? { x: x - px * 5.5, y: y - px * 4.5, px } : undefined }), ribbed: { bulge: r * 0.12, long: [-0.7, 0, 0.7] }, ...rest,
  }, 2)
  d.put(DEPTH.on + 4, clamp(0.12 + ((x - X0) / 900) * 0.3), { x0: x - 12, x1: x + 12, y0: foot(x) - 8, y1: y + r + 6 }, (p) => {
    for (let a = -1.5; a <= 1.571; a += 0.5 / r) {
      for (let e = -5; e <= 5; e++) {
        p.put(x + e, y + Math.sin(a) * (r + 3), Math.abs(e) > 3 ? dress.bone[3] : Math.abs(e) < 1 ? dress.dyes.mid : dress.second[2], e * 0.12, Math.sin(a), Math.cos(a))
      }
    }
    barIn(p, x, foot(x) - 6, x, y - r, 13, dress.second[2])
  })
  return body
}

/* Windows on rings about a ball. */
function lit(d: Draft, body: Body, { x, y, r }: Bead, rings: readonly number[]): void {
  for (const v of rings) {
    const w = r * Math.sqrt(1 - v * v) - 9
    for (let u = -w; u <= w; u += 15) {
      if (Math.abs(u) > 14 && d.dice.at(600 + Math.round(u + v * 90 + x)) > 0.22) {
        d.window(body, 'round', Math.round(x + u), Math.round(y + v * r), 4, 4)
      }
    }
  }
}

/* The necks from one ball to the next, on the line her engines push along. */
function string(d: Draft, beads: readonly Bead[]): void {
  beads.slice(1).forEach((b, k) => {
    const a = beads[k]
    d.put(DEPTH.within + 1, 0.08 + k * 0.04, { x0: a.x, x1: b.x, y0: Math.min(a.y, b.y) - 24, y1: Math.max(a.y, b.y) + 24 }, (p) => {
      barIn(p, a.x, a.y, b.x, b.y, 34, d.dress.second[1])
      barIn(p, a.x, a.y - 10, b.x, b.y - 10, 5, d.dress.second[3])
      barIn(p, a.x, a.y + 9, b.x, b.y + 9, 4, d.dress.second[0])
    })
  })
}

/* Balls side by side from her bow to her stern, as large as `swell` says. */
function laid(from: number, to: number, sizes: readonly number[], gap: number, y: (r: number) => number): Bead[] {
  const sum = sizes.reduce((a, b) => a + b * 2, 0) + gap * (sizes.length - 1)
  const k = (to - from) / sum
  let x = from
  return sizes.map((size) => {
    const r = Math.round(size * k)
    const one = { x: Math.round(x + r), y: Math.round(y(r)), r }
    x += size * 2 * k + gap * k
    return one
  })
}

/* The machine is a ball too, and stands last on the string. */
function end(d: Draft, top: Arch): Bead {
  const it = { x: X1 - 58, y: Y, r: 74 }
  bead(d, it, top, { tone: d.dress.second, tiling: 'slab', facets: 7 })
  stern(d, { x: X1 - 4, y: Y, r: 60, at: 0.5, long: 104 })
  return it
}
const finish = (d: Draft): Make => drafted(d, { x0: X0 + 60, x1: X1 - 20, y: Y, half: 7 })
const under = ({ foot }: Arch, r: number): number => Math.min(132 - r, foot(M) + 14 + r)

/* How large the balls of a ship are that is lived in, bow to stern, and which of them is of glass. */
const STRINGS: readonly { sizes: readonly number[]; glass: number; sign: number }[] = [
  { sizes: [0.7, 1, 1.12, 0.78], glass: 2, sign: 1 }, { sizes: [1.16, 0.86, 0.66, 0.5], glass: 1, sign: 0 }, { sizes: [0.5, 0.66, 0.86, 1.16], glass: 3, sign: 2 },
  { sizes: [1, 0.62, 1], glass: 2, sign: 0 }, { sizes: [0.76, 0.76, 0.76, 0.76, 0.76], glass: 2, sign: 3 }, { sizes: [0.6, 1.16, 0.6, 0.86], glass: 1, sign: 3 },
]

function colony(d: Draft): Make {
  const { dress, dice, folk } = d
  const top = arch(d, 0)
  const { sizes, glass: clear, sign } = STRINGS[dice.turn(STRINGS.length, folk.whole(5, 0, 5))]
  const beads = laid(X0 + 4, X1 - 146, sizes, 0.16, (r) => Y + 14 + (r > 110 ? 6 : 0))
  string(d, [...beads, end(d, top)])
  beads.forEach((it, k) => {
    if (k === clear) {
      const r = Math.min(it.r, 118)
      d.put(DEPTH.on + 1, 0.34, { x0: it.x - r, x1: it.x + r, y0: it.y - r, y1: it.y + r }, (p) => glass(p, it.x - r, it.x + r, it.y, (x) => Math.sqrt(Math.max(0, r * r - (x - it.x) ** 2)), dress.bone, dress.nature === 'sea'))
      d.put(DEPTH.on + 2, 0.36, { x0: it.x - 14, x1: it.x + 14, y0: top.foot(it.x) - 8, y1: it.y + r }, (p) => {
        barIn(p, it.x, top.foot(it.x) - 6, it.x, it.y - r + 6, 24, dress.second[2])
        ballIn(p, it.x, it.y + r - 4, 12, () => dress.second[2])
      })
      for (const [u, v] of [[-0.4, 0.3], [0.3, 0.42], [0.05, 0.12], [0.55, 0.2]] as const) {
        d.light(0.7, 'round', Math.round(it.x + u * r), Math.round(it.y + v * r), 3, 3)
      }
      return
    }
    const body = bead(d, it, top, { sign: k === sign })
    if (k === sign) {
      lit(d, body, it, [-0.66, 0.56, 0.74])
    } else if (k === 0) {
      eye(d, body, it.x - Math.round(it.r * 0.4), it.y - 8, 15)
      lit(d, body, it, [0.4, 0.62])
    } else {
      garden(d, body, it.x - Math.round(it.r * 0.42), it.y - 4, Math.round(it.r * 0.26), Math.round(it.r * 0.3))
      garden(d, body, it.x + Math.round(it.r * 0.42), it.y - 4, Math.round(it.r * 0.26), Math.round(it.r * 0.3))
      lit(d, body, it, [0.55])
    }
  })
  return finish(d)
}

/* How the freighters of a people follow one another. */
const LADEN: readonly ((d: Draft, top: Arch, from: number) => void)[] = [grapes, giants, hung, rising]

/* The colours of her freight. */
const wares = ({ dress }: Draft): readonly (readonly RGB[])[] => [dress.skin, dress.second, dress.nature === 'desert' ? GOLD : COPPER, [dress.dyes.deep, dress.dyes.mid, dress.dyes.mid, dress.dyes.fill]]

/* One ball of freight, and what it hangs from. */
function drop(d: Draft, top: Arch, { x, y, r }: Bead, at: number, near: boolean): void {
  const { dress, dice } = d
  const ink = wares(d)[dice.whole(near ? x : x + 1, 0, 3)]
  d.put(DEPTH.behind + 4, at, { x0: x - 9, x1: x + 9, y0: top.foot(x) - 12, y1: y }, (p) => beam(p, [x, top.foot(x) - 10, x, y], 15, dress.bone, 20))
  d.put(near ? DEPTH.on + 3 : DEPTH.on, at + 0.02, { x0: x - r, x1: x + r, y0: y - r, y1: y + r }, (p) => {
    globe(p, x, y, r, ink, near ? dress.dyes.mid : null, near)
    barIn(p, x - r * 0.7, y - r * 0.74, x + r * 0.7, y - r * 0.74, 5, dress.bone[3])
  })
}

/* Small ones like grapes, row over row. */
function grapes(d: Draft, top: Arch, from: number): void {
  const n = d.dice.whole(1, 5, 7)
  const by = (X1 - 150 - from) / n
  const r = Math.min(56, Math.floor(by / 2 - 3))
  for (let k = 0; k < n; k++) {
    const [x, at] = [Math.round(from + (k + 0.5) * by), 0.14 + (k / n) * 0.44]
    drop(d, top, { x, y: Math.round(Math.max(Y - 58, top.foot(x) + r - 6)), r }, at, false)
    if (k < n - 1) {
      drop(d, top, { x: x + Math.round(by / 2), y: Y + 48, r }, at + 0.03, true)
    }
    if (d.dice.yes(60 + k, 0.7)) {
      const small = Math.round(r * 0.72)
      drop(d, top, { x, y: 132 - small, r: small }, at + 0.06, false)
    }
  }
}

/* Two or three as high as she is. */
function giants(d: Draft, top: Arch, from: number): void {
  const n = d.dice.whole(1, 2, 3)
  berths(from, X1 - 140, n, 8).forEach(([a, b], k) => {
    const x = Math.round((a + b) / 2)
    const r = Math.min(Math.floor((b - a) / 2), Math.floor((130 - top.foot(x)) / 2) - 8)
    drop(d, top, { x, y: Math.round(Math.min(131 - r, Y + 20)), r }, 0.16 + k * 0.14, k % 2 === 0)
  })
}

/* Whatever they trade in, slung under the arch. */
function hung(d: Draft, top: Arch, from: number): void {
  const load = cargoOf(d)
  berths(from + 4, X1 - 146, d.dice.whole(1, 2, 4), 18).forEach(([x0, x1], k) => {
    const y = Math.round(Math.max(top.foot(x0), top.foot(x1), top.foot((x0 + x1) / 2)))
    stow(d, load, { x0, x1, y0: y + 16, y1: 60 + 66 * d.dice.at(30 + k), at: 0.16 + k * 0.1, z: DEPTH.on, from: y - 8 }, k)
  })
}

/* On one string, each larger than the last, or smaller. */
function rising(d: Draft, top: Arch, from: number): void {
  const n = d.dice.whole(1, 4, 5)
  const sizes = Array.from({ length: n }, (_, k) => 0.45 + (k / (n - 1)) * 0.75)
  laid(from, X1 - 138, d.dice.yes(2) ? sizes : sizes.reverse(), 0.06, (r) => Math.min(Y + 10, 132 - r)).forEach((it, k) => {
    const r = Math.min(it.r, Math.floor(it.y - top.foot(it.x) - 4))
    drop(d, top, { ...it, r }, 0.14 + k * 0.1, k % 2 === 0)
    if (r < 76) {
      drop(d, top, { x: it.x, y: Math.min(98, it.y + r + 36), r: 34 }, 0.2 + k * 0.1, false)
    }
  })
}

/* Balls of freight under the arch, and one at her bow to live in. */
function freighter(d: Draft): Make {
  const { dice, folk } = d
  const no = dice.turn(4, folk.whole(5, 0, 3))
  const top = arch(d, 2 + no, HIGH, 46)
  const r = [80, 66, 92, 58][no]
  const head = { x: X0 + r - 2, y: Y + 8, r }
  string(d, [head, end(d, top)])
  const body = bead(d, head, top, { sign: true })
  lit(d, body, head, [0.6])
  eye(d, body, head.x - Math.round(r * 0.55), head.y - Math.round(r * 0.42), 11)
  LADEN[no](d, top, X0 + r * 2 + 14)
  return finish(d)
}

/* Two great ones in front, plated, and a crown of barrels about each. */
function warship(d: Draft): Make {
  const { dress, dice } = d
  const top = arch(d, 3, Math.round(dice.between(2, -196, -176)), 40)
  const n = dice.whole(1, 3, 4)
  const less = dice.between(3, 0.16, 0.76)
  const sizes = Array.from({ length: n }, (_, k) => 1.16 - (k / n) * less)
  const beads = laid(X0 + 30, X1 - 142, sizes, dice.between(4, 0.14, 0.34), (r) => Math.min(Y + 4, 132 - r))
  string(d, [...beads, end(d, top)])
  beads.forEach((it, k) => {
    const body = bead(d, it, top, { tiling: 'slab', facets: 7, sign: k === 1 })
    for (const [q, v] of (k === 1 ? [-0.74, 0.74] : [-0.58, 0, 0.58]).entries()) {
      const y = Math.round(it.y + v * it.r)
      const x = Math.round(it.x - it.r * Math.sqrt(1 - v * v) * 0.62)
      d.put(DEPTH.on + 5, 0.5 + k * 0.08 + q * 0.02, { x0: x - 92, x1: x + 24, y0: y - 16, y1: y + 16 }, (p) => barrels(p, x, y, [70 + (1 - Math.abs(v)) * 18, 11], dress.second, dress.dyes.mid))
    }
    lit(d, body, it, k === 1 ? [0.5] : [-0.3, 0.3])
  })
  return finish(d)
}

/* The middle one stays open: what she makes grows in it as in an egg. */
function builder(d: Draft): Make {
  const { dress, dice } = d
  const top = arch(d, 1)
  const wide = 126
  const x = Math.round(dice.between(1, 950, 1060))
  const y = Math.round(under(top, wide))
  const egg = { x, y, r: wide }
  const [left, right] = [x - wide - 12, x + wide + 12]
  const front = laid(X0 + 6, left, dice.yes(2) ? [1, 1] : [0.8, 1.15], 0.14, () => Y + 6).map((it) => ({ ...it, r: Math.min(it.r, 96) }))
  const back = laid(right, X1 - 140, [1], 0, () => Y + 4).map((it) => ({ ...it, r: Math.min(it.r, 80) }))
  string(d, [...front, { x: x - wide, y: Y, r: 0 }])
  string(d, [{ x: x + wide, y: Y, r: 0 }, ...back, end(d, top)])
  bead(d, egg, top, { open: (bay) => bay > 0 && bay < 5, ribbed: { bulge: 26, long: [-1.1, -0.55, 0, 0.55, 1.1], twin: true } })
  child(d, [x - 104, x + 108, y + 4, 44], 0.48)
  for (const [k, u] of [-56, 10, 70].entries()) {
    d.put(DEPTH.within + 8, 0.4 + k * 0.05, { x0: x + u - 40, x1: x + u + 40, y0: y - wide, y1: y }, (p) => arm(p, [[x + u, y - wide * 0.86], [x + u + (k === 1 ? -26 : 22), y - 70], [x + u + 2, y - 42]], dress.bone, dress.dyes.mid))
  }
  front.forEach((it, k) => {
    const body = bead(d, it, top, { sign: k === 1 })
    if (k === 0) {
      eye(d, body, it.x - Math.round(it.r * 0.34), it.y - 6, 14)
    }
    lit(d, body, it, k === 0 ? [0.5, 0.72] : [0.66])
  })
  back.forEach((it) => lit(d, bead(d, it, top, { tone: dress.second }), it, [-0.4, 0.4]))
  return finish(d)
}

export const beads = (d: Draft, purpose: Purpose): Make => ({ warship, colony, freighter, builder })[purpose](d)
