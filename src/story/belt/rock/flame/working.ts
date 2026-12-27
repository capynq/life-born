import type { Answerers } from '../../../force/answerers'
import type { Target } from '../../../force/force'
import { Use, type Press } from '../../../force/use'
import type { Gear, Picked } from '../../../gear/gear'
import type { Input } from '../../../flight/input'
import type { Walker } from '../../../station/walk/walker'
import type { Spot } from '../../look/lodeLine'
import { KEYS } from '../../../flight/keys.constants'

/* His gear on whatever of the rock answers it: which piece that is, the gear knows. */
export class Working {
  private readonly use: Use

  constructor(private readonly walker: Walker, private readonly gear: Gear, private readonly answerers: Answerers) {
    this.use = new Use(() => walker.stop())
  }

  /* What he works at now. */
  get on(): Target | null {
    return this.use.target
  }

  quench(): void {
    this.use.end()
  }

  /* What answers there, near enough or not. */
  at({ x, y }: Spot): Picked | null {
    return this.gear.pick((force, spare, reach) => this.answerers.aim(force, x, y, spare, reach))
  }

  near(t: Target): boolean {
    const { x, y } = this.walker.middle
    return this.walker.body.mode === 'stand' && t.near({ col: x, row: y })
  }

  step(dt: number, press: Press): void {
    this.use.step(dt, press)
    const { on, walker } = this
    if (on !== null) {
      walker.left = on.at.col < walker.body.x
    }
  }

  /* Held, it works; let go, it is out. `sent`: what this very press sent him to; `key`: the key is his hand here; `grips`: the button went down for his hands alone. True when it has just begun. */
  begin(input: Input, pointer: Spot, sent: Target | null, key: Target | null, grips = false): boolean {
    if (this.on !== null) {
      return false
    }
    const pressed = input.clicked || grips ? (this.at(pointer)?.target ?? null) : null
    if (pressed !== null && this.near(pressed)) {
      input.click()
      this.gear.habit.did('mouse')
      return this.start(pressed, pointer, pointer)
    }
    if (sent !== null && input.held && this.near(sent)) {
      return this.start(sent, { x: sent.at.col, y: sent.at.row }, pointer)
    }
    if (key === null || !this.near(key) || !input.took(KEYS.tool[0])) {
      return false
    }
    this.gear.habit.did('keys')
    /* A pointer that lies elsewhere leads no flame. */
    const led = input.leads ? this.at(pointer)?.target.at : undefined
    const on = led !== undefined && led.col === key.at.col && led.row === key.at.row
    return this.start(key, { x: key.at.col, y: key.at.row }, on ? pointer : null, true)
  }

  private start(target: Target, at: Spot, pointer: Spot | null, keyed = false): boolean {
    const piece = this.at(at)?.use
    if (piece === undefined) {
      return false
    }
    const { reach, strength } = this.gear.table[piece.piece]
    const { x, y } = this.walker.middle
    this.use.begin(target, { force: piece.force, reach, strength, by: 'pilot' }, { col: x, row: y }, pointer, undefined, keyed)
    return true
  }
}
