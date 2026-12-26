import { barIn } from '../../look/yard/clip'
import { SHIP_BOX } from '../../plans/yard.constants'
import type { Make } from '../make'
import type { Purpose } from '../people'
import { DEPTH, type Draft } from '../kit/draft'
import { drafted } from '../kit/drafted'
import { COPPER, FROST, GOLD } from '../kit/dress.constants'
import { bridge, child, row } from '../parts/fittings'
import { curve, nosed, ribsOf } from '../kit/lines'
import { skinInk } from '../kit/marks'
import { berths, cargoOf, stow, type Cargo } from '../parts/loads'
import { arm, beam, cellWing, dish, glass, longGun, turret } from '../parts/rigging'
import { stern } from '../parts/stern'
import { crate, globe, tank, tower } from '../parts/vessels'

const Y = -44
const X0 = SHIP_BOX.left + 22
const X1 = 1486
/* The clad deck over all, and the open spine that carries what hangs from it. */
const DECK = { top: -204, foot: -140 } as const
const SPINE = 34

/* How a people shapes its deck and its bow: level, with a castle at its stern or its bow, or in one arch, another for each purpose; a wedge, a ball, or a tall prow. */
const DECKS: readonly ((x1: number) => readonly (readonly [number, number])[])[] = [
  (x1) => [[X0 + 14, -184], [X0 + 130, DECK.top], [x1 - 140, DECK.top], [x1 - 20, DECK.top + 14]],
  (x1) => [[X0 + 14, -172], [X0 + 90, -178], [x1 - 330, -178], [x1 - 290, -214], [x1 - 20, -214]],
  (x1) => [[X0 + 14, -212], [X0 + 190, -212], [X0 + 240, -178], [x1 - 170, -178], [x1 - 20, -194]],
  (x1) => [[X0 + 14, -156], [X0 + 260, -192], [(X0 + x1) / 2, -214], [x1 - 260, -196], [x1 - 20, -168]],
]
const BOWS: readonly ((bow: number, foot: number) => { top: (x: number) => number; foot: (x: number) => number })[] = [
  (bow, foot) => ({ top: curve([X0, Y - 32], [X0 + 44, Y - 84], [X0 + bow, Y - 90]), foot: curve([X0, foot - 84], [X0 + 60, foot - 14], [X0 + bow, foot]) }),
  (bow, foot) => ({ top: (x) => Y + 6 - 90 * nosed(x, X0, bow * 0.62, 1), foot: (x) => Y + 6 + Math.min(92, foot - Y) * nosed(x, X0, bow * 0.62, 1) }),
  (bow, foot) => ({ top: curve([X0, Y - 88], [X0 + bow, Y - 88]), foot: curve([X0, foot - 128], [X0 + bow * 0.7, foot + 4], [X0 + bow, foot + 14]) }),
]

/* Her frame: how long her bow is, from where to where her holds reach, which deck she has, where she ends, how much lower her deck lies, and whether she is steered from her stern. */
interface Frame { bow: number; from: number; to: number; deck: number; x1?: number; drop?: number; aft?: boolean }

/* A frame with everything hung into it: a long deck, a spine, a house at its bow and its machine at the other end. */
function frame(d: Draft, { bow, from, to, deck: no, x1 = X1, drop = 0, aft = false }: Frame): number {
  const { dress, dice, folk } = d
  const [line, low] = [curve(...DECKS[(folk.whole(1, 0, 3) + no) % 4](x1)), DECK.foot + drop]
  const deck = d.body({
    ribs: ribsOf(X0 + 14, x1 - 20, 48), top: (x) => line(x) + drop, foot: () => low, tiling: 'tile', plate: 30, back: true, facets: 4,
    ink: skinInk(dress, { x0: X0, x1 }), ribbed: { bulge: 6, long: [-1.4, 0, 1.4] },
  })
  d.put(DEPTH.within - 3, 0.03, { x0: X0 + 90, x1, y0: Y - SPINE / 2 - 4, y1: Y + SPINE / 2 + 4 }, (p) => beam(p, [X0 + 90, Y, x1, Y], SPINE, dress.bone))
  for (let x = from, n = 0; x <= to; x += (to - from) / 6, n++) {
    d.put(DEPTH.within - 4, 0.05 + n * 0.04, { x0: x - 10, x1: x + 10, y0: low - 20, y1: Y }, (p) => beam(p, [x, low - 10, x, Y - SPINE / 2], 15, dress.bone, 20))
  }
  const foot = Y + dice.between(91, 92, 122)
  const head = d.body({
    ribs: ribsOf(X0, X0 + bow, 46), ...folk.one(2, BOWS)(bow, foot), tiling: 'tile', plate: 40, facets: 6,
    ink: skinInk(dress, { x0: X0 - 60, x1: X0 + bow, plain: true, nose: 70, sign: { x: X0 + bow - 96, y: Y - 16, px: 7 } }), ribbed: { bulge: 8, long: [-1.2, 0, 1.2] },
  }, drop > 0 ? -5 : 2)
  const block = d.body({
    ribs: ribsOf(x1 - 128, x1, 43), top: curve([x1 - 128, Y - 66], [x1 - 100, Y - 88], [x1, Y - 72]), foot: curve([x1 - 128, Y + 66], [x1 - 100, Y + 88], [x1, Y + 72]), tiling: 'tile', plate: 40, facets: 6,
    ink: skinInk(dress, { x0: x1 - 128, x1, plain: true, tone: dress.second }), ribbed: { bulge: 8, long: [-1.2, 0, 1.2] },
  }, drop > 0 ? -5 : 2)
  for (const x of drop > 0 ? [] : [X0 + 40, X0 + bow - 20, x1 - 100, x1 - 30]) {
    d.put(DEPTH.within, 0.06 + (x - X0) / 2400, { x0: x - 10, x1: x + 10, y0: low - 16, y1: Y - 60 }, (p) => barIn(p, x, low - 12, x, Y - 60, 14, dress.bone[2]))
  }
  if (aft) {
    bridge(d, block, x1 - 62, Y - 40, 40)
    bridge(d, block, x1 - 62, Y - 18, 40)
  } else {
    bridge(d, head, X0 + 74, Y - (drop > 0 ? 2 : 48), 42)
  }
  row(d, head, [X0 + 40, X0 + bow - 12, Y + 58, 17])
  row(d, deck, [X0 + 60, x1 - 60, -156 + drop, 24], 0.45)
  stern(d, { x: x1, y: Y, r: 76, at: 0.5, long: 104, flat: dress.fin === 3 || dress.fin === 0 })
  d.put(DEPTH.on + 2, 0.7, { x0: x1 - 90, x1: x1 - 40, y0: Y - 80, y1: Y + 80 }, (p) => {
    for (let k = aft ? 3 : 0; k < 6; k++) {
      barIn(p, x1 - 82, Y - 32 + k * 16, x1 - 44, Y - 32 + k * 16, 9, dress.shade[0])
      barIn(p, x1 - 82, Y - 28 + k * 16, x1 - 44, Y - 28 + k * 16, 2, k % 2 === 0 ? dress.dyes.mid : dress.second[3])
    }
  })
  return foot
}

const finish = (d: Draft, x1 = X1): Make => drafted(d, { x0: X0 + 60, x1: x1 - 10, y: Y, half: 7 })

/* How the freighters of a people follow one another. */
const LADEN: readonly ((d: Draft, load: Cargo) => number)[] = [hung, flat, halls, coaster]

/* Long rows under her deck and under her spine. */
function hung(d: Draft, load: Cargo): number {
  const [bow, n] = [d.dice.whole(1, 128, 176), d.dice.whole(3, 1, 3)]
  const [from, to] = [X0 + bow + 16, X1 - 142]
  frame(d, { bow, from, to, deck: 0, aft: d.dice.yes(6) })
  berths(from, to, n, 14).forEach(([x0, x1], k) => {
    stow(d, load, { x0, x1, y0: DECK.foot + 4, y1: Y - 24, at: 0.14 + k * 0.1, z: DEPTH.within + 3 }, 0)
    stow(d, load, { x0, x1, y0: Y + 26, y1: 130, at: 0.18 + k * 0.1, z: DEPTH.within + 3, from: Y + 10 }, k + 1)
  })
  return X1
}

/* Her deck lies low: what she bears stands high behind it, and hangs in little under it. */
function flat(d: Draft, load: Cargo): number {
  const x1 = d.dice.whole(4, 1440, X1)
  const [bow, n] = [d.dice.whole(1, 110, 150), d.dice.whole(3, 2, 4)]
  frame(d, { bow, from: X0 + bow + 20, to: x1 - 150, deck: 1, x1, drop: 78, aft: d.dice.yes(6) })
  berths(X0 + 96, x1 - 110, n, 22).forEach(([a, b], k) => stow(d, load, { x0: a, x1: b, y0: -216 + (k % 2) * d.dice.whole(8, 0, 1) * 34, y1: -104, at: 0.16 + k * 0.1, z: DEPTH.behind + 3 }, k))
  berths(X0 + bow + 26, x1 - 150, Math.max(1, n - 1), 40).forEach(([a, b], k) => stow(d, load, { x0: a, x1: b, y0: Y + 26, y1: Y + 104, at: 0.2 + k * 0.1, z: DEPTH.within + 3, from: Y }, k + 1))
  return x1
}

/* A few great halls between her deck and her foot, each in a cage of its own. */
function halls(d: Draft, load: Cargo): number {
  const { dice, dress: { bone } } = d
  const [bow, n] = [dice.whole(1, 104, 140), dice.whole(3, 2, 3)]
  const [from, to] = [X0 + bow + 22, X1 - 146]
  frame(d, { bow, from, to, deck: 2, aft: dice.yes(6) })
  berths(from, to, n, 40).forEach(([x0, x1], k) => {
    stow(d, load, { x0, x1, y0: DECK.foot + 8, y1: 116, at: 0.16 + k * 0.12, z: DEPTH.within + 3 }, k)
    d.put(DEPTH.within + 4, 0.14 + k * 0.12, { x0: x0 - 18, x1: x1 + 18, y0: DECK.foot - 8, y1: 134 }, (p) => {
      for (const x of [x0 - 11, x1 + 11]) {
        beam(p, [x, DECK.foot, x, 122], 14, bone, 20)
      }
      beam(p, [x0 - 14, 124, x1 + 14, 124], 14, bone, 22)
    })
  })
  return X1
}

/* A short one with a blunt bow, one long trough under her and a boom to unload it. */
function coaster(d: Draft, load: Cargo): number {
  const { dice, dress } = d
  const [bow, x1] = [dice.whole(1, 176, 236), dice.whole(4, 1330, 1400)]
  const [from, to] = [X0 + bow + 24, x1 - 144]
  frame(d, { bow, from, to, deck: 3, x1 })
  stow(d, load, { x0: from, x1: to, y0: Y + 20, y1: 132, at: 0.2, z: DEPTH.within + 3, from: Y + 10 }, 0)
  for (const [k, x] of [from + 60, to - 70].entries()) {
    d.put(DEPTH.within + 6, 0.5 + k * 0.08, { x0: x - 90, x1: x + 90, y0: DECK.foot, y1: Y + 20 }, (p) => arm(p, [[x, DECK.foot + 8], [x + (k === 0 ? 54 : -54), DECK.foot + 34], [x + (k === 0 ? 30 : -30), Y - 26]], dress.bone, dress.dyes.mid))
  }
  return x1
}

/* What they bear hangs in her frame, and each has another one than the last. */
function freighter(d: Draft): Make {
  return finish(d, LADEN[d.dice.turn(4, d.folk.whole(5, 0, 3))](d, cargoOf(d)))
}

/* What hangs in a ship that is lived in, bow to stern: T is a house like a tower, G a garden under glass. */
const STREETS = ['TTGTT', 'GTTTT', 'TGTGT', 'TTTTG', 'TTTTTTT', 'TGGT'] as const
/* How long the towers are, bow to stern: long in the middle, longer and longer, shorter and shorter, or by turns. */
const SKYLINES: readonly ((t: number, k: number) => number)[] = [(t) => 1 - Math.abs(t - 0.5) * 0.7, (t) => 0.56 + t * 0.44, (t) => 1 - t * 0.44, (_, k) => (k % 2 === 0 ? 1 : 0.7)]

function underGlass(d: Draft, mid: number, R: number, at: number): void {
  const { dress } = d
  d.put(DEPTH.within + 3, at, { x0: mid - R - 12, x1: mid + R + 12, y0: Y - R, y1: Y + R + 30 }, (p) => {
    glass(p, mid - R, mid + R, Math.round(Y + 22), (x) => Math.sqrt(Math.max(0, R * R - (x - mid) ** 2)), dress.bone, dress.nature === 'sea')
    barIn(p, mid - R - 8, Y + 22, mid + R + 8, Y + 22, 13, dress.second[2])
    barIn(p, mid - R - 8, Y + 28, mid + R + 8, Y + 28, 2, dress.dyes.mid)
  })
  for (const [u, v] of [[-0.42, 0.34], [0.36, 0.28], [0.04, 0.96]] as const) {
    d.light(0.8, 'round', Math.round(mid + u * R), Math.round(Y + v * R), 3, 3)
  }
}

function house(d: Draft, { x, y0, y1, r }: { x: number; y0: number; y1: number; r: number }, no: number, at: number): void {
  const { dress, dice } = d
  d.put(DEPTH.within + 4, at, { x0: x - r, x1: x + r, y0, y1: y1 + 16 }, (p) => {
    tower(p, { x, y0, y1, r }, no % 2 === 0 ? dress.second : dress.skin, dress.dyes.mid)
    barIn(p, x - r * 0.6, y1 + 6, x + r * 0.6, y1 + 6, 11, dress.bone[1])
  })
  for (let y = y0 + 41; y < y1 - 14; y += 26) {
    for (let u = -r + 11; u < r - 8; u += 12) {
      if (dice.at(300 + u * 7 + y + x) > 0.24) {
        d.light(0.5 + ((y + 140) / 260) * 0.4, 'round', x + u, y, 4, 4)
      }
    }
  }
}

/* Houses that stand in it like towers, and a garden under glass between them. */
function colony(d: Draft): Make {
  const { dice, folk } = d
  const [from, to] = [X0 + 176, X1 - 146]
  frame(d, { bow: 150, from, to, deck: 1 })
  const street = [...dice.one(4, STREETS)]
  const sky = folk.one(12, SKYLINES)
  const globes = street.filter((k) => k === 'G').length
  const R = globes === 0 ? 0 : dice.between(2, 104, 118) * (globes > 1 ? 0.8 : 1)
  const wide = (to - from - globes * (R * 2 + 26)) / Math.max(1, street.length - globes)
  let x = from
  street.forEach((kind, k) => {
    const at = 0.16 + k * 0.08
    if (kind === 'G') {
      underGlass(d, x + 13 + R, R, at)
      x += R * 2 + 26
    } else {
      const r = Math.floor(wide / 2 - 4)
      house(d, { x: Math.round(x + wide / 2), y0: -134, y1: Math.round(-134 + 246 * sky((x - from) / (to - from), k)), r }, k, at)
      x += wide
    }
  })
  return finish(d)
}

/* A yard that flies: arms on rails, wings of cells, and a ship begun under its deck. */
function builder(d: Draft): Make {
  const { dress, dice } = d
  const [from, to] = [X0 + 150, X1 - 134]
  const foot = frame(d, { bow: dice.whole(11, 118, 134), from, to, deck: 2 })
  const gold = dress.nature === 'desert' || dice.yes(8, 0.3)
  const split = dice.yes(9)
  const wide = dice.whole(12, 170, 240)
  const [a, b] = split ? [from + 6, from + 6 + wide] : [to - 6 - wide, to - 6]
  const [c0, c1] = split ? [b + 36, to - 20] : [from + 14, a - 36]
  for (let k = 0; k < 3; k++) {
    const y = Y + 30 + k * 48
    d.put(DEPTH.within + 3, 0.22 + k * 0.08, { x0: a, x1: b, y0: y, y1: y + 44 }, (p) => cellWing(p, a, y, b, y + 42, dress.bone, gold))
  }
  d.put(DEPTH.within + 2, 0.2, { x0: a, x1: b, y0: Y, y1: 134 }, (p) => barIn(p, (a + b) / 2, Y, (a + b) / 2, 130, 11, dress.bone[2]))
  const n = dice.whole(13, 3, 5)
  for (let k = 0; k < n; k++) {
    const x = a + 4 + k * ((b - a) / n)
    const w = (b - a) / n - 6
    d.put(DEPTH.within + 3, 0.2 + k * 0.05, { x0: x, x1: x + w, y0: -134, y1: -66 }, (p) => (k % 2 === 0 ? tank(p, { x0: x, x1: x + w, y: -98, r: 30 }, dress.second, dress.dyes.mid, dress.bone) : globe(p, x + w / 2, -98, Math.min(29, w / 2), COPPER, dress.dyes.mid)))
  }
  child(d, [c0 + 8, c1 - 8, 50, 52], 0.5)
  d.put(DEPTH.within + 1, 0.34, { x0: c0 - 10, x1: c1 + 10, y0: 108, y1: 134 }, (p) => beam(p, [c0 - 10, 120, c1 + 10, 120], 22, dress.bone))
  d.put(DEPTH.within + 1, 0.3, { x0: c0 - 12, x1: c1 + 12, y0: Y, y1: 124 }, (p) => {
    for (const x of [c0 - 10, c1 + 10]) {
      beam(p, [x, Y + 10, x, 122], 16, dress.bone, 20)
    }
  })
  for (const [k, f] of [0.2, 0.5, 0.82].entries()) {
    const x = c0 + (c1 - c0) * f
    d.put(DEPTH.within + 8, 0.44 + k * 0.08, { x0: x - 60, x1: x + 60, y0: Y - 14, y1: 30 }, (p) => {
      barIn(p, x - 15, Y, x + 15, Y, 30, dress.second[2])
      arm(p, [[x, Y + 10], [x + (k % 2 === 0 ? -34 : 34), Y + 30], [x + (k % 2 === 0 ? -10 : 8), Y + 54]], dress.bone, dress.dyes.mid)
    })
    d.light(0.6 + k * 0.05, 'round', Math.round(x), Y, 5, 5)
  }
  d.put(DEPTH.within + 3, 0.6, { x0: c0, x1: c0 + 150, y0: -136, y1: -64 }, (p) => {
    for (let k = 0; k < 5; k++) {
      crate(p, c0 + 6 + k * 27, -132, c0 + 30 + k * 27, -100 - (k % 2) * 10, k % 2 === 0 ? dress.second : GOLD, null)
    }
  })
  d.put(DEPTH.within + 5, 0.66, { x0: X0 + 40, x1: X0 + 120, y0: 30, y1: 134 }, (p) => dish(p, X0 + 84, foot - 4, 27, dress.second, -1), true)
  return finish(d)
}

/* Its shields hang before it, slab behind slab; between them stand its guns. */
function warship(d: Draft): Make {
  const { dress, dice } = d
  const [from, to] = [X0 + 156, X1 - 136]
  frame(d, { bow: 136, from, to, deck: 3 })
  const n = dice.whole(5, 3, 4)
  const w = (to - from) / n
  const tone = dress.nature === 'ice' ? FROST : dress.skin
  const slant = dice.between(6, 22, 40)
  for (let k = 0; k < n; k++) {
    const [x, x2] = [Math.round(from + k * w), Math.round(from + (k + 1) * w - 26)]
    const drop = dice.between(20 + k, 0, 20)
    const slab = d.body({
      ribs: ribsOf(x, x2, 44), top: curve([x, Y - 40], [x + slant, Y - 92], [x2, Y - 78]), foot: curve([x, Y + 6], [x + slant + 26, Y + 78 + drop], [x2, Y + 50 + drop]), tiling: 'slab', plate: 42, facets: 3,
      ink: skinInk(dress, { x0: from, x1: to, tone, plain: k !== 1, nose: k === 0 ? 20 : 0 }), ribbed: { bulge: 4, long: [-0.6, 0.6] },
    }, 3)
    const gun = x2 + 11
    d.put(DEPTH.within + 5, d.when(gun), { x0: gun - 62, x1: gun + 24, y0: Y - 100, y1: Y + 90 }, (p) => {
      barIn(p, gun, Y - 74, gun, Y + 70, 11, dress.bone[2])
      turret(p, gun, Y - 66, 15, -1, dress.second, dress.dyes.mid)
      turret(p, gun, Y + 62, 15, -1, dress.second, dress.dyes.mid)
    })
    row(d, slab, [x + 50, x2 - 14, Y + 44, 21], 0.35)
  }
  const y = 112
  d.put(DEPTH.within + 3, 0.36, { x0: 556, x1: to + 30, y0: y - 20, y1: y + 20 }, (p) => longGun(p, 566, to + 20, y, 14, dress.second, dress.dyes.mid))
  for (const x of [X0 + 110, (from + to) / 2, to]) {
    d.put(DEPTH.within + 2, 0.34, { x0: x - 8, x1: x + 8, y0: Y, y1: y }, (p) => beam(p, [x, Y, x, y], 14, dress.bone, 18))
  }
  return finish(d)
}

export const lattice = (d: Draft, purpose: Purpose): Make => ({ warship, colony, freighter, builder })[purpose](d)
