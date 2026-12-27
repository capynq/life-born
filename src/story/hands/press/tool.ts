import type { Picked } from '../../gear/gear'
import { FORE } from '../../land/ground/ground.constants'
import { NAY } from '../../land/pilot/pilot.constants'
import { LINE } from '../../line/line.constants'
import { ROD } from '../../rod/rod.constants'
import { apart } from '../../village/lay/lie'
import { seenAt } from '../bench'
import { goWeld } from '../errands'
import type { Hands } from '../hands'
import { AHEAD, ARM, HOME } from '../hands.constants'
import { Melting } from '../weld/melting'

/* What F would do now, with the tool he holds: the hints ask it, and the key runs it. */
export interface ToolDeed {
  /* `light`: the torch, held up in the dark. `goes`: he only walks to an open seam. */
  does: 'line' | 'rod' | 'gear' | 'weld' | 'light' | 'goes' | 'nothing'
  /* Which gear, and on what. */
  got?: Picked
  run(): void
}

/* The gear for what is to be done where he stands, wherever he looks. */
const pickNow = (h: Hands): Picked | null => h.gear.pick((force) => h.answerers.ahead(force, h.bench.pilot))

/* The gear that answers what the pointer is on while it leads, else what lies the way he points or looks, from near to farther; seams are the torch's own. */
function pickAhead(h: Hands, ahead: number): Picked | null {
  const { bench: { pilot, here }, pointer } = h
  const y = seenAt(here, pilot) - ARM.breast / 2
  const on = pointer === null ? null : h.pickAt(pointer.x, pointer.y)
  if (on !== null && !(on.target instanceof Melting)) {
    return on
  }
  const look = pointer === null ? ahead : Math.atan2((pointer.y - y) / FORE, pointer.x - pilot.col)
  for (const d of AHEAD) {
    const got = h.pickAt(pilot.col + Math.cos(look) * d, y + Math.sin(look) * d * FORE)
    if (got !== null && !(got.target instanceof Melting)) {
      return got
    }
  }
  return null
}

/* F is another tool's than the line's: that one is in his hand. */
export const otherTool = ({ gear }: Hands): boolean => gear.chosen !== LINE

/* Whether F is for something else than the line now: with the line in hand only a seam or what falls on him. */
export const toolTaken = (h: Hands): boolean => h.busy || otherTool(h) || toolDeed(h).does !== 'line'

/* The gear for what is where he stands or looks. A seam within reach of the torch is welded first, unless the tool in hand answers another thing; near her, it goes to a seam that is open. The line is shot and the rod raised save where a seam is in reach or something falls on him. */
export function toolDeed(h: Hands, look = h.bench.pilot.look): ToolDeed {
  const { gear, torch, flare, shoots, held, bench: { pilot } } = h
  const laden = held.item !== null
  const now = pickNow(h)
  const seam = laden ? undefined : torch.within
  if (shoots !== null && !otherTool(h) && now?.target.atOnce !== true && seam === undefined) {
    return { does: 'line', run: shoots }
  }
  if (gear.chosen === ROD && now?.target.atOnce !== true && seam === undefined) {
    return { does: 'rod', run: () => {
      if (laden && h.rod.ready) {
        h.lay()
      }
      h.rod.raise(h.use, h.pointer)
    } }
  }
  if (now !== null) {
    return { does: 'gear', got: now, run: () => {
      if (laden) {
        h.lay()
      }
      h.wield(now, null)
    } }
  }
  if (laden) {
    return { does: 'nothing', run: () => undefined }
  }
  const got = pickAhead(h, look)
  const other = got !== null && got.use.piece === gear.chosen && got.target.atOnce !== true
  if (got !== null && (other || seam === undefined) && got.target.near(pilot)) {
    return { does: 'gear', got, run: () => {
      h.wield(got, h.pointer, true)
      pilot.stop()
      if (h.pointer !== null) {
        pilot.turn(got.target.at.col - pilot.col, got.target.at.row - pilot.row)
      }
    } }
  }
  if (seam === undefined) {
    const open = toOpen(h)
    return open.does === 'nothing' && flare.may ? { does: 'light', run: () => flare.light() } : open
  }
  return { does: 'weld', run: () => {
    torch.strike(h.pointer)
    pilot.stop()
  } }
}

function toOpen(h: Hands): ToolDeed {
  const { torch: { open }, bench: { pilot, ship } } = h
  return open !== undefined && apart(pilot, ship) <= HOME
    ? { does: 'goes', run: () => goWeld(h, open) }
    : { does: 'nothing', run: () => void (pilot.nay = NAY.s) }
}
