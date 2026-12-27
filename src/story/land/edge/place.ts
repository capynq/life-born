import type { Place } from '../../../render/closer/land/landform'
import { CELL } from '../../../render/closer/land/landform.constants'
import { hash32 } from '../../../sim/rng'
import { FORE, FRAME, WIDER } from '../ground/ground.constants'
import { isPool, type GroundWorld } from '../ground/groundWorld'
import { carries, siteAt, spotsAbout } from '../ground/site'
import { CARRIES, ROUNDS, SHAPED } from './edge.constants'
import { colOf, cornerOf, realCell, rowOf, shiftOf } from './spots'

const SALT = 0x776f726c

/* Half the width of the rivers through the cells about a place: small where one springs, wide where much water runs. */
function halvesOf({ climate: { river, downstream } }: GroundWorld, cells: Int32Array): Float32Array {
  const fed = new Uint8Array(river.length)
  downstream.forEach((next, c) => {
    if (next >= 0 && carries(river[c])) {
      fed[next] = 1
    }
  })
  return Float32Array.from(cells, (c) => (carries(river[c]) && fed[c] === 0 ? CARRIES.spring : river[c] === 2 ? CARRIES.less : CARRIES.more))
}

/* Where the land about a spot lies in its world, so that it goes on into the land beside it. `isle`: the spot she came down on, dry in its middle even in the open sea. `worked`: spots whose middle is dry where they are land. Whichever ground of the world one asks from, these are the same. */
export function placeFor(world: GroundWorld, spot: number, isle: number | null, worked: readonly number[] = []): Place {
  const corner = cornerOf(spot)
  const id = spotsAbout(spot, SHAPED)
  const cells = id.map(realCell)
  const isLand = (k: number): boolean => !isPool(world, realCell(k))
  const keeps = [...new Set(worked)].filter((k) => k !== isle && isLand(k)).concat(isle ?? []).map((k) => shiftOf(spot, k)).filter(({ col, row }) => Math.abs(col) < FRAME.w && Math.abs(row) < FRAME.h)
  return {
    seed: hash32(world.surface.seed, SALT),
    x: corner.col / WIDER, y: corner.row / FORE / WIDER,
    col: colOf(spot), row: rowOf(spot),
    site: siteAt(world, spot, SHAPED), ...SHAPED,
    id, half: halvesOf(world, cells),
    around: { x: ROUNDS.cols * CELL, y: ROUNDS.rows * CELL },
    keeps: keeps.map(({ col, row }) => ({ x: col / WIDER, y: row / FORE / WIDER })),
  }
}
