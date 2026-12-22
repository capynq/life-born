import { MAP_INK } from '../civInk'
import { C } from '../palette'
import { chance, over } from './ease'
import type { Focus } from './focus'
import { GLOW_LIFT, GLOW_STEPS, LIFTS, LIFTS_SALT, LIFTS_ZOOM, SIDES_FIRST, SIDES_MAX } from './glass.constants'
import { glassInks, throughGlass, TONES, type GlassInks } from './glassInks'
import { GLASS_LUMA } from './glassPalette.constants'
import { HELD, type HeldStars } from './held'

/* What a pane of the glass can be, and the ink each shows over each art colour. A pane belongs to one side: a people, or the rebels of a people at war, or an ended people. A cell of the ground names its side and its role there, so a pick or a hover changes the inks alone and no ground settles again. */

/* `border` lies on both sides of a line between two peoples; a seam (two that look alike) and a front (a civil war) lie on one side, with `beside` on the other. `rim` is the band inside a chosen people's edge, told apart only as it is painted. */
export const ROLE = { pane: 0, coast: 1, border: 2, beside: 3, seam: 4, front: 5, rim: 6 } as const
export const ROLE_SHIFT = 3
export const ROLE_MASK = (1 << ROLE_SHIFT) - 1
const ROLES = 1 << ROLE_SHIFT
const INKS = 256
const PANE_STEPS = GLASS_LUMA.length
const FREE = C.navy

export interface PaneLook {
  /* The civilisations view: panes fill; without it only the coast is drawn. */
  view: boolean
  /* How far each people stands out, and the one under the pointer, -1 for none. */
  focus: Focus
  hovered: number
  zoom: number
}

interface Side {
  civ: number
  hue: number
  tone: number
  rebel: boolean
  ended: boolean
  look: number
}

const UNSEEN = -1
const NOBODY: Side = { civ: -1, hue: 0, tone: 0, rebel: false, ended: false, look: UNSEEN }

export class Panes {
  private readonly sides: Side[] = [NOBODY]
  /* Each side's people, and its hue and tone as one number, below 0 for an ended people. */
  private civs = new Int32Array(SIDES_FIRST)
  private marks = new Int32Array(SIDES_FIRST)
  private readonly index = new Map<number, number>()
  /* Whether each side is lit, and whether any is. */
  glows = new Uint8Array(SIDES_FIRST)
  glow = false
  /* Row (side x ROLES + role) x 256 + the ink underneath. */
  table = new Uint8Array(ROLES * INKS)

  /* The side a held star's ground belongs to: 1 and up, 0 is open space. */
  sideOf(held: HeldStars, k: number): number {
    const flags = held.flags[k]
    const rebel = (flags & (HELD.war | HELD.rebel)) === (HELD.war | HELD.rebel)
    const ended = (flags & HELD.ended) !== 0
    const key = held.civ[k] * 4 + (rebel ? 1 : 0) + (ended ? 2 : 0)
    let at = this.index.get(key)
    if (at === undefined) {
      at = this.sides.length
      this.index.set(key, at)
      this.sides.push({ civ: held.civ[k], hue: -1, tone: 0, rebel, ended, look: UNSEEN })
      this.grow()
      this.civs[at] = held.civ[k]
    }
    const side = this.sides[at]
    if (side.hue !== held.hue[k] || side.tone !== held.tone[k]) {
      side.hue = held.hue[k]
      side.tone = held.tone[k]
      this.marks[at] = ended ? -1 : side.hue * TONES + side.tone
      side.look = UNSEEN
    }
    return at
  }

  /* What parts two sides that touch. */
  between(a: number, b: number): number {
    const { civs, marks } = this
    const p = marks[a]
    const q = marks[b]
    if (civs[a] === civs[b]) {
      return p < 0 === q < 0 ? ROLE.front : ROLE.border
    }
    return p === q && p >= 0 ? ROLE.seam : ROLE.border
  }

  /* Forgets every side once a long session has met more peoples than the table should hold; true when it did, and then no cell's side holds any more. */
  renew(): boolean {
    if (this.sides.length <= SIDES_MAX) {
      return false
    }
    this.sides.length = 1
    this.index.clear()
    return true
  }

  /* Writes the inks of every side whose look changed. */
  paint(look: PaneLook): void {
    const clear = over(LIFTS_ZOOM, look.zoom)
    this.glow = false
    for (let at = 1; at < this.sides.length; at++) {
      const side = this.sides[at]
      const focus = Math.round(look.focus.of(side.civ) * GLOW_STEPS)
      const hovered = side.civ === look.hovered
      this.glows[at] = look.view && !side.ended && focus > 0 ? 1 : 0
      this.glow ||= this.glows[at] === 1
      const open = clear > chance(side.civ, LIFTS_SALT)
      const now = (look.view ? 1 : 0) + (hovered ? 2 : 0) + (open ? 4 : 0) + 8 * (focus + GLOW_STEPS)
      if (now !== side.look) {
        side.look = now
        this.ink(at, side, look.view, focus, hovered, open ? LIFTS.open : LIFTS.crowded)
      }
    }
  }

  private ink(at: number, side: Side, view: boolean, focus: number, hovered: boolean, lifts: number): void {
    const inks = glassInks(side.hue, side.tone)
    const rows = side.ended ? endedRows(view) : !view ? openRows(inks, focus > 0 || hovered) : focus <= -GLOW_STEPS ? otherRows(inks, hovered) : liveRows(inks, side.rebel, focus, hovered, lifts)
    for (let role = 0; role < rows.length; role++) {
      const from = (at * ROLES + role) * INKS
      for (let under = 0; under < INKS; under++) {
        this.table[from + under] = rows[role](under)
      }
    }
  }

  private grow(): void {
    if (this.civs.length < this.sides.length) {
      const civs = new Int32Array(this.sides.length * 2)
      const marks = new Int32Array(this.sides.length * 2)
      this.glows = new Uint8Array(civs.length)
      civs.set(this.civs)
      marks.set(this.marks)
      this.civs = civs
      this.marks = marks
    }
    const size = this.sides.length * ROLES * INKS
    if (this.table.length < size) {
      const table = new Uint8Array(size * 2)
      table.set(this.table)
      this.table = table
    }
  }
}

/* The ink of each role, by the ink underneath. */
type Rows = readonly ((under: number) => number)[]
const same = (under: number): number => under
const flat = (ink: number) => (): number => ink

function liveRows(i: GlassInks, rebel: boolean, focus: number, hovered: boolean, lifts: number): Rows {
  const from = i.ground + (rebel ? 1 : 0) + (focus > 0 ? GLOW_LIFT[focus] : focus)
  const most = focus > 0 ? i.panes.length - 1 : PANE_STEPS - 1
  const pane = (under: number): number => throughGlass(under, i, Math.max(0, from), lifts, most)
  const coast = flat(hovered || focus >= GLOW_STEPS ? i.pale : focus > 0 ? i.line : focus < 0 ? i.tint : i.coast)
  const front = flat(MAP_INK.front)
  if (focus > 0) {
    const edge = flat(focus >= GLOW_STEPS ? i.line : i.shade)
    const rim = (under: number): number => throughGlass(under, i, Math.max(0, from - 1), lifts, most - 1)
    return [pane, coast, edge, edge, edge, front, rim]
  }
  return [pane, coast, i.rim >= 0 ? flat(i.rim) : pane, pane, flat(C.void), front]
}

/* While another people is chosen: colourless ground, laid on empty space alone. */
function otherRows(i: GlassInks, hovered: boolean): Rows {
  const pane = (under: number): number => (under <= FREE ? MAP_INK.sharedWash : under)
  return [pane, flat(hovered ? i.line : C.navy), pane, pane, pane, pane]
}

/* Outside the civilisations view: the coast, and the front of a civil war. */
function openRows(i: GlassInks, lit: boolean): Rows {
  return [same, flat(lit ? i.pale : i.coast), same, same, same, flat(MAP_INK.front)]
}

function endedRows(view: boolean): Rows {
  const pane = view ? (under: number): number => (under <= FREE ? MAP_INK.sharedWash : under) : same
  return [pane, flat(MAP_INK.ended), pane, pane, pane, pane]
}
