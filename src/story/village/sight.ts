import { MAP } from '../land/spot'
import type { Lore } from '../lore/lore'
import type { People, Village } from './village'
import { HEARD_OF, IN_SIGHT, NEAR_CLICK, ROOMY } from './village.constants'

/* He may know that people live where he does not see them: once he flew low over a land, or his road has come so far. */
export function heardOf(lore: Pick<Lore, 'did' | 'times'>, low: boolean): boolean {
  if (low && lore.times(HEARD_OF[0]) === 0) {
    lore.did(HEARD_OF[0])
  }
  return HEARD_OF.some((k) => lore.times(k) > 0)
}

/* Cells of the map from one to another, the short way round the world. */
export function cellsApart(a: number, b: number): { cols: number; rows: number } {
  const turn = Math.abs((a % MAP.cols) - (b % MAP.cols))
  return { cols: Math.min(turn, MAP.cols - turn), rows: Math.abs(Math.floor(a / MAP.cols) - Math.floor(b / MAP.cols)) }
}

/* The villages of a world from the nearest to a cell to the furthest. */
function byDistance(villages: readonly Village[], cell: number): Village[] {
  const far = (v: Village): number => {
    const { cols, rows } = cellsApart(v.cell, cell)
    return Math.hypot(cols, rows)
  }
  return [...villages].sort((a, b) => far(a) - far(b))
}

/* How much of the land about a cell is no place to live: near 1 on an islet, 0 in open country. */
function cramped({ hab }: People['land'], cell: number): number {
  const col = cell % MAP.cols
  const row = Math.floor(cell / MAP.cols)
  let bare = 0
  for (let dy = -ROOMY.rows; dy <= ROOMY.rows; dy++) {
    for (let dx = -ROOMY.cols; dx <= ROOMY.cols; dx++) {
      const y = row + dy
      bare += y >= 0 && y < MAP.rows && hab[y * MAP.cols + ((col + dx + MAP.cols) % MAP.cols)] > 0 ? 0 : 1
    }
  }
  return bare / ((ROOMY.cols * 2 + 1) * (ROOMY.rows * 2 + 1))
}

/* The villages to go to from a cell, the best first: near, and with room about them for her to set down. Where nobody lives any more it is what they left. */
export function toVisit({ villages, ruins, land }: People, cell: number): Village[] {
  const cost = (v: Village): number => {
    const { cols, rows } = cellsApart(v.cell, cell)
    return Math.hypot(cols, rows) + cramped(land, v.cell) * ROOMY.worth
  }
  return [...(villages.length > 0 ? villages : ruins)].sort((a, b) => cost(a) - cost(b))
}

/* The villages that stand on the ground made about a cell, the nearest first. */
export const inSight = (villages: readonly Village[], spot: number): Village[] => byDistance(villages, spot).filter((v) => cellsApart(v.cell, spot).cols <= IN_SIGHT.cols && cellsApart(v.cell, spot).rows <= IN_SIGHT.rows)

/* The village one meant who pointed at a cell, if there is one near it. */
export function villageBy(people: People | null, cell: number): Village | null {
  const near = (v: Village): boolean => {
    const { cols, rows } = cellsApart(v.cell, cell)
    return Math.hypot(cols, rows) <= NEAR_CLICK
  }
  return people === null ? null : (toVisit(people, cell).find(near) ?? null)
}
