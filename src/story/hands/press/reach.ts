import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { douseAt, douses } from '../../fire/douse'
import { apart } from '../../village/lay/lie'
import { seenAt } from '../bench'
import { goPut } from '../errands'
import type { Hands } from '../hands'
import { ARM, BOARDS, LOOKS } from '../hands.constants'

/* What E would do now: one thing, at its place on the picture, and that is the one ringed. */
export interface Deed {
  x: number
  y: number
  /* It takes him aboard. */
  aboard?: true
  run(): void
}

export const reachOf = (h: Hands): Deed | null => h.mends?.() ?? (h.held.item === null ? empty(h) : laden(h))

/* Whether E would take him aboard now: by the foot of her ladder, with nothing else meant. */
export const boards = (h: Hands): boolean => reachOf(h)?.aboard === true

/* How straight he looks at a place, -1 to 1. */
function looksAt({ bench: { pilot } }: Hands, at: Cell): number {
  const [x, y] = [at.col - pilot.col, (at.row - pilot.row) / FORE]
  const d = Math.hypot(x, y)
  return d < LOOKS.under ? 1 : (x * Math.cos(pilot.look) + y * Math.sin(pilot.look)) / d
}

/* With nothing in his arms. A beast that knows him is always about: he gets up on it where there is nothing else for his hands, or where he turns to it and away from that. */
function empty(h: Hands): Deed | null {
  const other = besides(h)
  const mount = h.mounts?.() ?? null
  if (mount === null || other === null) {
    return mount ?? other?.deed ?? null
  }
  const { bench: { pilot } } = h
  const [one, two] = [looksAt(h, mount.at), looksAt(h, other.at)]
  /* Water lies on all sides of one who stands at it: there it is enough that he looks at the beast and it is no farther. */
  if (other.wet && one > LOOKS.at && apart(mount.at, pilot) < apart(other.at, pilot) + LOOKS.by) {
    return mount
  }
  const nearer = other.lies && apart(mount.at, pilot) - LOOKS.by * one < apart(other.at, pilot) - LOOKS.by * two
  return nearer || one - two > LOOKS.plain ? mount : other.deed
}

/* What lies by him, one who has something of his, the water, else her ladder when he stands by it; and where that is. */
function besides(h: Hands): { deed: Deed; at: Cell; lies?: true; wet?: true } | null {
  const { nearby: { thing, pool }, bench: { pilot, folk, here } } = h
  if (thing !== null) {
    return { at: thing, lies: true, deed: { x: thing.col, y: seenAt(here, thing) - (thing.air?.z ?? 0), run: () => h.lift(thing) } }
  }
  const owed = folk.owedBy(pilot)
  if (owed !== null) {
    return { at: owed.at, deed: { x: owed.at.col, y: seenAt(here, owed.at), run: () => (h.errand = { what: 'ask', to: owed, sent: null }) } }
  }
  if (pool !== null) {
    return { at: pool, wet: true, deed: { x: pool.col, y: seenAt(here, pool), run: () => h.scoop(pool) } }
  }
  const at = h.spots.stand('hatch')
  return apart(pilot, at) > BOARDS || folk.beside(pilot) ? null : { at, deed: { ...h.spots.at('hatch'), aboard: true, run: () => (h.homeward = true) } }
}

/* With something: onto a fire, into her, to the one who waits for it, else down before him. */
function laden(h: Hands): Deed {
  const { bench: { folk, pilot, here }, fits: to } = h
  const fire = douseAt(h, null)
  if (fire !== null) {
    return { x: fire.at.col, y: seenAt(here, fire.at), run: () => douses(h, fire) }
  }
  if (to !== null) {
    return { ...h.spots.at(to), run: () => goPut(h, to) }
  }
  const who = folk.waiting()
  if (who !== null) {
    const far = apart(who.at, pilot) >= who.near
    return { x: who.at.col, y: seenAt(here, who.at), run: () => (far ? (h.errand = { what: 'give', to: who, sent: null }) : h.hand()) }
  }
  const ahead = { col: pilot.col + Math.cos(pilot.look) * ARM.near, row: pilot.row + 1 }
  return { x: ahead.col, y: seenAt(here, ahead), run: () => h.hand() }
}
