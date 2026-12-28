import { hash, mix, TAU } from '../../base/math'
import { arc, ball, line, moved, ring, wheel, type Line, type P } from './lines'
import { knobLines } from '../../knob/knobLines'
import { shipLines } from './shipLines'
import { cloakLines, maskLines } from '../../suit/look/suitLines'
import { gleamLines, heartLines, hoopsLines, printLines } from '../../yonder/paint/yonderLines'

export type Model = 'stone' | 'plate' | 'drop' | 'sprout' | 'nose' | 'nozzle' | 'dome' | 'pod' | 'leg' | 'ship' | 'globe' | 'bands' | 'star' | 'drum' | 'knob' | 'print' | 'hoops' | 'gleam' | 'heart' | 'lens' | 'eye' | 'mask' | 'cloak'

/* Stones come in so many shapes. */
const STONES = 6
const CORNERS = 6

const BELL = [[0.34, 0.9], [0.4, 0.5], [0.24, 0.24], [0.42, -0.2], [0.66, -0.62], [0.8, -0.9]] as const
const DROP = [[0, 1], [0.14, 0.66], [0.38, 0.24], [0.6, -0.18], [0.62, -0.5], [0.4, -0.82], [0, -0.95]] as const
const NOSE = [[0, 1], [0.24, 0.84], [0.42, 0.5], [0.54, 0], [0.6, -0.6], [0.6, -0.9]] as const
const TORN = [[-1, -0.1], [-0.6, -0.55], [0.15, -0.5], [0.7, -0.62], [1, 0], [0.55, 0.5], [-0.2, 0.42], [-0.7, 0.6], [-1, -0.1]] as const

/* Three rows of corners and a peak, with a vein through it. */
function stone(seed: number): Line[] {
  const rows = [-0.62, -0.1, 0.42].map((y, j) => Array.from({ length: CORNERS }, (_, k): P => {
    const a = ((k + (j % 2) * 0.5 + (hash(seed * 31 + k * 7 + j, 1) - 0.5) * 0.4) / CORNERS) * TAU
    const r = [0.72, 0.98, 0.66][j] * (0.8 + 0.35 * hash(seed * 17 + k * 5 + j, 2))
    return [Math.cos(a) * r, y + (hash(seed * 13 + k + j * 9, 3) - 0.5) * 0.22, Math.sin(a) * r]
  }))
  const sides = rows[0].flatMap((p, k) => [line(0, p, rows[1][k], rows[2][k], [0.1, 0.8, -0.05]), line(0, rows[0][(k + 1) % CORNERS], rows[1][k])])
  return [...rows.map((r) => line(0, ...r, r[0])), ...sides, line(1, ...arc(9, (t) => [mix(-0.6, 0.6, t), Math.sin(t * 7 + seed) * 0.18, Math.cos(t * 5) * 0.2]))]
}

/* Torn from a hull: bent, with ribs. */
function plate(): Line[] {
  const bend = (x: number, z: number): number => 0.34 * x * x - 0.14 + 0.1 * z
  const side = (d: number): P[] => TORN.map(([x, z]) => [x, bend(x, z) + d, z])
  const top = side(0.09)
  const low = side(-0.09)
  const rib = (x: number): Line => line(1, ...arc(5, (t) => [x, bend(x, mix(-0.5, 0.46, t)) + 0.12, mix(-0.5, 0.46, t)]))
  return [line(0, ...top), line(0, ...low), ...top.map((q, k) => line(0, q, low[k])), ...[-0.45, 0.05, 0.5].map(rib)]
}

function leaf(k: number, at: P): Line[] {
  const a = k * 2.4
  const long = 0.86 - k * 0.09
  const side = (w: number): P[] => arc(8, (t) => {
    const d = t * long
    const u = Math.sin(t * Math.PI) * w
    return [at[0] + Math.cos(a) * d - Math.sin(a) * u, at[1] + Math.sin(t * 2.2) * 0.3, Math.sin(a) * d + Math.cos(a) * u]
  })
  return [line(0, ...side(0.2)), line(0, ...side(-0.2)), line(1, ...side(0))]
}

function sprout(): Line[] {
  const stem = (t: number): P => [Math.sin(t * 2.2) * 0.12, mix(-0.95, 0.72, t), 0]
  return [line(1, ...arc(10, stem)), line(0, ...ring(0.5, -0.95)), line(0, ...ring(0.24, -0.95)), ...Array.from({ length: 6 }, (_, k) => leaf(k, stem(0.3 + k * 0.13))).flat()]
}

/* Her nose, with a patch riveted on. */
const nose = (): Line[] => [
  ...moved(wheel(NOSE, 9, [2, 3, 4, 5]), ([x, y, z]) => [y, x, z]),
  line(2, [0.35, 0.5, 0.2], [-0.35, 0.62, 0.16], [-0.4, 0.44, 0.46], [0.3, 0.32, 0.44], [0.35, 0.5, 0.2]),
  line(2, [0.35, 0.5, 0.2], [-0.4, 0.44, 0.46]),
]

/* An engine's bell with a crack up its side. */
const nozzle = (): Line[] => [...wheel(BELL, 9, [0, 2, 3, 5]), line(2, [0.8, -0.9, 0], [0.55, -0.62, 0.24], [0.52, -0.4, -0.02], [0.3, -0.1, 0.16], [0.32, 0.1, -0.08])]

/* The window, and the seat behind it with nobody in it. */
function dome(): Line[] {
  const half = ball(0.9, 10, 5).map((k) => ({ ...k, p: k.p.filter((q) => q[1] >= -0.05) })).filter((k) => k.p.length > 1)
  const seat = (z: number): Line => line(2, [-0.3, 0.1, z], [-0.24, -0.36, z], [0.16, -0.36, z])
  return [...moved(half, ([x, y, z]) => [x, y * 0.72 - 0.4, z * 0.74]), ...moved([line(1, ...ring(0.9, 0))], ([x, , z]) => [x, -0.42, z * 0.74]), seat(0), seat(0.16), line(2, [0.16, -0.36, 0], [0.16, -0.36, 0.16]), line(2, [-0.3, 0.1, 0], [-0.3, 0.1, 0.16])]
}

const pod = (): Line[] => [...moved(ball(1, 8, 3), ([x, y, z]) => [y, x * 0.36, z * 0.36]), line(2, [0.3, 0.3, 0.16], [0.05, 0.2, 0.3], [-0.1, 0.34, 0.1], [-0.4, 0.2, 0.26])]

const leg = (): Line[] => [
  line(0, [-0.3, 0.9, 0], [0.1, 0, 0], [0.3, -0.8, 0]),
  line(0, [-0.05, 0.9, 0], [0.24, 0, 0], [0.4, -0.8, 0]),
  line(1, [0.5, 0.9, 0], [0.18, 0.05, 0]),
  ...moved([line(0, ...ring(0.4, -0.84))], ([x, y, z]) => [x + 0.35, y, z]),
  line(2, [-0.05, 0.2, 0], [0.18, 0.1, 0], [0.08, -0.06, 0], [0.34, -0.14, 0]),
]

/* A brass ring with two lugs, and glass that swells on both sides. */
const lens = (): Line[] => moved([
  line(0, ...ring(0.95, 0.12, 24)), line(0, ...ring(0.95, -0.12, 24)), line(0, ...ring(0.78, 0, 24)),
  ...[0, 1, 2].map((k): Line => line(1, ...arc(12, (t) => {
    const a = (k / 3) * Math.PI
    const d = mix(-0.76, 0.76, t)
    return [Math.cos(a) * d, 0.3 * (1 - (d / 0.76) ** 2), Math.sin(a) * d]
  }))),
  ...[1, -1].map((s): Line => line(0, [s * 0.94, 0.1, 0.14], [s * 1.2, 0, 0.1], [s * 1.2, 0, -0.1], [s * 0.94, 0.1, -0.14])),
], ([x, y, z]) => [x, z, y])

/* Her nose as it will be: the lens in a collar at its tip, and what it sees before it. */
const eye = (): Line[] => [
  ...moved(wheel(NOSE, 9, [3, 4, 5]), ([x, y, z]) => [y * 0.9 - 0.35, x * 0.9, z * 0.9]),
  ...moved([line(1, ...ring(0.42, 0.62, 20)), line(1, ...ring(0.42, 0.44, 20)), line(1, ...ring(0.3, 0.7, 16))], ([x, y, z]) => [y, x, z]),
  ...[-0.5, 0, 0.5].map((a): Line => line(1, [0.74, a * 0.3, 0], [1.2, a, 0])),
]

/* A great world with its rings. */
const bands = (): Line[] => [...ball(0.8, 5, 9), line(1, ...ring(1.12, 0, 30)), line(1, ...ring(1.2, 0, 30))]

/* A dark station: its drum, its ball, its long arm and its dish. */
const drum = (): Line[] => [
  ...moved(wheel([[0.36, -0.42], [0.42, -0.36], [0.42, 0.36], [0.36, 0.42]], 8, [0, 1, 2, 3]), ([x, y, z]) => [y + 0.2, x, z]),
  ...moved(ball(0.24, 6, 4), ([x, y, z]) => [x - 0.42, y, z]),
  ...[-0.06, 0.06].map((y) => line(0, [-0.62, y, 0], [-1.3, y, 0])),
  line(0, ...arc(6, (t) => [-0.62 - t * 0.68, t * 6 % 2 < 1 ? -0.06 : 0.06, 0])),
  line(1, [0.62, 0, 0], [0.86, -0.16, 0]),
  ...moved([line(1, ...ring(0.26, 0))], ([x, y, z]) => [0.96 + y, x - 0.2, z]),
]

const star = (): Line[] => [
  ...ball(0.7, 8, 4),
  ...Array.from({ length: 12 }, (_, k): Line => {
    const a = (k / 12) * TAU
    const b = (hash(k, 5) - 0.5) * 2
    const out = 0.95 + 0.3 * hash(k, 6)
    const at = (r: number): P => [Math.cos(b) * Math.cos(a) * r, Math.sin(b) * r, Math.cos(b) * Math.sin(a) * r]
    return line(1, at(0.78), at(out))
  }),
]

const MAKE: Record<Model, (seed: number) => Line[]> = { stone, plate, drop: () => wheel(DROP, 7, [2, 3, 4, 5]), sprout, nose, nozzle, dome, pod, leg, ship: shipLines, globe: () => ball(1, 9, 5), bands, star, drum, knob: knobLines, print: printLines, hoops: hoopsLines, lens, eye, gleam: gleamLines, heart: heartLines, mask: maskLines, cloak: cloakLines }

/* The drawings, each made when it is first wanted. */
export class Models {
  private readonly made = new Map<string, Line[]>()

  of(m: Model, seed: number): Line[] {
    const shape = m === 'stone' ? seed % STONES : m === 'knob' ? seed : 0
    const id = `${m}${shape}`
    const was = this.made.get(id)
    if (was !== undefined) {
      return was
    }
    const lines = MAKE[m](shape)
    this.made.set(id, lines)
    return lines
  }
}
