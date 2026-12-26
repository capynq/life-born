import type { Cell } from '../land/here'
import { LEAN } from './danger.constants'
import type { Rock } from './rock'

export interface Spot {
  x: number
  y: number
}

/* What is seen of the ground: half of it in cells, and how large a cell is. */
export interface Sight {
  half: Spot
  z: number
}

/* Where the picture has its middle, and how near it may be. */
export interface Lean extends Cell {
  fits: number
}

const mid = (a: number, b: number): number => (a + b) / 2

const spanOf = (all: readonly number[]): [number, number] => [Math.min(...all), Math.max(...all)]

/* `least` to `most` is within the picture, if it is large enough for that, and `him` always is. */
function held(x: number, [least, most]: [number, number], him: number, half: number, edge: number): number {
  const both = Math.max(most - half + edge, Math.min(least + half - edge, x))
  return Math.max(him - half + edge, Math.min(him + half - edge, both))
}

/* Where the picture has its middle, so that he, the spot and the rock are all in it; he always is. From near it gives way until he, the spot and the last of the rock's way are. All in the ground's picture. */
export function leanOf(him: Spot, rock: Rock, { half, z }: Sight): Lean {
  const { spot, first } = rock
  const last = LEAN.last / rock.high
  const must = [him, spot, { x: spot.x + (first.x - spot.x) * last, y: spot.y + (first.y - spot.y) * last }]
  const all = [...must, rock.flung ? rock.seen : first]
  const [xs, ys] = [spanOf(must.map((k) => k.x)), spanOf(must.map((k) => k.y))]
  const edge = LEAN.edge / z
  const fits = Math.floor(Math.min((half.x * z - LEAN.edge) / (xs[1] - xs[0]), (half.y * z - LEAN.edge) / (ys[1] - ys[0])) * 2)
  return { col: held(mid(...spanOf(all.map((k) => k.x))), xs, him.x, half.x, edge), row: held(mid(...spanOf(all.map((k) => k.y))), ys, him.y, half.y, edge), fits }
}
