import type { Cue } from '../../hints/cue'
import { GROUND_CUE } from '../../hints/hints.constants'
import { byTool } from '../../hints/near/byTool'
import type { Placing } from '../../hints/placing'
import type { LandScene } from '../../land/landScene'
import { apart } from '../../village/lay/lie'
import { LEAN } from '../river.constants'

/* What holds a lake back near him: to it, and then a push or his flame. */
export function dam({ rivers: { stone }, afoot: { pilot }, works }: LandScene, at: Placing): Cue | null {
  if (stone === null || stone.open || works.hands.held.item !== null || apart(stone.at, pilot) > LEAN.seen) {
    return null
  }
  const cue: Cue = { ...at.byThing(stone.ice ? 'crack' : 'turn', stone.at, GROUND_CUE.dam), off: Math.max(0, apart(stone.at, pilot) - LEAN.stands), far: false, ...(stone.ice || pilot.gloved ? {} : { film: 'lean' }) }
  if (apart(stone.at, pilot) >= LEAN.reach) {
    const led = at.led({ ...cue, load: 'water' }, stone.at, LEAN.reach - 2)
    /* The keys that bring him to it push it too. */
    return led?.close === true && cue.film === 'lean' ? { ...led, far: false } : led
  }
  /* The key turns him to it. */
  const look = Math.atan2(stone.at.row - pilot.row, stone.at.col - pilot.col)
  return cue.film === 'lean' ? cue : byTool(works.hands, cue, ({ got }) => got?.target.at === stone.at, look)
}

/* She hovers over ice that her fire would melt and lead, or by a river that it would lead another way: a press on her shadow begins it. */
export function lead({ rivers, here, ship }: LandScene): Cue | null {
  const film = rivers.overIce(ship) ? 'thaw' : rivers.overBank(ship) === null ? null : 'branch'
  return film === null ? null : { act: 'lead', off: 0, film, x: here.x(ship.col), y: here.y(ship.row, ship.col) - ship.z.x - GROUND_CUE.ship, to: { x: here.x(ship.col), y: here.y(ship.row, ship.col) } }
}
