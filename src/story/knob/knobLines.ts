import { layWay, type Spot } from '../hands/weld/seam'
import { ball, line, moved, type Line, type P } from '../scan/holo/lines'
import { knobOf } from './knobSpot'

const HALF = 9.5
const BALL = 0.2
const THICK = 0.08

const flat = ({ x, y }: Spot, z: number): P => [x / HALF, -y / HALF, z]

/* A plate as it sits on her, its seam all round, and the knob where the seam was closed: a ball that stands out. */
export function knobLines(seed: number): Line[] {
  const { shape, at } = knobOf(seed)
  const way = layWay(shape)
  const edge = way.filter((_, k) => k % 2 === 0)
  const on = flat(way[Math.min(way.length - 1, Math.round(at * way.length))], THICK)
  return [
    line(0, ...[...edge, edge[0]].map((k) => flat(k, THICK))),
    line(0, ...[...edge, edge[0]].map((k) => flat(k, -THICK))),
    ...edge.filter((_, k) => k % 4 === 0).map((k) => line(0, flat(k, THICK), flat(k, -THICK))),
    ...moved(ball(BALL, 6, 3), ([x, y, z]) => [x + on[0], y + on[1], z + on[2]]).map((k): Line => ({ ...k, c: 1 })),
  ]
}
