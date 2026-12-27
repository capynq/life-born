import type { Blow } from '../../force/force'
import { HURT } from '../../force/force.constants'
import { FORE } from '../../land/ground/ground.constants'
import { massOf } from '../body/kind'
import type { Beast, Led } from '../herd/beast'
import { steps, type Land } from '../herd/footing'
import { wayOff } from '../herd/fright'
import { BLOWN } from './tools.constants'

/* How heavy it is itself. */
export const weightOf = (who: Beast): number => massOf(who.kind) * (who.young ? BLOWN.young : 1)

/* It is thrown off its feet, slides, lies a moment and gets up again. */
export function blown(who: Beast, { dir, at, strength }: Pick<Blow, 'dir' | 'at' | 'strength'>, much: number): Led {
  const from = wayOff(at, who)
  const [x, y] = dir.x === 0 && dir.y === 0 ? [Math.cos(from), Math.sin(from)] : [dir.x, dir.y]
  const share = Math.min(1.4, strength / much)
  let v = (BLOWN.fast * share) / (1 + weightOf(who) * BLOWN.weighs)
  let s = HURT.down
  who.down = true
  who.speed = 0
  who.sets(null)
  who.bears = null
  who.heeds = null
  who.begin('watch', 0)
  who.jumps(BLOWN.hops * share)
  return {
    is: 'blow',
    step(dt: number, land: Land): boolean {
      s -= dt
      who.down = s > BLOWN.rises
      const to = { col: who.col + x * v * dt, row: who.row + y * v * dt * FORE }
      if (v > BLOWN.least && steps(land, who, to)) {
        who.col = to.col
        who.row = to.row
      } else {
        v = 0
      }
      v *= Math.exp(-dt * BLOWN.slows)
      return s > 0
    },
  }
}
