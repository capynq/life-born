import { mix, smooth } from '../../../base/math'
import type { Descent } from '../../craft/descent'
import type { Shuttle } from '../../craft/shuttle'
import type { SunWay } from '../../ground/ground'
import { SUN_UP } from '../../ground/ground.constants'
import type { Here } from '../../here'
import { SHIP } from '../../land.constants'
import type { Aboard } from '../../aboard/aboard'
import type { Fall } from '../../ports'
import type { Stand } from './hull'

/* She is lit anew only when the light has gone a little further. */
const FINE = 9
const stepped = (sun: SunWay | null): SunWay | null => (sun === null ? null : { x: Math.round(sun.x * FINE) / FINE, y: Math.round(sun.y * FINE) / FINE, z: sun.z })

/* How she is seen now, from the last of space to the ground. */
export function standOf({ ship, here, way, phase, board }: { ship: Shuttle; here: Here; way: Descent; phase: string; board: Aboard }, fall: Fall): Stand {
  const { q } = way
  const near = smooth(0.1, 0.8, q)
  const high = q >= 1 ? 0 : 92 * smooth(0.12, 0.5, q) * (1 - smooth(0.5, 1, q))
  return {
    x: here.x(ship.col),
    y: q > 0.6 ? here.y(ship.row, ship.col) : here.flat(ship.row),
    z: ship.z.x * near + SHIP.leg * near + high,
    heading: ship.heading,
    bank: ship.bank.x,
    len: mix(fall.ship.len, SHIP.len, smooth(0, 0.7, q)),
    tilt: smooth(0.22, 0.75, q),
    legs: ship.legs.x,
    sun: here.ground !== null && q > 0.3 ? stepped(board.dream.sun) ?? here.ground.sun : { x: fall.light.x, y: fall.light.y, z: SUN_UP.least },
    door: ship.door.x,
    heat: phase === 'down' && !way.hops ? smooth(0.12, 0.28, q) * (1 - smooth(0.4, 0.6, q)) * (1 + (fall.fast ?? 0)) : 0,
    tip: ship.tip,
    moss: board.moss,
    home: board.home * smooth(0.3, 0.8, q),
  }
}
