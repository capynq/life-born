import { wayTo } from '../../beasts/herd/beast'
import type { Cue, Toward } from '../../hints/cue'
import { GROUND_CUE } from '../../hints/hints.constants'
import type { Placing } from '../../hints/placing'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { LandScene } from '../../land/landScene'
import { ASIDE } from './hints.constants'

const WAYS: Readonly<Record<Toward, readonly [number, number]>> = { w: [0, -FORE], s: [0, FORE], a: [-1, 0], d: [1, 0] }

/* Across the way it comes, where he can walk. */
function sideOf({ afoot: { pilot, floor } }: LandScene, from: Cell): Toward {
  const a = wayTo(from, pilot)
  const [one, other]: readonly Toward[] = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? ['s', 'w'] : ['d', 'a']
  const free = (key: Toward): boolean => floor.line(pilot, { col: pilot.col + WAYS[key][0] * ASIDE.clear, row: pilot.row + WAYS[key][1] * ASIDE.clear }) < Infinity
  return free(one) || !free(other) ? one : other
}

/* One creeps up behind him, or crouches before its leap: the key that takes him out of its way. Its picture comes while there is still time to look at it; who has done it is told no more than the key, and only as it crouches. */
export function aside(land: LandScene, at: Placing): Cue | null {
  const { hunters: { near, hunt }, ports: { finds: { lore } } } = land
  const done = lore.times('aside')
  const winds = near !== null && hunt?.busy(near) === true
  if (near === null || done >= ASIDE.knows || (done >= ASIDE.learns && !winds)) {
    return null
  }
  const cue = at.overHim('aside')
  /* The picture stands on the other side of him than the one that comes. */
  const above = Math.sin(wayTo(land.afoot.pilot, near)) < ASIDE.above
  return { ...cue, ...(above ? { hang: cue.y + GROUND_CUE.pilot + GROUND_CUE.sheet.hang - GROUND_CUE.under / 2 } : {}), need: 'now', still: done >= ASIDE.learns, toward: sideOf(land, near) }
}
