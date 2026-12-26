import type { RGB } from '../../../base/math'
import { barIn } from '../../look/yard/clip'
import { SHIP_BOX } from '../../plans/yard.constants'
import type { Make } from '../make'
import type { Purpose } from '../people'
import type { Body, BodyPlan, Cell } from '../kit/body'
import { DEPTH, type Draft } from '../kit/draft'
import { drafted } from '../kit/drafted'
import { GOLD, GROWN_BONE } from '../kit/dress.constants'
import { child, eye, garden, over, row } from '../parts/fittings'
import { curve, nosed, ribsOf } from '../kit/lines'
import { skinInk } from '../kit/marks'
import { berths, cargoOf, stow } from '../parts/loads'
import { sheet } from '../parts/rigging'
import { stern } from '../parts/stern'

const Y = -44
const X0 = SHIP_BOX.left + 20
const X1 = 1480
const TURN = Math.PI * 2

type Line = (x: number) => number
type Pt = readonly [number, number]
type Lay = Parameters<Draft['put']>[3]

/* Bands like flames, that a shell gets as it grows, and fine lines between them. */
const flames = (d: Draft, by: number, bare: number | null = null) => ({ x, v }: Cell): RGB | null => {
  const wave = Math.sin(v * 7 + 1) * 7 + Math.sin(v * 17) * 4
  const at = (((x + wave) / by) % 1 + 1) % 1
  return bare !== null && x > bare - 9 && x < bare + 100 ? null : at < 0.2 ? d.dress.dyes.mid : at < 0.27 ? d.dress.dyes.deep : null
}
const lines = ({ x, v }: Cell): readonly [number, number] => [Math.sin((x + v * v * 16) * 0.52) * 0.2, 0]

/* A body that was grown, not built. */
const grown = (d: Draft, plan: Pick<BodyPlan, 'top' | 'foot'> & Partial<BodyPlan>, x1 = X1): Body => d.body({
  ribs: ribsOf(X0, x1, 46), tiling: 'shell', plate: 52, back: true, relief: lines,
  ink: over(flames(d, 92), skinInk(d.dress, { x0: X0, x1, plain: true, tone: d.dress.skin })), ribbed: { bulge: 13, long: [-1.4, 1.4] }, ...plan,
})
const finish = (d: Draft): Make => drafted(d, { x0: X0 + 70, x1: X1 - 10, y: Y, half: 7 })
const end = (d: Draft, r: number): void => stern(d, { x: X1 - 14, y: Y, r, at: 0.5, long: 104 })

/* A thorn: broad at its root, bent, pale at its tip. */
const thorn = (d: Draft, [x, y]: Pt, [tx, ty]: Pt, wide: number): Lay => (p) => {
  const [mx, my] = [(x + tx) / 2, y + (ty - y) * 0.42]
  const side = Math.sign(tx - x)
  sheet(p, [[x - wide, y], [x + wide, y], [mx + side * wide * 0.2 + wide * 0.55, my], [tx, ty], [mx - wide * 0.7, my]], (_, j, edge) => (Math.abs(j - ty) < Math.abs(ty - y) * 0.36 ? GROWN_BONE[3] : edge < 2 ? d.dress.second[3] : (j + 400) % 9 < 1 ? d.dress.second[0] : d.dress.second[2]), [side * -0.3, ty < y ? -0.3 : 0.3, 0.85])
}

/* What the whorl opens into, as half its thickness at four places: a horn, a cone that closes, a wide bell, or a pod. */
const MOUTHS: readonly (readonly [number, number, number, number])[] = [[66, 62, 96, 104], [112, 96, 70, 58], [50, 58, 128, 156], [88, 116, 112, 70]]

/* How a thorn swells from its point: evenly, late, or at once and slim behind. */
const THORNS: readonly (readonly [number, number, number])[] = [[0.62, 1, 0.86], [0.3, 1.14, 0.98], [1.04, 0.8, 0.62]]

/* Rolled up at its bow, whorl in whorl, and straight from there on. */
function colony(d: Draft): Make {
  const { dress, dice, folk } = d
  const R = folk.between(6, 126, 172) * dice.between(5, 0.9, 1)
  const cx = X0 + R
  const pitch = folk.between(3, 0.105, 0.15)
  /* How far out it is within its whorl, and where along the whole roll. */
  const roll = (x: number, y: number): { f: number; along: number; a: number; far: number } => {
    const far = Math.max(3, Math.hypot(x - cx, y - Y))
    const a = Math.atan2(y - Y, x - cx)
    const at = Math.log(R / far) / (TURN * pitch) - a / TURN + 4
    return { f: 1 - (at % 1), along: Math.floor(at) + a / TURN, a, far }
  }
  const rolled = ({ x, y }: Cell): boolean => Math.hypot(x - cx, y - Y) < R + 1 && x < cx + R * 0.93
  const [m0, m1, m2, m3] = folk.one(4, MOUTHS)
  const cone = over(flames(d, 96, 1236), skinInk(dress, { x0: X0, x1: X1, plain: true, sign: { x: 1236, y: Y - 34, px: 8 } }))
  const body = grown(d, {
    top: (x) => (x < cx + 30 ? Y - R * Math.sqrt(Math.max(0, 1 - ((x - cx) / R) ** 2)) : curve([cx + 30, Y - R * 0.985], [cx + 150, Y - m0 - 24], [cx + 290, Y - m1], [X1 - 120, Y - m2], [X1, Y - m3])(x)),
    foot: (x) => (x < cx + 60 ? Y + R * Math.sqrt(Math.max(0, 1 - ((x - cx) / R) ** 2)) : curve([cx + 60, Y + R * 0.94], [cx + 150, Y + m0 + 18], [cx + 290, Y + m1], [X1 - 120, Y + m2], [X1, Y + m3])(x)),
    ink: (at) => {
      if (!rolled(at)) {
        return cone(at)
      }
      const { f, along, far } = roll(at.x, at.y)
      if (f * far * 0.6 < 2.4) {
        return dress.shade[0]
      }
      const q = ((along * 13 + f * 0.55 + 40) % 1)
      return q < 0.07 ? dress.dyes.deep : q < 0.36 && f > 0.34 ? dress.dyes.mid : dress.skin[q > 0.7 ? 3 : 2]
    },
    relief: (at) => {
      if (!rolled(at)) {
        return lines(at)
      }
      const { f, a } = roll(at.x, at.y)
      const s = (f - 0.42) * 1.7
      return [Math.cos(a) * s, Math.sin(a) * s, Math.sqrt(Math.max(0.12, 1 - s * s))]
    },
  })
  for (let k = 0; k < 26; k++) {
    const a = 2.6 + k * (0.24 + k * 0.006)
    const far = R * Math.exp(-pitch * a) * 0.76
    const [x, y] = [cx + Math.cos(-a) * far, Y + Math.sin(-a) * far]
    if (dice.at(200 + k) > 0.15) {
      d.window(body, 'round', Math.round(x), Math.round(y), far > 60 ? 5 : 4, far > 60 ? 5 : 4)
    }
  }
  eye(d, body, Math.round(cx), Y, 13)
  for (let k = 0; k < 3; k++) {
    garden(d, body, 990 + k * 84, Y - 14, 32, 23)
  }
  row(d, body, [950, 1440, Y + 34, 18])
  row(d, body, [1240, 1440, Y + 52, 18])
  end(d, m3 * 0.88)
  return finish(d)
}

/* Chambers of one size, larger toward its stern, toward its bow, or in its middle. */
const CHAMBERS: readonly ((t: number) => number)[] = [() => 1, (t) => 0.4 + t * 0.9, (t) => 1.3 - t * 0.9, (t) => 0.5 + 0.8 * Math.sin(t * Math.PI)]

/* How the freighters of a people follow one another: in how many chambers they bear, how far these swell, and whether an egg shines through each, or each gapes and shows its load. */
interface Laden { chambers: readonly [number, number]; slim: number; swell: number; gapes: boolean }
const LADEN: readonly (Laden | 'pods')[] = [
  { chambers: [4, 6], slim: 1, swell: 54, gapes: false }, 'pods', { chambers: [2, 3], slim: 1.1, swell: 82, gapes: true }, { chambers: [1, 1], slim: 0.9, swell: 98, gapes: true },
]

/* Chamber after chamber, and freight in each. */
function freighter(d: Draft): Make {
  const { dress, dice, folk } = d
  const way = LADEN[dice.turn(4, folk.whole(5, 0, 3))]
  if (way === 'pods') {
    return pods(d)
  }
  const { chambers, slim, swell, gapes } = way
  const n = dice.whole(1, ...chambers)
  const [a, b] = [dice.whole(3, 740, 790), 1400]
  const by = (b - a) / n
  const size = gapes ? CHAMBERS[0] : CHAMBERS[dice.turn(4, folk.whole(7, 0, 3))]
  const line: Line = (x) => {
    const base = curve([X0, 34], [a - 70, 62], [a, 66 * slim], [1180, 80 * slim], [b, 78], [X1, 84])(x) * nosed(x, X0, 60, 1)
    const u = (x - a) / by
    return base + (u < 0 || u > n ? 0 : Math.abs(Math.sin(u * Math.PI)) ** 0.8 * swell * dice.between(2, 0.86, 1.04) * size(u / n))
  }
  const bays = Math.round(by / 46)
  const fore = ribsOf(X0, a, 48).slice(0, -1)
  const ribs = [...fore, ...ribsOf(a, b, by / bays).slice(0, -1), ...ribsOf(b, X1, 44)]
  const wall = Math.min(3, Math.floor(bays * 0.26))
  const open = gapes ? (bay: number, k: number): boolean => k > 0 && k < 5 && bay >= fore.length && bay < fore.length + n * bays && (bay - fore.length) % bays >= wall && (bay - fore.length) % bays < bays - wall : undefined
  const bands = flames(d, Math.min(by / 2, 110), X1 - 72)
  const body = grown(d, { ribs, open, top: (x) => Y - line(x), foot: (x) => Y + line(x), ink: over((at) => {
    const { x } = at
    const u = ((x - a) / by) % 1
    return x > a - 4 && x < b + 4 && Math.min(u, 1 - u) * by < 8 ? dress.second[1] : bands(at)
  }, skinInk(dress, { x0: X0, x1: X1, plain: true, sign: { x: X1 - 72, y: Y - 34, px: 6 } })) })
  const load = cargoOf(d)
  for (let k = 0; k < n; k++) {
    const x = Math.round(a + (k + 0.5) * by)
    if (gapes) {
      const [half, high] = [Math.round((0.5 - wall / bays) * by) + 10, Math.round(line(x) * 0.68)]
      stow(d, load, { x0: x - half, x1: x + half, y0: Y - high, y1: Y + high, at: 0.16 + k * 0.1, z: DEPTH.within }, k)
      d.light(0.6, 'long', x, Y - high - 4, 18, 2)
      continue
    }
    const [w, h] = [Math.round(by * 0.27), Math.round(line(x) * 0.62)]
    d.put(DEPTH.on, d.when(x), { x0: x - w - 8, x1: x + w + 8, y0: Y - h - 8, y1: Y + h + 8 }, egg(d, [x, Y + 6], [w, h], k))
    d.light(d.when(x) + 0.02, 'round', x, Y + 6 + Math.round(h * 0.2), 5, 5)
  }
  eye(d, body, X0 + 62, Y - 12, 13)
  row(d, body, [X0 + 90, a - 20, Y + 24, 17])
  end(d, 72)
  return finish(d)
}

/* A bent back like a stalk, and pods under it that hang on stems of their own. */
function pods(d: Draft): Make {
  const { dress, dice } = d
  const [n, r] = [dice.whole(1, 3, 6), dice.between(2, 58, 70)]
  const mid = curve([X0, -30], [720, -96], [980, -146], [1250, -120], [X1, Y])
  const line: Line = (x) => curve([X0, 44], [X0 + 90, 74], [760, r], [1260, r * 0.94], [1390, 84], [X1, 82])(x) * nosed(x, X0, 60, 1)
  const body = grown(d, { top: (x) => mid(x) - line(x), foot: (x) => mid(x) + line(x), ink: over(flames(d, 84, X1 - 80), skinInk(dress, { x0: X0, x1: X1, plain: true, sign: { x: X1 - 80, y: Y - 40, px: 6 } })) })
  const size = CHAMBERS[dice.turn(4, 1)]
  berths(716, 1372, n, 14).forEach(([x0, x1], k) => {
    const x = Math.round((x0 + x1) / 2)
    const top = Math.round(mid(x) + line(x))
    const h = Math.round(Math.min((120 - top) / 2 - 4, 92 * Math.min(1, 0.45 + size((k + 0.5) / n) * 0.5)))
    const [w, y] = [Math.round(Math.min((x1 - x0) / 2 - 6, h * 1.1)), top + h + 12]
    d.put(DEPTH.within, 0.14 + k * 0.08, { x0: x - 26, x1: x + 26, y0: top - 20, y1: y }, thorn(d, [x, top - 14], [x + 4, y], 18))
    d.put(DEPTH.on, 0.2 + k * 0.08, { x0: x - w - 8, x1: x + w + 8, y0: y - h - 8, y1: y + h + 8 }, egg(d, [x, y], [w, h], k))
    d.light(0.4 + k * 0.08, 'round', x, y + Math.round(h * 0.2), 5, 5)
  })
  eye(d, body, X0 + 62, -56, 13)
  row(d, body, [740, 1280, -128, 20])
  end(d, 70)
  return finish(d)
}

/* An egg behind a clear skin: what is in it lies curled. */
const egg = (d: Draft, [x, y]: Pt, [w, h]: Pt, no: number): Lay => (p) => {
  const ink = no % 2 === 0 ? GOLD : [d.dress.dyes.deep, d.dress.dyes.mid, d.dress.dyes.fill, d.dress.dyes.pale]
  const { left, top, w: wide, h: high } = p.box
  for (let j = Math.max(-h - 6, top - y); j <= Math.min(h + 6, top + high - y); j++) {
    for (let i = Math.max(-w - 6, left - x); i <= Math.min(w + 6, left + wide - x); i++) {
      const [q, r] = [Math.hypot(i / (w + 6), j / (h + 6)), Math.hypot(i / w, j / h)]
      if (q > 1) {
        continue
      }
      const curl = Math.sin(Math.atan2(j, i) * 1 + r * 7 + no)
      const c = r > 1 ? d.dress.bone[3] : Math.hypot(i + w * 0.36, j + h * 0.42) < w * 0.16 ? ink[3] : r > 0.86 ? ink[0] : ink[curl > 0.55 ? 2 : curl < -0.6 ? 0 : 1]
      p.put(x + i, y + j, c, (i / w) * 0.8, (j / h) * 0.8, 0.7)
    }
  }
}

/* A long turned horn, set with thorns. */
function warship(d: Draft): Make {
  const { dress, dice, folk } = d
  const R = dice.between(1, 104, 118)
  const whorl: Line = (x) => ((((x - X0) / 940) ** 0.72 * 11) % 1 + 1) % 1
  const [t0, t1, t2] = folk.one(8, THORNS)
  const line: Line = (x) => curve([X0, 5], [t0 > 1 ? 800 : 900, R * t0], [1230, R * t1], [1400, R * t2], [X1, R * (0.3 + t2 * 0.5)])(x) * (x > 1330 ? 1 : 0.87 + 0.13 * Math.sin(whorl(x) * Math.PI))
  const block = skinInk(dress, { x0: X0, x1: X1, plain: true, sign: { x: 1364, y: Y - 36, px: 7 } })
  const body = grown(d, {
    top: (x) => Y - line(x), foot: (x) => Y + line(x),
    ink: (at) => {
      const { x, v } = at
      const t = ((((Math.max(1, x - X0 + v * 26)) / 940) ** 0.72 * 11) % 1 + 1) % 1
      return x > 1330 ? block(at) : t < 0.06 ? dress.shade[0] : t < 0.3 ? dress.dyes.mid : t < 0.36 ? dress.dyes.deep : dress.skin[t > 0.72 ? 3 : 2]
    },
    relief: ({ x, v }) => (x > 1330 ? [0, 0] : [-Math.cos(((((Math.max(1, x - X0 + v * 26)) / 940) ** 0.72 * 11) % 1) * Math.PI) * 0.55, 0]),
  })
  const n = folk.whole(5, 5, 7)
  for (let k = 0; k < n; k++) {
    const x = 860 + (k * 460) / (n - 1)
    const high = 34 + 38 * Math.sin(((k + 1) / (n + 1)) * Math.PI)
    for (const up of [-1, 1] as const) {
      const y = Y + up * (line(x) - 12)
      const tip: Pt = [x + (folk.yes(6) ? 48 : -44), Math.max(-221, Math.min(133, y + up * (high + 16)))]
      d.put(up === -1 ? DEPTH.behind + 4 : DEPTH.on + 3, 0.5 + k * 0.04, { x0: x - 60, x1: x + 60, y0: Math.min(y, tip[1]), y1: Math.max(y, tip[1]) }, thorn(d, [x, y], tip, 15))
    }
  }
  for (const [k, v] of [-0.44, 0, 0.44].entries()) {
    const x = 1290 - Math.abs(k - 1) * 20
    const y = Math.round(Y + v * R * Math.min(t0, t1) * (t0 < 0.5 ? 2 : 1))
    d.put(DEPTH.on + 4, 0.6 + k * 0.04, { x0: x - 230, x1: x + 26, y0: y - 14, y1: y + 14 }, (p) => {
      barIn(p, x - 210, y, x, y, 9, GROWN_BONE[1])
      for (let u = 0; u < 5; u++) {
        barIn(p, x - 34 - u * 38, y - 7, x - 34 - u * 38, y + 7, 6, GROWN_BONE[u % 2 === 0 ? 3 : 2])
      }
      barIn(p, x - 16, y, x + 12, y, 25, dress.second[2])
      barIn(p, x - 12, y, x + 8, y, 11, dress.dyes.mid)
    })
  }
  row(d, body, [1352, 1470, Y + 48, 17], 0.3)
  d.window(body, 'long', 1010, Y - 12, 24, 5)
  end(d, R * (0.3 + t2 * 0.5))
  return finish(d)
}

/* How the hood runs out behind: to a point, in a fat round, or with a waist before its engines. */
const HOODS: readonly (readonly [number, number, number])[] = [[166, 116, 78], [170, 158, 104], [150, 74, 100], [128, 106, 92]]

/* A hood with an open mouth: long arms reach out of it for the ship they make. */
function builder(d: Draft): Make {
  const { dress, dice, folk } = d
  const R = dice.between(1, 162, 172)
  const [t0, t1, t2] = folk.one(9, HOODS).map((t, k) => t * dice.between(2 + k, 0.82, 1))
  const lip = curve([X0, -128], [700, -132], [800, -124], [900, -86], [960, 0], [990, 96], [1010, 140])
  const body = grown(d, {
    top: (x) => curve([X0, -150], [660, -188], [860, Y - R], [1090, Y - t0], [1300, Y - t1], [X1, Y - t2])(x),
    foot: (x) => Math.min(x < 1010 ? lip(x) : 900, curve([X0, 0], [900, Y + R], [1090, Y + t0], [1300, Y + t1], [X1, Y + t2])(x)),
    ink: over(({ x, y }) => (x < 1012 && lip(x) - y < 11 ? GROWN_BONE[lip(x) - y < 4 ? 3 : 2] : null), over(flames(d, dice.between(6, 74, 134), 1080), skinInk(dress, { x0: X0, x1: X1, plain: true, sign: { x: 1080, y: Y - 40, px: 9 } }))),
  })
  child(d, [640, 910, 16, 52], 0.5)
  const reach: readonly (readonly [Pt, Pt, Pt, Pt])[] = [
    [[960, -56], [880, -98], [800, -84], [760, -34]], [[985, 30], [930, 112], [820, 122], [770, 72]], [[990, 60], [900, 150], [700, 140], [680, 62]], [[940, -76], [800, -124], [690, -112], [684, -26]],
  ]
  for (const [k, way] of reach.entries()) {
    d.put(DEPTH.within + 8, 0.42 + k * 0.05, { x0: 640, x1: 1010, y0: -130, y1: 134 }, tentacle(d, way, k))
  }
  d.put(DEPTH.within - 1, 0.24, { x0: 860, x1: 1040, y0: -130, y1: 134 }, (p) => {
    for (let k = 0; k < 9; k++) {
      const y = -96 + k * 24
      barIn(p, 905 + Math.max(0, k - 2) * 12, y, 1040, y, 12, k % 2 === 0 ? dress.dyes.deep : dress.shade[1])
    }
  })
  for (const [x, y] of [[700, -122], [780, -120], [860, -98]] as const) {
    d.light(0.62, 'long', x, y, 13, 2)
  }
  eye(d, body, 1016, Y - 72, 14)
  row(d, body, [1060, t1 < 80 ? 1200 : 1300, Y + 62, 18])
  row(d, body, [1060, t1 < 80 ? 1160 : 1260, Y + 82, 18])
  row(d, body, [690, 960, -160, 21])
  end(d, t2 * 0.9)
  return finish(d)
}

/* An arm without a joint, thinner and thinner, with pads along it. */
const tentacle = (d: Draft, [a, b, c, e]: readonly [Pt, Pt, Pt, Pt], no: number): Lay => (p) => {
  const at = (t: number, k: 0 | 1): number => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * e[k]
  for (let t = 0; t < 1; t += 0.012) {
    const [x, y] = [at(t, 0), Math.min(131, at(t, 1))]
    const r = 11 - 8 * t
    const [dx, dy] = [at(t + 0.01, 0) - x, at(t + 0.01, 1) - y]
    const far = Math.max(0.01, Math.hypot(dx, dy))
    const ink = Math.floor(t * 34) % 4 === 0 ? d.dress.dyes.mid : GROWN_BONE[no % 2 === 0 ? 2 : 1]
    for (let q = -r; q <= r; q += 0.7) {
      const s = q / r
      for (let u = 0; u < 4; u++) {
        p.put(x + (-dy / far) * q + (dx / far) * u, y + (dx / far) * q + (dy / far) * u, Math.abs(s) > 0.82 ? GROWN_BONE[1] : ink, (-dy / far) * s, (dx / far) * s, Math.sqrt(1 - s * s))
      }
    }
  }
}

export const shell = (d: Draft, purpose: Purpose): Make => ({ warship, colony, freighter, builder })[purpose](d)
