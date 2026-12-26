import type { Cell } from '../land/here'
import type { Answerer, Blow, Force, Target } from './force'
import { BLOWS } from './force.constants'

/* All of a scene that answers a force, and the blows its things send out themselves. */
export class Answerers {
  private readonly list: Answerer[] = []
  private readonly queue: Blow[] = []

  add(answerer: Answerer): void {
    this.list.push(answerer)
  }

  /* The nearest that answers under a place of the picture; `spare`: the living are passed by. `reach`: of the piece that asks. */
  aim(force: Force, x: number, y: number, spare = false, reach = 0): Target | null {
    let best: Target | null = null
    for (const k of this.list) {
      const t = k.aim(force, x, y, reach)
      if (t !== null && !(spare && t.harms === true) && (best === null || t.off < best.off)) {
        best = t
      }
    }
    return best
  }

  /* What is to be done from a place whatever one looks at. */
  ahead(force: Force, from: Cell): Target | null {
    for (const k of this.list) {
      const t = k.ahead?.(force, from) ?? null
      if (t !== null) {
        return t
      }
    }
    return null
  }

  /* All that answers a force about a place. */
  around(force: Force, at: Cell, reach: number): Target[] {
    return this.list.flatMap((k) => k.around?.(force, at, reach) ?? [])
  }

  /* Taken up in the next step. One passed on is weaker, and after a few hops it ends; where too many wait, the weakest gives way. */
  send(blow: Blow): void {
    const hop = blow.hop === undefined ? 0 : blow.hop + 1
    if (hop > BLOWS.hops) {
      return
    }
    const sent: Blow = { ...blow, lead: undefined, hop, strength: hop === 0 ? blow.strength : blow.strength * BLOWS.fades }
    if (this.queue.length < BLOWS.queued) {
      this.queue.push(sent)
      return
    }
    let weakest = 0
    for (let i = 1; i < this.queue.length; i++) {
      if (this.queue[i].strength < this.queue[weakest].strength) {
        weakest = i
      }
    }
    if (this.queue[weakest].strength < sent.strength) {
      this.queue[weakest] = sent
    }
  }

  step(dt: number): void {
    for (const k of this.list) {
      k.rest?.(dt)
    }
    const n = Math.min(this.queue.length, BLOWS.most)
    for (let i = 0; i < n; i++) {
      this.strike(this.queue[i])
    }
    if (n > 0) {
      this.queue.splice(0, n)
    }
  }

  /* Another ground: what was on its way strikes nothing. */
  clear(): void {
    this.queue.length = 0
  }

  private strike(blow: Blow): void {
    for (const t of this.around(blow.force, blow.at, blow.reach)) {
      t.hit(blow, BLOWS.moment)
    }
  }
}
