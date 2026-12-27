import type { Beast, Led } from '../../beasts/herd/beast'
import { HURT } from '../../force/force.constants'

/* It stands on its feet again this long before it knows where it is. */
const RISES = 0.7

/* A beast that was struck falls where it stands, and lies for a while. */
export function stunned(who: Beast): Led {
  let s = HURT.down + 1
  who.down = true
  who.speed = 0
  who.sets(null)
  who.bears = null
  who.heeds = null
  who.begin('watch', 0)
  return {
    is: 'blow',
    step(dt: number): boolean {
      s -= dt
      who.down = s > RISES
      return s > 0
    },
  }
}
