import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import type { Needs } from '../../flight/needs'
import { CALM_S, SHEET } from '../../hints/film/film.constants'
import { placeOf } from '../../hints/film/reel'
import { Sheet } from '../../hints/film/sheet'
import { Stage } from '../../hints/film/stage'
import { smallWord, wideOf } from '../../hints/paintHints'
import type { Answer } from '../answer/answers'
import type { Told } from '../answer/asks'
import type { Guide } from '../answer/guide'
import { CARD, CARD_EAGER, FILL } from './card.constants'
import { paintFill } from './fill'
import { paintWhat } from './what'

/* A small drawn card beside a gauge or a part of her: what it is for, how full it is, and what fills it. */
export class Card {
  private readonly sheet = new Sheet()
  private readonly what = new Stage(CARD)
  private readonly fill = new Stage()
  private readonly share = new Soft(0, CARD_EAGER)
  private said: Answer | null = null
  private t = 0
  private due = 0

  /* `calm`: two still pictures instead of a moving one. `low`: she stands on a ground. */
  constructor(private readonly needs: Needs, private readonly guide: Guide, private readonly calm: boolean, private readonly low = false) {}

  /* How far it is open. */
  get open(): number {
    return this.said === null ? 0 : this.share.x
  }

  get of(): Told | null {
    return this.said?.of ?? null
  }

  step(dt: number, now: Answer | null): void {
    this.t += dt
    this.due -= dt
    const { said } = this
    const same = now !== null && now.of === said?.of && now.part === said.part
    const share = this.share.step(same ? 1 : 0, dt)
    if (same) {
      this.said = now
    } else if (said === null || share < 0.06) {
      this.said = now
      this.t = 0
      this.due = 0
    }
  }

  /* It is shut at once. */
  rest(): void {
    this.said = null
    this.share.put(0)
  }

  private redraw(said: Answer): void {
    const { sheet, what, fill, needs, low } = this
    const t = this.calm ? Math.floor(this.t / CALM_S) * CALM_S : this.t
    const f = this.calm ? (Math.floor(this.t / CALM_S) % 2 === 0 ? 0.3 : 0.9) : (t / FILL.lasts) % 1
    const round = Math.floor(t / (this.calm ? CALM_S * 2 : FILL.lasts))
    what.set(f, t, [0, 1])
    fill.set(f, t, [0, 1])
    paintWhat(what, needs, said)
    paintFill(fill, { needs, guide: this.guide, low }, said, round)
    sheet.clear()
    sheet.stage(what.s, CARD.x, CARD.y)
    sheet.stage(fill.s)
    smallWord(sheet.s, said.word, CARD.x + Math.floor((CARD.w - wideOf(said.word) + 1) / 2), CARD.name, 1)
  }

  paint(p: Screen, to: { x: number; y: number }): void {
    const { said, share } = this
    if (said === null || share.x < 0.03) {
      return
    }
    if (this.due <= 0) {
      this.due = 1 / SHEET.hz
      this.redraw(said)
    }
    const at = placeOf(p, to)
    this.sheet.lay(p, at.x, at.y, to, share.x)
  }
}
