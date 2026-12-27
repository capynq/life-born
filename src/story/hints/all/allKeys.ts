import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { Still } from '../../base/still'
import type { Input } from '../../flight/input'
import { KEYS } from '../../flight/keys.constants'
import type { Place, Tells } from '../cue'
import type { Key, Sign } from '../hints.constants'
import { paintKey, roomOf } from '../keycap'
import { signOf } from '../manner'
import { OPENER, PAGE } from './all.constants'
import { paintPage, rowsOfPage } from './paintPage'

type Hand = Pick<Input, 'took' | 'tap' | 'heard' | 'forget' | 'drop' | 'seen' | 'px' | 'py' | 'mouse'>

/* The one place where every key is found: it opens by its own key or a click on the small one drawn above. The game is held meanwhile, and goes on at the first press of anything, which does nothing else. */
export class AllKeys {
  open = false
  private place: Place = 'none'
  private tool: Sign = 'spark'
  private idle: Key | null = null
  private wide = 0
  private readonly shows = new Soft(0, PAGE.eager)
  private readonly lit = new Soft(0, OPENER.eager)
  private readonly quiet = new Still()

  /* `held`: told when the game is held and when it goes on. */
  constructor(private readonly input: Hand, private readonly held: (on: boolean) => void = () => undefined) {}

  /* How far it stands before all else. */
  get share(): number {
    return clamp(this.shows.x)
  }

  /* Before the scene steps: what it takes is nobody else's. */
  step(dt: number): void {
    const { input } = this
    const here = this.place !== 'none'
    const over = here && this.wide > 0 && input.seen && Math.abs(input.px - (this.wide - OPENER.right)) <= OPENER.half && Math.abs(input.py - OPENER.top) <= OPENER.half
    this.lit.step(over ? 1 : 0, dt)
    if (this.open) {
      this.open = here && !input.heard().some((k) => !k.up) && !input.tap()
      if (!this.open) {
        this.turns(false)
      }
    } else if (here && (input.took(KEYS.keys[0]) || (over && input.tap()))) {
      this.open = true
      this.turns(true)
    }
    this.shows.step(this.open ? 1 : 0, dt)
  }

  private turns(on: boolean): void {
    if (on) {
      this.input.heard()
      this.input.forget()
    } else {
      this.input.drop()
    }
    this.held(on)
  }

  see({ place = 'none', gear, idle = null }: Tells): void {
    this.place = place
    this.tool = signOf(gear)
    this.idle = idle
  }

  paint(p: Screen): void {
    this.wide = p.w
    if (this.place !== 'none') {
      const { w, h } = roomOf('h', 'small')
      paintKey(p, 'h', 'small', { x: Math.round(p.w - OPENER.right - w / 2), y: Math.round(OPENER.top - h / 2), a: OPENER.rest + (1 - OPENER.rest) * Math.max(this.lit.x, this.share), down: this.open })
    }
    const { place, tool, idle, input: { mouse: byMouse } } = this
    const a = Math.round(this.share * PAGE.steps) / PAGE.steps
    if (a > 0) {
      this.quiet.paint(p, `${place}|${tool}|${idle}|${byMouse}|${a}`, rowsOfPage(), (s) => paintPage(s, { place, tool, idle, byMouse, a }))
    }
  }
}
