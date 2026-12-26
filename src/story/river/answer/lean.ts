import { TAU } from '../../base/math'
import type { Input } from '../../flight/input'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import type { Pilot } from '../../land/pilot/pilot'
import type { Will } from '../../land/will'
import { apart } from '../../village/lay/lie'
import { LEAN, PLUG } from '../river.constants'
import type { Stone } from './stone'

/* What the key could mean beside a stone that holds water back. */
export const besides = (thing: Cell | null, folk: readonly (Cell & { hidden: boolean })[]): Cell[] => [...(thing === null ? [] : [thing]), ...folk.filter((k) => !k.hidden)]

/* His bare shoulder: held against the stone he pushes it. With the glove on it is the glove that does, and ice wants the torch: the key then only turns him to it, so that they find it. A thing or one who lives here that is nearer has the key. */
export class Lean {
  /* The press that is held was on the stone. */
  private meant = false
  /* The key that is held was meant for it. */
  private keyed = false
  /* The press that is held has moved it out of the way: it does nothing else. */
  private spent = false

  constructor(private readonly here: Here) {}

  /* Whether he leans on it now; a press on it from afar sends him to it. */
  step(dt: number, stone: Stone | null, will: Will, input: Input, pilot: Pilot, others: readonly Cell[] = []): boolean {
    this.spent &&= (input.held || input.down('KeyE') === 1) && !will.keys
    if (this.spent) {
      will.click = null
      return true
    }
    if (stone === null || stone.open) {
      this.meant = false
      this.keyed = false
      return false
    }
    const { here } = this
    const { at } = stone
    const by = apart(at, pilot)
    const near = by < LEAN.reach && here.wet(pilot.col, pilot.row) === 0
    const down = input.down('KeyE') === 1 && !will.keys
    this.keyed = down && by < LEAN.reach + LEAN.gear && (this.keyed || others.every((k) => apart(k, pilot) > by))
    const { keyed } = this
    if (!stone.heeds('push') || pilot.gloved) {
      this.meant = false
      if (keyed) {
        pilot.turn(at.col - pilot.col, at.row - pilot.row)
      }
      return false
    }
    if (will.click !== null) {
      this.meant = Math.hypot(will.click.x - here.x(at.col), will.click.y - here.y(at.row, at.col) + PLUG.r) < LEAN.press
      if (this.meant) {
        will.click = null
        pilot.goal = near ? null : this.stand(at, pilot)
      }
    }
    this.meant &&= input.held && !will.keys
    if (!near || !(this.meant || keyed)) {
      return false
    }
    input.took('KeyE')
    pilot.goal = null
    pilot.stop()
    pilot.turn(at.col - pilot.col, at.row - pilot.row)
    stone.hit({ force: 'push', at: { ...at }, dir: { x: Math.sign(at.col - pilot.col) || 1, y: 0 }, reach: LEAN.reach, strength: 1, by: 'pilot' }, dt)
    this.spent = stone.open
    return true
  }

  /* The nearest dry and level place beside it. */
  stand(at: Cell, from: Cell): Cell {
    const { here } = this
    const high = here.height(at.col, at.row)
    let best: Cell = { col: at.col - Math.sign(at.col - from.col || 1) * LEAN.stands, row: at.row + 1 }
    let least = Infinity
    for (let k = 0; k < LEAN.ways; k++) {
      const a = (k / LEAN.ways) * TAU
      const c = { col: at.col + Math.cos(a) * LEAN.stands, row: at.row + Math.sin(a) * LEAN.stands * FORE }
      const dry = [0, 3, -3].every((i) => here.wet(c.col + i, c.row) === 0 && here.wet(c.col, c.row + i) === 0)
      const far = apart(c, from) + Math.abs(here.height(c.col, c.row) - high) * LEAN.even + Math.abs(Math.sin(a)) * LEAN.stands
      if (dry && far < least) {
        least = far
        best = c
      }
    }
    return best
  }
}
