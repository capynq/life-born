import { boards } from '../../hands/press/reach'
import { toolDeed } from '../../hands/press/tool'
import type { Cue } from '../../hints/cue'
import type { Placing } from '../../hints/placing'
import { WET } from '../../land/ground/ground.constants'
import type { LandScene } from '../../land/landScene'
import { apart } from '../../village/lay/lie'
import { CHARGE } from '../rod.constants'
import { TELLS } from './hints.constants'

/* No iron stands so near him that the spark would leap back, and no water he stands in carries it to him. */
function isClear({ works: { hands }, afoot: { pilot }, here }: LandScene): boolean {
  return here.wet(pilot.col, pilot.row) <= WET.land && !hands.answerers.around('shock', pilot, TELLS.clear).some((k) => k.metal === true)
}

/* With the rod in hand and light in it: by a dead lamp, where the spark reaches it and spares him. */
export function wakes(land: LandScene, at: Placing): Cue | null {
  const { works: { hands }, currents: { lamps }, afoot: { pilot } } = land
  const isDue = hands.rod.full >= CHARGE.full && toolDeed(hands).does === 'rod' && hands.nearby.thing === null && !boards(hands)
  return isDue && lamps.some((k) => k.lit === 0 && apart(k, pilot) < TELLS.near) && isClear(land) ? at.overHim('shock') : null
}
