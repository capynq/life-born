import { TAU } from '../../base/math'
import type { Input } from '../../flight/input'
import { KEYS } from '../../flight/keys.constants'
import type { Works } from '../../hands/works'
import type { Afoot } from '../../land/afoot'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import type { Pilot } from '../../land/pilot/pilot'
import type { Will } from '../../land/will'
import { apart } from '../../village/lay/lie'
import { LEAN, PLUG } from '../river.constants'
import type { Stone } from './stone'

/* Whether he can lean on a thing: with both feet on the ground, and nothing in his arms or on his rope. */
export const isFree = ({ springs }: Pick<Afoot, 'springs'>, { hands, line }: Works): boolean => hands.held.item === null && !line.ride.on && !springs.away && line.held === null

/* His bare shoulder: walking into the stone, or a press held on it, pushes it. With the glove on it is the glove that does, and ice wants the torch: the tool's key then only turns him to it, so that they find it. */
export class Lean {
  /* The press that is held was on the stone. */
  private meant = false
  /* The press that is held has moved it out of the way: it does nothing else. */
  private spent = false

  constructor(private readonly here: Here) {}

  /* Whether he leans on it now; a press on it from afar sends him to it. */
  step(dt: number, stone: Stone | null, will: Will, input: Input, pilot: Pilot): boolean {
    this.spent &&= input.held && !will.keys
    if (this.spent) {
      will.click = null
      return true
    }
    if (stone === null || stone.open) {
      this.meant = false
      return false
    }
    const { here } = this
    const { at } = stone
    const by = apart(at, pilot)
    const near = by < LEAN.reach && here.wet(pilot.col, pilot.row) === 0
    const [dx, dy] = [at.col - pilot.col, at.row - pilot.row]
    if (!stone.heeds('push') || pilot.gloved) {
      this.meant = false
      if (input.down(...KEYS.tool) === 1 && !will.keys && by < LEAN.reach + LEAN.gear) {
        pilot.turn(dx, dy)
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
    const into = will.keys && will.x * dx + will.y * dy > LEAN.into * Math.hypot(dx, dy)
    if (!near || !(this.meant || into)) {
      return false
    }
    pilot.goal = null
    pilot.stop()
    pilot.turn(dx, dy)
    stone.hit({ force: 'push', at: { ...at }, dir: { x: Math.sign(dx) || 1, y: 0 }, reach: LEAN.reach, strength: 1, by: 'pilot' }, dt)
    this.spent = stone.open && this.meant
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
