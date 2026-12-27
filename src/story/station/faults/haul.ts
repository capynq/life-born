import { LIFTS } from '../line/line.constants'
import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import type { StuckDoor } from './door'
import { DOOR } from './faults.constants'

/* The slab goes up with his hook in it as long as the key is down, sooner with W, and he leans against it. False when there is nothing more to draw at. */
export function haul(dt: number, up: number, door: StuckDoor | null, w: Walker, tip: Spot): boolean {
  const grip = door?.grip ?? null
  if (door === null || grip === null || w.body.mode === 'lost') {
    return false
  }
  door.draws(dt, up > 0)
  Object.assign(tip, grip)
  w.left = grip.x < w.body.x
  w.leans = (w.left ? 1 : -1) * LIFTS.leans * (up > 0 ? 1 : DOOR.leans)
  return true
}
