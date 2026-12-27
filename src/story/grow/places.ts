import type { RigPrep } from '../../render/closeBodyRig'
import { TERRAIN } from '../../surface/terrain'
import { hash } from '../base/math'
import { lumpsOf } from '../hands/yard/lumps'
import { isAirless, isOpenWater, type GroundWorld } from '../land/ground/groundWorld'
import { landingCell } from '../land/ground/shore'
import { PLACE, VEINS, type MARKS } from './grow.constants'

const LOW: readonly number[] = [TERRAIN.deepWater, TERRAIN.shallowWater, TERRAIN.lava]

export type PlaceKind = keyof typeof MARKS

/* What is worth coming down for, at a cell of the world's map. */
export interface Place {
  kind: PlaceKind
  cell: number
}

/* How far two cells lie apart; the map goes round. */
export function mapWay(a: number, b: number, cols: number): number {
  const across = Math.abs((a % cols) - (b % cols))
  return Math.hypot(Math.min(across, cols - across), Math.floor(a / cols) - Math.floor(b / cols))
}

/* The first `n` cells of a scatter over the map that will do, each a way off from the others. */
function scatter({ surface: { cols, rows, seed } }: Pick<GroundWorld, 'surface'>, salt: number, n: number, good: (cell: number) => number | null): number[] {
  const out: number[] = []
  for (let k = 0; k < PLACE.tries && out.length < n; k++) {
    const row = Math.floor(rows * (PLACE.from + (PLACE.to - PLACE.from) * hash(seed + k, salt)))
    const cell = good(row * cols + Math.floor(hash(seed + k, salt + 1) * cols))
    if (cell !== null && out.every((q) => mapWay(q, cell, cols) > PLACE.apart)) {
      out.push(cell)
    }
  }
  return out
}

/* Where water, iron and gleaming things lie on a world: the same for the globe that shows it and for the ground one comes down on. Iron and what gleams depend on nothing that a season or a warmer star could change. */
export function placesOf(world: Pick<GroundWorld, 'surface' | 'climate'>, prep: Pick<RigPrep, 'look'>): Place[] {
  const { cols, terrain } = world.surface
  const iron = scatter(world, 511, VEINS.each * lumpsOf(prep, isAirless(world.surface)) + VEINS.more, (cell) => (LOW.includes(terrain[cell]) ? null : cell))
  const wet = terrain.some((_, cell) => isOpenWater(world, cell))
  const water = !wet ? [] : scatter(world, 521, PLACE.water, (asked) => {
    const cell = landingCell(world, asked)
    return [1, -1, cols, -cols].some((d) => isOpenWater(world, cell + d)) && iron.every((q) => mapWay(q, cell, cols) > PLACE.near) ? cell : null
  })
  return [...iron.map((cell): Place => ({ kind: 'iron', cell })), ...water.map((cell): Place => ({ kind: 'water', cell }))]
}

/* Dry places all over a world, on one of which the old ship lies. */
export const bedsOf = (world: Pick<GroundWorld, 'surface' | 'climate'>): number[] => scatter(world, 541, PLACE.beds, (asked) => landingCell(world, asked))

/* The place that lies nearest to a cell, no further off than `within`. */
export function placeBy(places: readonly Place[], cell: number, cols: number, within: number = PLACE.near): Place | null {
  const near = places.filter((k) => mapWay(k.cell, cell, cols) <= within)
  return near.reduce<Place | null>((best, k) => (best === null || mapWay(k.cell, cell, cols) < mapWay(best.cell, cell, cols) ? k : best), null)
}

/* Where a click on a marked disc comes down: by the mark that is meant, unless `home` lies nearer still; null where no mark is. */
export function markBy(places: readonly Place[], cell: number, cols: number, home: number | null): number | null {
  const place = placeBy(places, cell, cols)
  return place === null || (home !== null && mapWay(home, cell, cols) <= mapWay(place.cell, cell, cols)) ? null : place.cell
}
