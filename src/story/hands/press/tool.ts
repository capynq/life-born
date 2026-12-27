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
import { meantSeam } from '../weld/meant'
import { Melting } from '../weld/melting'
import type { Seam } from '../weld/seam'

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

/* The gear for what is where he stands or looks. By her an open seam comes first, with whatever tool in his hand, save for a pointer that leads elsewhere, what falls on him and what is just where he stands; a little farther off F goes to it too, if there is nothing else for it. Else the line is shot and the rod raised. */
export function toolDeed(h: Hands, look = h.bench.pilot.look): ToolDeed {
  const { gear, flare, shoots, held, bench: { pilot } } = h
  const laden = held.item !== null
  const now = pickNow(h)
  const falls = now?.target.atOnce === true
  /* The piece he set is on its way to its place: F stays down for it. */
  if (h.grip.onward !== null && !falls) {
    return { does: 'weld', run: () => undefined }
  }
  const seam = laden ? undefined : meantSeam(h)
  if (shoots !== null && !otherTool(h) && !falls && seam === undefined) {
    return { does: 'line', run: shoots }
  }
  if (gear.chosen === ROD && !falls && seam === undefined) {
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
  if (seam !== undefined) {
    return toSeam(h, seam)
  }
  const got = pickAhead(h, look)
  if (got !== null && got.target.near(pilot)) {
    return { does: 'gear', got, run: () => {
      h.wield(got, h.pointer, true)
      pilot.stop()
      if (h.pointer !== null) {
        pilot.turn(got.target.at.col - pilot.col, got.target.at.row - pilot.row)
      }
    } }
  }
  const open = toOpen(h)
  return open.does === 'nothing' && flare.may ? { does: 'light', run: () => flare.light() } : open
}

/* The torch comes into his hand for it by itself, and what he held comes back after. */
const toSeam = (h: Hands, seam: Seam): ToolDeed => ({ does: h.torch.lies(seam) ? 'weld' : 'goes', run: () => {
  if (h.pointer === null) {
    h.gear.habit.did('keys')
  }
  goWeld(h, seam, true)
} })

function toOpen(h: Hands): ToolDeed {
  const { torch: { open }, bench: { pilot, ship } } = h
  return open !== undefined && apart(pilot, ship) <= HOME
    ? toSeam(h, open)
    : { does: 'nothing', run: () => void (pilot.nay = NAY.s) }
}
