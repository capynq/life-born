import { wayTo } from '../land/edge/spots'
import { FORE, FRAME } from '../land/ground/ground.constants'
import type { Cell } from '../land/here'
import { MAP } from '../land/spot'
import type { Lore } from '../lore/lore'
import { BOAT } from './folk/folk.constants'
import type { Hamlet, People, Village } from './village'
import { AIR, HEARD_OF, IN_SIGHT, NEAR_CLICK, ROOMY, RUINS, SENDS } from './village.constants'

/* He may know that people live where he does not see them: once he flew low over a land, or his road has come so far. */
export function heardOf(lore: Pick<Lore, 'did' | 'times'>, low: boolean): boolean {
  if (low && lore.times(HEARD_OF[0]) === 0) {
    lore.did(HEARD_OF[0])
  }
  return HEARD_OF.some((k) => lore.times(k) > 0)
}

/* Cells of the map from one to another, the short way round the world. */
export function cellsApart(a: number, b: number): { cols: number; rows: number } {
  const { cols, rows } = wayTo(a, b)
  return { cols: Math.abs(cols), rows: Math.abs(rows) }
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

const within = (a: number, b: number, most: { cols: number; rows: number }): boolean => {
  const { cols, rows } = cellsApart(a, b)
  return cols <= most.cols && rows <= most.rows
}

/* The villages that stand on the ground made about a cell, the nearest first. */
export const inSight = (villages: readonly Village[], spot: number): Village[] => byDistance(villages, spot).filter((v) => within(v.cell, spot, IN_SIGHT))

/* Those of which anything may show there, the oldest first: in that order each takes its room, from whichever ground it is seen. */
export const sending = (villages: readonly Village[], spot: number): Village[] => villages.filter((v) => within(v.cell, spot, SENDS)).sort((a, b) => a.id - b.id)

/* Only so many fallen towns lie near one another, the first of them: the same ones from every ground. */
export const fewOf = (ruins: readonly Village[]): Village[] => ruins.filter((v) => ruins.filter((k) => k.id < v.id && within(k.cell, v.cell, IN_SIGHT)).length < RUINS.most)

const past = (v: number, all: number): number => Math.max(-v, v - all, 0)

/* How far over the end of a ground a place lies, 0 on it. */
export const outBy = ({ col, row }: Cell): number => Math.hypot(past(col, FRAME.w), past(row, FRAME.h) / FORE)

/* Whether something that stands there can be seen from the ground, with its light and its smoke. */
const isAbout = ({ col, row }: Cell, r: number): boolean => past(col, FRAME.w) < r + AIR.side && row > -r - AIR.top && row < FRAME.h + r + AIR.foot

/* Whether anything of a village shows on the ground, its boats too. */
export const isShown = ({ hearth, huts, plots, water, keepsakes }: Hamlet): boolean => isAbout(hearth, 0) || huts.some((k) => isAbout(k, k.r)) || plots.some((p) => outBy(p) < p.long) || (keepsakes?.garden != null && outBy(keepsakes.garden) < keepsakes.garden.long) || (water !== null && outBy(water) < BOAT.to)

/* The village one meant who pointed at a cell, if there is one near it. */
export function villageBy(people: People | null, cell: number): Village | null {
  const near = (v: Village): boolean => {
    const { cols, rows } = cellsApart(v.cell, cell)
    return Math.hypot(cols, rows) <= NEAR_CLICK
  }
  return people === null ? null : (toVisit(people, cell).find(near) ?? null)
}
