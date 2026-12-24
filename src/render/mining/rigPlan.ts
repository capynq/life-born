import { hash32 } from '../../sim/rng'
import type { BeltSpec } from '../../systems/types'
import { C } from '../palette'
import { STATE } from '../stations/stations.constants'
import { BELT_LOOK } from '../systemSpace.constants'
import { DEAD_MARK, MARK_PX, RIG_PLAN_PX } from './mining.constants'
import type { Sheet } from './miningPicture'

/* A rig on a rock of a belt (LB-143): the rock cut open on one side, and on it a deck in the people's colour with a derrick, its lamp and a panel. */

const SECTORS = 7
const UNIT = 1 / 4294967296

function rock({ pen, lx, ly }: Sheet, kind: BeltSpec['kind'], seed: number): void {
  const { w } = pen
  const look = BELT_LOOK[kind]
  const rx = w * 0.5
  const ry = w * 0.34
  const cut = (hash32(seed, 3) & 1) === 0 ? -1 : 1
  for (let j = -Math.ceil(ry); j <= Math.ceil(ry); j++) {
    for (let i = -Math.ceil(rx); i <= Math.ceil(rx); i++) {
      const u = i / rx
      const v = j / ry
      const sector = Math.floor(((Math.atan2(v, u) / Math.PI + 1) / 2) * SECTORS) % SECTORS
      if (u * u + v * v > 0.78 + 0.34 * hash32(seed, 10 + sector) * UNIT) {
        continue
      }
      const facing = u * lx + v * ly
      const open = cut * u > 0.3 && cut * u < 0.8 && v < 0.1 && v > -0.55
      pen.dot(i, j + w * 0.18, open ? (((i + j) & 1) === 0 ? C.ochre : look.dark) : facing > 0.42 ? look.face : facing > -0.1 ? look.lit : facing > -0.6 ? look.mid : look.dark)
    }
  }
}

export function rigPlan(kind: BeltSpec['kind'], state: number, seed: number): (s: Sheet) => void {
  return (s) => {
    const { pen } = s
    const { w } = pen
    const live = state === STATE.live
    if (w < RIG_PLAN_PX) {
      if (w >= MARK_PX) {
        const look = BELT_LOOK[kind]
        pen.dot(-1, 0, look.lit)
        pen.dot(0, 0, look.face)
        pen.dot(1, 0, look.lit)
        pen.dot(0, 1, look.mid)
        pen.dot(0, -1, live ? pen.trim[0] : DEAD_MARK)
      } else {
        pen.dot(0, 0, live ? pen.trim[0] : DEAD_MARK)
      }
      return
    }
    rock(s, kind, seed)
    const deck = Math.round(-w * 0.16)
    const wide = Math.max(3, Math.round(w * 0.5))
    const top = Math.round(-w * 0.58)
    const x = Math.round(((hash32(seed, 4) & 1) === 0 ? -0.1 : 0.1) * w)
    pen.box(x - Math.floor(wide / 2), deck, wide, Math.max(1, Math.round(w * 0.12)), pen.trim)
    pen.strut(x - Math.round(w * 0.16), deck - 1, x, top, 1)
    pen.strut(x + Math.round(w * 0.16), deck - 1, x, top, 2)
    if (w >= 8) {
      pen.strut(x - 1, deck - 2, x + 1, deck - 2, 0)
      pen.panels(x + (x > 0 ? -Math.floor(wide / 2) - 2 : Math.floor(wide / 2)), deck - 2, 2, 2)
    }
    pen.lamp(x, top - 1)
  }
}
