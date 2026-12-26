import { apart } from '../../village/lay/lie'
import type { Hands } from '../hands'
import { ARM, TORCH } from '../hands.constants'
import { isBall, type Item } from '../things/load'
import { pressEmpty } from './empty'

/* What the button means with something in his arms: to one of those who live here, to a part of her, into her hold, or it swings with the pointer. */
export function pressLaden(h: Hands, { kind }: Item, x: number, y: number, ship: boolean): boolean {
  const { bench: { folk, pilot }, held, spots } = h
  const waits = folk.waiting()
  const near = folk.at(x, y)
  /* What he holds out hangs before the one it is for. */
  if (waits !== null && near?.at === waits.at) {
    h.errand = { what: 'give', to: waits, sent: null }
    return true
  }
  if (Math.hypot(x - held.at.x, y - held.at.y) < ARM.own) {
    held.grip = true
    h.fromArms = true
    return true
  }
  if (isBall(kind) && h.nearby.at(x, y) !== null) {
    h.lay()
    return pressEmpty(h, x, y, ship)
  }
  const to = spots.takes(kind, x, y, ARM.part)
  if (to === null || to === 'hatch') {
    const who = to === null ? near : null
    h.homeward = who === null && (ship || to !== null)
    h.errand = who === null ? null : { what: 'give', to: who, sent: null }
    return h.homeward || who !== null
  }
  h.errand = { what: 'put', to }
  pilot.goal = spots.stand(to)
  return true
}

/* What the key means then: into her where he stands beside her, to the one who waits for it, else down. */
export function keyLaden(h: Hands, { kind }: Item): void {
  const { bench: { folk, pilot }, spots, held: { feet } } = h
  const hatch = spots.at('hatch')
  const beside = Math.hypot(hatch.x - pilot.col, hatch.y - feet + 8) < TORCH.key
  const to = beside ? spots.takes(kind, pilot.col, feet - ARM.near, 60) : null
  const who = to === null ? folk.waiting() : null
  if (to !== null) {
    h.send(to)
  } else if (who !== null && apart(who.at, pilot) >= who.near) {
    h.errand = { what: 'give', to: who, sent: null }
  } else {
    h.hand()
  }
}
