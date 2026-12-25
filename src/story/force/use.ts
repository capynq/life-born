import type { Cell } from '../land/here'
import { apart } from '../village/lay/lie'
import type { Blow, Lead, Target } from './force'
import { BLOWS } from './force.constants'

export type Stroke = Pick<Blow, 'force' | 'reach' | 'strength' | 'by'>

/* What of the hand and the keys a use is led by. */
export interface Press {
  x: number
  y: number
  held: boolean
  key: boolean
  wx: number
  wy: number
}

/* One thing used on one target, for as long as the button or the key that began it is down. */
export class Use {
  target: Target | null = null
  private wound = 0
  private blow: Blow | null = null
  private from: Cell = { col: 0, row: 0 }
  /* How far off it was when it began. */
  private span = 0
  private again: (() => void) | undefined
  private readonly lead: Lead = { x: 0, y: 0, wx: 0, wy: 0, mouse: false }

  /* `engaged`: his body is taken by it for this step. */
  constructor(private readonly engaged: () => void) {}

  /* `from`: he who holds it, as he moves. `at`: the pointer, where it is used by hand; null by the key. `again`: asked if the thing gets out of reach while led by the pointer, and it does not live. */
  begin(target: Target, stroke: Stroke, from: Cell, at: { x: number; y: number } | null, again?: () => void): void {
    this.from = from
    this.span = apart(from, target.at)
    this.again = again
    const dx = target.at.col - from.col
    const dy = target.at.row - from.row
    const d = Math.hypot(dx, dy) || 1
    Object.assign(this.lead, { x: at?.x ?? 0, y: at?.y ?? 0, wx: 0, wy: 0, mouse: at !== null })
    this.blow = { ...stroke, at: target.at, dir: { x: dx / d, y: dy / d }, lead: this.lead }
    this.target = target
    this.wound = 0
    target.begin?.(this.blow)
  }

  step(dt: number, press: Press): void {
    const { target, blow, lead } = this
    if (target === null || blow === null) {
      return
    }
    if (!(lead.mouse ? press.held : press.key) || target.over?.() === true) {
      this.end()
      return
    }
    if (!target.near(this.from) && apart(this.from, target.at) > this.span + BLOWS.slack) {
      const again = lead.mouse && target.harms !== true ? this.again : undefined
      this.end()
      again?.()
      return
    }
    this.engaged()
    if (target.harms === true && this.wound < BLOWS.windup) {
      this.wound += dt
      return
    }
    lead.x = press.x
    lead.y = press.y
    lead.wx = press.wx
    lead.wy = press.wy
    target.hit(blow, dt)
    if (target.over?.() === true) {
      this.end()
    }
  }

  /* Letting go calls a wind-up off. */
  end(): void {
    this.target = null
    this.blow = null
    this.again = undefined
    this.wound = 0
  }
}
