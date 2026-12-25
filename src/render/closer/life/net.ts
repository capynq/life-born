import type { Landform } from '../land/landform'
import type { TownPlan } from '../plan/lots'
import { QUARTER, WAY } from '../plan/streets.constants'
import type { Way } from '../plan/streets'
import { lanesOf } from './lanes'
import { DECK, NEVER_NEEDED } from './life.constants'

/* The streets of a town as those who walk them need them: points that each lead on (`up`) to the market, which is point 0. From any two points the way between them is up to where their ways meet and down again. */
export interface CityNet {
  count: number
  x: Float32Array
  y: Float32Array
  /* How high the road lies, in picture pixels. */
  z: Uint8Array
  kind: Uint8Array
  /* The number of houses that brings the road here. */
  need: Uint16Array
  up: Int16Array
  /* Points between here and the market. */
  deep: Uint16Array
  /* Per lot: the point before its door (-1 for none), its door, and its quarter. */
  door: Int16Array
  doorX: Float32Array
  doorY: Float32Array
  quarter: Uint8Array
  /* The far ends of the great roads. */
  gates: Int16Array
  /* The points nearest to the new town's place and the parks (-1 for one no road comes near). */
  greens: Int16Array
  /* Ways over the water, from the harbour out: x, y, x, y. */
  lanes: Float32Array[]
}

const country = (way: Way): boolean => way.kind === WAY.main || way.kind === WAY.grand

/* The nearest point of the streets laid so far, within reach. */
function nearest(x: readonly number[], y: readonly number[], upTo: number, px: number, py: number, reach: number): number {
  let best = reach ** 2
  let at = -1
  for (let k = 0; k < upTo; k++) {
    const d = (x[k] - px) ** 2 + (y[k] - py) ** 2
    if (d < best) {
      best = d
      at = k
    }
  }
  return at
}

export function netOf(land: Landform, plan: TownPlan): CityNet {
  const { ways, lots, centre } = plan
  const x = [centre.x]
  const y = [centre.y]
  const z = [Math.round(land.height(centre.x, centre.y))]
  const kind: number[] = [WAY.main]
  const need = [1]
  const up = [-1]
  const deep = [0]
  const first = new Int32Array(ways.length).fill(-1)
  /* A way follows the one it leaves, and the quays come last: they start at the water, not at a street. */
  const order = ways.map((_, k) => k).filter((k) => ways[k].kind !== WAY.ring).sort((a, b) => Number(ways[a].kind === WAY.quay) - Number(ways[b].kind === WAY.quay) || a - b)
  for (const w of order) {
    const way = ways[w]
    const parent = way.from >= 0 ? (first[way.from] < 0 ? -1 : first[way.from] + way.joint) : way.kind === WAY.quay ? nearest(x, y, x.length, way.x[0], way.y[0], 14) : 0
    if (parent < 0) {
      continue
    }
    first[w] = x.length
    for (let k = 0; k < way.x.length; k++) {
      const from = k === 0 ? parent : x.length - 1
      x.push(way.x[k])
      y.push(way.y[k])
      z.push(way.over[k] || land.isWater(way.x[k], way.y[k]) ? DECK : Math.max(0, Math.round(land.height(way.x[k], way.y[k]))))
      kind.push(way.kind)
      need.push(way.need[k] > 0 ? way.need[k] : country(way) && !land.shelf ? 1 : NEVER_NEEDED)
      up.push(from)
      deep.push(deep[from] + 1)
    }
  }
  const door = Int16Array.from(lots, (l) => (first[l.way] < 0 ? -1 : first[l.way] + l.at))
  const gates = ways.flatMap((way, w) => (country(way) && first[w] >= 0 && !ways.some((v) => country(v) && v.from === w) ? [first[w] + way.x.length - 1] : []))
  const greens = [plan.crown, ...plan.parks].map((c) => nearest(x, y, x.length, c.x, c.y, c.r + 8))
  return {
    count: x.length, x: Float32Array.from(x), y: Float32Array.from(y), z: Uint8Array.from(z), kind: Uint8Array.from(kind), need: Uint16Array.from(need), up: Int16Array.from(up), deep: Uint16Array.from(deep), door,
    doorX: Float32Array.from(lots, (l) => l.x + l.uy * l.hd * (l.quarter === QUARTER.villas ? 0.6 : 0.9)), doorY: Float32Array.from(lots, (l) => l.y - l.ux * l.hd * (l.quarter === QUARTER.villas ? 0.6 : 0.9)),
    quarter: Uint8Array.from(lots, (l) => l.quarter), gates: Int16Array.from(gates), greens: Int16Array.from(greens), lanes: land.deep ? [] : lanesOf(land, plan),
  }
}
