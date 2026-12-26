import { douseAt, douses } from '../../fire/douse'
import { apart } from '../../village/lay/lie'
import { seenAt } from '../bench'
import type { Hands } from '../hands'
import { ARM, BOARDS } from '../hands.constants'

/* What E would do now: one thing, at its place on the picture, and that is the one ringed. */
export interface Deed {
  x: number
  y: number
  /* It takes him aboard. */
  aboard?: true
  run(): void
}

export const reachOf = (h: Hands): Deed | null => (h.held.item === null ? empty(h) : laden(h))

/* Whether E would take him aboard now: by the foot of her ladder, with nothing else meant. */
export const boards = (h: Hands): boolean => reachOf(h)?.aboard === true

/* With nothing in his arms: what lies by him, one who has something of his, the water, else her ladder when he stands by it. */
function empty(h: Hands): Deed | null {
  const { nearby: { thing, pool }, bench: { pilot, folk, here } } = h
  if (thing !== null) {
    return { x: thing.col, y: seenAt(here, thing) - (thing.air?.z ?? 0), run: () => h.lift(thing) }
  }
  const owed = folk.owedBy(pilot)
  if (owed !== null) {
    return { x: owed.at.col, y: seenAt(here, owed.at), run: () => (h.errand = { what: 'ask', to: owed, sent: null }) }
  }
  if (pool !== null) {
    return { x: pool.col, y: seenAt(here, pool), run: () => h.scoop(pool) }
  }
  return apart(pilot, h.spots.stand('hatch')) > BOARDS || folk.beside(pilot) ? null : { ...h.spots.at('hatch'), aboard: true, run: () => (h.homeward = true) }
}

/* With something: onto a fire, into her, to the one who waits for it, else down before him. */
function laden(h: Hands): Deed {
  const { bench: { folk, pilot, here }, fits: to } = h
  const fire = douseAt(h, null)
  if (fire !== null) {
    return { x: fire.at.col, y: seenAt(here, fire.at), run: () => douses(h, fire) }
  }
  if (to !== null) {
    return { ...h.spots.at(to), run: () => h.send(to) }
  }
  const who = folk.waiting()
  if (who !== null) {
    const far = apart(who.at, pilot) >= who.near
    return { x: who.at.col, y: seenAt(here, who.at), run: () => (far ? (h.errand = { what: 'give', to: who, sent: null }) : h.hand()) }
  }
  const ahead = { col: pilot.col + Math.cos(pilot.look) * ARM.near, row: pilot.row + 1 }
  return { x: ahead.col, y: seenAt(here, ahead), run: () => h.hand() }
}
