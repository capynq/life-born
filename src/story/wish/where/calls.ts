import type { Cell } from '../../land/here'
import type { LandScene } from '../../land/landScene'
import { FORE } from '../../land/ground/ground.constants'
import type { TellingPorts } from '../../play/telling'
import type { World } from '../../system/storySystem'
import { HAND } from '../wish.constants'
import type { WishId } from '../wishes'
import type { AtHand, Calls } from './hand'

/* The iron in his sight, and the pieces he saw lie there. */
interface Seen { iron: Cell | null; eye: Cell | null; jump: Cell | null; mask: Cell | null; cloak: Cell | null }

/* What calls him on a ground: smoke, a piece for a part of hers, iron. */
export function onGround(dt: number, hand: AtHand, { afoot: { pilot }, villages: { afar: { whose } } }: LandScene, { iron, eye, jump, mask, cloak }: Seen): void {
  const calls: Calls[] = []
  const add = (id: WishId, at: Cell | null): void => {
    if (at !== null) {
      calls.push({ id, x: at.col, y: at.row / FORE, off: Math.hypot(at.col - pilot.col, (at.row - pilot.row) / FORE) / HAND.ground })
    }
  }
  add('people', whose?.at ?? null)
  add('old', eye)
  add('leap', jump)
  add('mask', mask)
  add('cloak', cloak)
  add('mend', iron)
  hand.step(dt, calls, { x: pilot.col, y: pilot.row / FORE, vx: pilot.vx, vy: pilot.vy }, HAND.slow.ground)
}

/* And as she flies: the world of the old ship, the one with the light in the cleft, a station. */
export function inSpace(dt: number, hand: AtHand, { scene: { glint, rift, flight: { ship } }, post, finds: { station } }: Pick<TellingPorts, 'scene' | 'post' | 'finds'>): void {
  const calls: Calls[] = []
  let r = 1
  const add = (id: WishId, w: World | null): void => {
    if (w !== null) {
      r = w.r
      calls.push({ id, x: w.x, y: w.y, off: Math.hypot(w.x - ship.x, w.y - ship.y) / w.r / HAND.space })
    }
  }
  add('old', glint?.sought ?? null)
  add('leap', rift?.sought ?? null)
  if (post?.berth.known === true) {
    const { berth } = post
    r = berth.world.r
    calls.push({ id: station?.kind === 'yard' ? 'yard' : 'station', x: berth.x, y: berth.y, off: berth.away(ship.x, ship.y) / HAND.space })
  }
  hand.step(dt, calls, { x: ship.x, y: ship.y, vx: ship.vx - ship.field.vx, vy: ship.vy - ship.field.vy }, HAND.slow.space * r)
}
