import { clamp, smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import type { Input } from '../../flight/input'
import { paintBack } from '../../hints/paintHints'
import { paintKey, roomOf } from '../../hints/keycap'
import { Letters } from '../../scan/letters'
import { CHART, CHART_KEY, CHART_WORD } from './chart.constants'
import { paintChart } from './paintChart'

/* The one way to the star map by the mouse: a small chart beside her gauges, and at the same place while he is on a ground. Pointed at it lights up and tells its key. */
export class ChartButton {
  over = false
  /* The map is open: it stays lit. */
  open = false
  private readonly letters = new Letters()
  private readonly up = new Soft(0, CHART.rises)
  private readonly lit = new Soft(0, CHART.eager)
  private readonly told = new Soft(0, CHART.eager)
  private w = 0
  private h = 0

  /* Its middle on the picture. */
  get at(): { x: number; y: number } {
    return { x: Math.round(this.w / 2) + CHART.x, y: this.h - CHART.up }
  }

  /* `there`: it can be used now. True when it was pressed, and that press is nobody else's. */
  step(dt: number, input: Pick<Input, 'mx' | 'my' | 'seen' | 'clicked' | 'click'>, there: boolean): boolean {
    this.up.step(there ? 1 : 0, dt)
    const { x, y } = this.at
    this.over = there && input.seen && Math.abs(input.mx - x) <= CHART.half + CHART.more && Math.abs(input.my - y) <= CHART.high + CHART.more * 2
    this.lit.step(this.over || this.open ? 1 : 0, dt)
    this.told.step(this.over ? 1 : 0, dt)
    return this.over && input.clicked && input.click()
  }

  paint(p: Screen): void {
    this.w = p.w
    this.h = p.h
    const up = clamp(this.up.x)
    if (up < 0.01) {
      return
    }
    const { x } = this.at
    const y = this.at.y + Math.round((1 - smooth(0, 1, up)) * (CHART.up + CHART.high + 2))
    paintChart(p, x, y, this.lit.x)
    if (this.told.x > 0.03) {
      this.tell(p, x, this.told.x)
    }
  }

  /* Its key and one word over it, as her gauges tell theirs. */
  private tell(p: Screen, x: number, a: number): void {
    const { letters } = this
    const word = this.open ? CHART_WORD.shuts : CHART_WORD.opens
    const key = roomOf(CHART_KEY, 'small')
    const all = key.w + 5 + letters.wide(word)
    const y = p.h - CHART.over
    paintBack(p, x, y - 4, all / 2 + 10, 13, a)
    paintKey(p, CHART_KEY, 'small', { x: Math.round(x - all / 2), y: y - 8, a, down: false })
    letters.paint(p, word, x - all / 2 + key.w + 5, y - 10, [232, 238, 255], clamp(a * 1.6 - 0.4))
  }
}
