import type { Hands } from '../hands/hands'
import { seenAt } from '../hands/bench'
import { GLAD } from '../hands/things/inks.constants'
import type { Tossed } from '../hands/things/load'
import type { Cell } from '../land/here'
import { DOFFS, GARBS, type Garb } from './suit.constants'
import { shapeOf } from './suit'

const LAID: Tossed = { z: 6, vc: 0, vr: 0, vz: 10 }

/* A piece leaves him and lies there; where he stands is firm, so that is told at once. */
function laid({ gear: { suit }, bench: { yard: { key }, pilot }, loose }: Hands, garb: Garb, at: Cell, air: Tossed): void {
  if (key === null) {
    return
  }
  suit.lay(garb, key, pilot)
  loose.toss({ kind: garb, id: GARBS[garb].id, shape: garb === 'cloak' ? shapeOf(suit.patches) : 0 }, at, air, { out: true })
}

/* He puts on what lay there, and what he wore of that kind lies there instead. */
export function puts(h: Hands, garb: Garb, at: Cell): void {
  const { bench: { pilot, here }, gear: { suit }, loose } = h
  const was = suit.wear(garb)
  pilot.stop()
  pilot.goal = null
  loose.cheer({ x: pilot.col, y: seenAt(here, at) - 6 }, pilot.row + 1, 8, 26, GLAD)
  if (was !== null) {
    laid(h, was, at, { ...LAID })
  }
}

/* Which way it goes from him: before him, or the nearest way to that where it comes to lie on level ground and not on a roof or in the water; null: at his feet. */
function wayOff({ bench: { pilot, here } }: Hands): number | null {
  const high = here.height(pilot.col, pilot.row)
  const isLevel = (a: number): boolean => [-1, 0, 1].every((n) => {
    const [col, row] = [pilot.col + Math.cos(a) * DOFFS.by + n * DOFFS.half, pilot.row + 1 + Math.sin(a) * DOFFS.by * 0.66]
    return here.at(col, row) >= 0 && here.wet(col, row) === 0 && Math.abs(here.height(col, row) - high) <= DOFFS.even
  })
  return [0, 1, -1, 2, -2, 3, -3, 4].map((n) => pilot.look + (n * Math.PI) / 4).find(isLevel) ?? null
}

/* Takes the mask off his face: it lies before him, and E puts it on again. Null where he wears none or can not now. */
export function sheds(h: Hands): (() => void) | null {
  const { bench: { pilot, yard }, gear: { suit } } = h
  if (!suit.wears('mask') || yard.key === null || pilot.aloft || pilot.sits || pilot.climb > 0) {
    return null
  }
  return () => {
    const way = wayOff(h)
    const [x, y] = way === null ? [0, 0] : [Math.cos(way), Math.sin(way)]
    laid(h, 'mask', { col: pilot.col + x * 3, row: pilot.row + 1 }, { z: DOFFS.z, vc: x * DOFFS.out, vr: y * DOFFS.out * 0.66, vz: DOFFS.up })
  }
}
