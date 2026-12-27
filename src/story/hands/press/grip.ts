import { LINE } from '../../line/line.constants'
import { ROD } from '../../rod/rod.constants'
import { castTo } from '../../flight/point/cast'
import type { PointerKind } from '../../flight/point/pointer.constants'
import { seenAt } from '../bench'
import { goWeld } from '../errands'
import type { Hands } from '../hands'
import { ARM, GRIP } from '../hands.constants'
import type { Goal, Place } from '../hullSpots'
import type { Reach, Spot } from '../weld/seam'
import { graspAt, type Grasp } from './grasp'

const throws = (tool: string | null): boolean => tool === LINE || tool === ROD

/* His hands as the left button leads them with "Mouse control" off: what it would do where the pointer lies, and what goes on while it stays down. With the setting on a click walks him to all that, and nothing of it is told or done here. */
export class Grip {
  now: Grasp | null = null
  /* Where a piece is on its way to: it is welded as soon as it lies there, if the button or F is down. */
  onward: Place | null = null
  /* The place on her that takes what he bears, if it is let go or pressed where the pointer lies. */
  over: Goal | null = null
  /* How long the piece in his hand has lain at its place, and how much longer the end of his arm is shown. */
  private lies = 0
  private short = 0
  private walks = false

  clear(): void {
    this.now = this.onward = this.over = null
    this.lies = this.short = 0
  }

  /* The flame that burns already goes on, whichever of button and key lit it. */
  press(h: Hands, x: number, y: number, ship: boolean): void {
    const got = h.torch.flame === null ? graspAt(h, x, y, ship) : null
    if (got === null) {
      return
    }
    if (got.far === true) {
      this.short = GRIP.short
      return
    }
    h.begins(x, y)
    h.gear.habit.did('mouse')
    got.run()
  }

  /* On its way to her: what fits a part of her is welded there. */
  sent(to: Goal): void {
    this.onward = to === 'hatch' ? null : to
  }

  step(dt: number, h: Hands, r: Reach): void {
    this.walks = r.walks === true
    this.short = Math.max(0, this.short - dt)
    this.goesOn(h, r)
    if (this.walks) {
      this.now = this.over = null
      this.lies = 0
      return
    }
    this.sets(dt, h, r)
    const { spots, held: { item } } = h
    this.over = item === null || h.pointer === null || !spots.by ? null : spots.takes(item.kind, r.x, r.y, ARM.near)
    this.now = h.pointer === null || h.busy || h.held.grip ? null : graspAt(h, r.x, r.y, r.ship === true)
  }

  private goesOn(h: Hands, r: Reach): void {
    const { onward } = this
    if (onward === null || h.loose.sent.some((k) => k.to === onward)) {
      return
    }
    this.onward = null
    const seam = h.spots.seams.find((k) => k.part === onward && k.left > 0)
    const held = r.held && !this.walks
    if (seam !== undefined && (held || r.key) && !h.busy && h.held.item === null) {
      goWeld(h, seam, !held)
    }
  }

  /* Held at its place a moment it snaps in by itself, with the button still down. */
  private sets(dt: number, h: Hands, r: Reach): void {
    const { spots, held: { item, grip, at } } = h
    const to = item === null || !spots.by || !grip || !r.held || !h.pulled ? null : spots.takes(item.kind, at.x, at.y, ARM.part)
    this.lies = to === null || to === 'hatch' || to !== spots.takes(item?.kind ?? 'iron', r.x, r.y, ARM.near) ? 0 : this.lies + dt
    if (to !== null && this.lies > GRIP.dwell) {
      this.lies = 0
      h.bench.pilot.goal = null
      h.send(to)
    }
  }

  /* What the pointer is there. */
  kind(h: Hands): PointerKind {
    if (this.walks) {
      return 'cross'
    }
    if (h.held.grip) {
      return 'closed'
    }
    const { now } = this
    return now === null ? (h.torch.flame === null ? 'cross' : 'flame') : now.far === true ? 'cross' : now.does === 'weld' ? 'flame' : 'open'
  }

  /* Where his arm ends on the way to what lies beyond it: while the pointer is on it, or he pressed there. */
  end(h: Hands): Spot | null {
    const { now, short } = this
    const { bench: { here, pilot } } = h
    /* What is thrown or shot goes farther than his arm: with that in his hand only a press shows where the arm ends. */
    const seen = now?.far === true && !throws(h.gear.chosen)
    if (h.pointer === null || (!seen && short === 0)) {
      return null
    }
    return castTo({ x: pilot.col, y: seenAt(here, pilot) - ARM.breast }, now ?? h.pointer, ARM.reach, ARM.reach)
  }
}
