import type { Input } from '../../flight/input'
import type { PointerKind } from '../../flight/point/pointer.constants'
import type { Worn } from '../line/find'
import type { Spot } from '../plans/plan'
import type { Walker } from '../walk/walker'
import { ARM as HAND } from '../../hands/hands.constants'
import type { Goal } from './errands'

/* What lies under the pointer for his hands or his flame; `far`: out of his reach where he is. */
export interface Under { what: Goal | 'torn'; far: boolean; at: Spot }

/* The button as his flame knows it: it went down on what is open in this very step, and it is still down. `any`: it went down, wherever that was. */
export interface Flaming { pressed: boolean; down: boolean; any?: boolean }

interface Of {
  input: Input
  walker: Walker
  gear?: Worn
  /* What a press there would be for. */
  under(at: Spot): Under | null
  does(what: Goal, at: Spot): void
}

const BURNS: ReadonlySet<string> = new Set(['torn', 'gap', 'leak', 'hole'])
const COMES: ReadonlySet<string> = new Set(['socket', 'seat', 'rod', 'ship', 'give', 'hide', 'bottle', 'breaker'])

/* The left button out here, with "Mouse control" off: the work of his hands, where he stands. It never walks him. */
export class ByHand {
  now: Under | null = null
  readonly flame: Flaming = { pressed: false, down: false, any: false }
  /* The button that took a thing is still down: led to its place and let go there, it is set. */
  bears = false
  /* Where the hand and he himself were when it was taken, and whether either has led it away from there: a mere click only takes. */
  private from = { x: 0, y: 0, col: 0 }
  private led = false
  private deed: Under | null = null

  constructor(private readonly of: Of) {}

  /* `free`: he has his hands for it. */
  step(at: Spot, free: boolean): void {
    const { input, walker } = this.of
    const on = !input.mouse && input.leads
    this.now = on && free && walker.roped === null ? this.of.under(at) : null
    const { now, flame } = this
    const reached = now !== null && !now.far ? now : null
    const burns = reached !== null && BURNS.has(reached.what)
    flame.any = on && input.grip()
    const pressed = flame.any && reached !== null
    this.led ||= this.bears && Math.max(Math.hypot(input.mx - this.from.x, input.my - this.from.y), Math.abs(walker.body.x - this.from.col)) >= HAND.still
    const drops = this.bears && this.led && !input.grips && !input.lost && reached !== null && COMES.has(reached.what)
    this.bears &&= input.grips
    flame.pressed = pressed && burns
    flame.down = on && input.grips
    this.deed = (pressed && !burns) || drops ? reached : null
    if (pressed) {
      this.of.gear?.habit?.did('mouse')
    }
  }

  /* What was pressed, or let go at its place, is done now. */
  acts(): void {
    const { deed, of } = this
    this.deed = null
    if (deed !== null && deed.what !== 'torn') {
      this.bears = of.input.grips && !COMES.has(deed.what)
      this.from = { x: of.input.mx, y: of.input.my, col: of.walker.body.x }
      this.led = false
      of.does(deed.what, deed.at)
    }
  }

  /* The place under the pointer that would take what he has with him, if the button goes down or up there. */
  get place(): Spot | null {
    const { now } = this
    return now !== null && !now.far && COMES.has(now.what) ? now.at : null
  }

  /* What the pointer is there. */
  kind(burning: boolean): PointerKind {
    const { now, bears } = this
    if (bears) {
      return 'closed'
    }
    return now === null || now.far ? (burning && this.flame.down ? 'flame' : 'cross') : BURNS.has(now.what) ? 'flame' : 'open'
  }
}
