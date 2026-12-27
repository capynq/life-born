import { inWreck, type Wreck } from '../../hands/yard/yard'
import { FORE, WET } from '../../land/ground/ground.constants'
import { turnTo } from '../../base/math'
import type { Cell, Here } from '../../land/here'
import { inHomes, overHomes } from '../../village/homes'
import { apart } from '../../village/lay/lie'
import type { Beast } from './beast'
import { FOOTING, ROUND, TURNS } from './herd.constants'

/* What a beast has to go round: the ground, the houses on it, his ship where she stands and the old one. */
export interface Land {
  readonly here: Here
  readonly ship: Cell | null
  readonly wreck: Wreck | null
  /* The deepest water it goes into; without it, all that is not deep. */
  readonly wades?: number
}

/* Over the end of this ground it stands still. */
export const isOff = ({ here }: Land, at: Cell): boolean => here.at(at.col, at.row) < 0

/* Whether a beast could be there at all: on the ground, out of deep water and of every house. */
export function stands({ here, ship, wreck, wades }: Land, at: Cell): boolean {
  const g = here.ground
  const wet = here.wet(at.col, at.row)
  return g !== null && at.col > FOOTING.rim && at.row > FOOTING.top && at.col < g.w - FOOTING.rim && at.row < g.h - FOOTING.rim && (wades === undefined ? wet < WET.deep : wet <= wades) && !here.lost(at.col, at.row) && !inHomes(g.hamlets, at) && !inWreck(wreck, at.col, at.row, FOOTING.wreck) && (ship === null || apart(at, ship) > FOOTING.ship)
}

/* Whether it is a place to graze at: dry, clear of all that is sown, and not under a tree where no one sees it. */
export const isPasture = (land: Land, at: Cell): boolean => stands(land, at) && land.here.wet(at.col, at.row) === 0 && !overHomes(land.here.ground?.hamlets ?? [], at, FOOTING.homes) && land.here.crown(at.col, at.row) - land.here.height(at.col, at.row) < FOOTING.crown

/* Whether it can take the next step: a step up or down is not too high for it. One that is caught where none can be may always go on: it makes for the nearest good ground. */
export function steps(land: Land, from: Cell, at: Cell): boolean {
  const { here } = land
  return !stands(land, from) || (stands(land, at) && Math.abs(here.height(at.col, at.row) - here.height(from.col, from.row)) <= FOOTING.step)
}

const ahead = (from: Cell, way: number, far: number): Cell => ({ col: from.col + Math.cos(way) * far, row: from.row + Math.sin(way) * far * FORE })

/* Whether nothing bars the way between two places near each other: a slope is walked cell by cell. */
export function isOpen(land: Land, a: Cell, b: Cell): boolean {
  const n = Math.max(1, Math.ceil(apart(a, b)))
  let from = a
  for (let k = 1; k <= n; k++) {
    const at = { col: a.col + ((b.col - a.col) * k) / n, row: a.row + ((b.row - a.row) * k) / n }
    if (!stands(land, at) || !steps(land, from, at)) {
      return false
    }
    from = at
  }
  return true
}

/* The way nearest to the one it wants that it can go for a while; null where it is shut in, and then it looks for a way out no farther than some cells. It goes round a thing on the side it began, and does not turn to and fro. */
export function wayRound(land: Land, who: Beast, wants: number, sees: number): number | null {
  const { round } = who
  const far = who.shut > FOOTING.shut ? Math.min(sees, ROUND.close) : sees
  /* The first cell in small steps: the corner of a wall bars one that stands against it, though a cell on all is free. */
  const free = (k: number, side: number): boolean => {
    const way = wants + k * side
    return ROUND.first.every((s) => steps(land, who, ahead(who, way, s))) && isOpen(land, who, ahead(who, way, k < round.turn ? far * ROUND.wider : far))
  }
  const on = (side: number): number | undefined => TURNS.find((k) => free(k, side))
  let { side } = round
  let turn: number | undefined
  if (side === 0) {
    const [left, right] = [on(-1), on(1)]
    const near = Math.sign(turnTo(wants, who.yaw)) || 1
    side = left === undefined || (right !== undefined && (right < left || (right === left && near > 0))) ? 1 : -1
    turn = side > 0 ? right : left
  } else {
    turn = on(side)
    if (turn === undefined) {
      side = -side
      turn = on(side)
    }
  }
  if (turn === undefined) {
    return null
  }
  round.turn = turn
  if (turn > 0) {
    round.side = side
    round.s = ROUND.keeps
  }
  return wants + turn * side
}

/* How deep one of so many cells of leg stands in the water. */
export const sunkIn = (wet: number, leg: number): number => (wet === WET.land ? 0 : wet === WET.shallow ? 1 : wet === WET.knee ? leg * 0.45 : leg * 1.15)
