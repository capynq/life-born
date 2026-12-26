import { bayer, clamp, hash, mix, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import type { Input } from '../../flight/input'
import { paintBack } from '../../hints/paintHints'
import { paintKey, roomOf } from '../../hints/keycap'
import { Letters } from '../../scan/letters'
import { METAL, WELL } from '../dash.constants'
import { CHART, CHART_INK, CHART_KEY, CHART_WORD, STARS, WAYS } from './chart.constants'

const tone = (a: RGB, b: RGB, f: number): RGB => [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]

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
    this.plate(p, x, y)
    this.chart(p, x, y)
    if (this.told.x > 0.03) {
      this.tell(p, x, this.told.x)
    }
  }

  private plate(p: Screen, x: number, y: number): void {
    const { half, high } = CHART
    for (let j = -high; j <= p.h - 1 - y; j++) {
      for (let i = -half; i <= half; i++) {
        const corner = Math.abs(i) === half && j === -high
        if (corner) {
          continue
        }
        const hole = Math.abs(i) <= half - 3 && j > -high + 2 && j < high - 2
        const rim = !hole && Math.abs(i) <= half - 2 && j > -high + 1 && j < high - 1
        const grain = hash((i >> 1) * 31 + (j >> 1) * 517, 9) * 0.5 + bayer(i + 200, j + 40) * 0.5
        const k = j === -high ? 5 : Math.abs(i) === half ? 1 : rim ? (j < 0 ? 1 : 4) : clamp(Math.floor(2.6 + grain * 0.7 - (j + high) * 0.03), 1, 4)
        const c = hole ? WELL[j < -3 ? 0 : 1] : METAL[k]
        p.ink(x + i, y + j, rim && this.lit.x > 0 ? tone(c, CHART_INK.lit, this.lit.x * 0.8) : c)
      }
    }
  }

  private chart(p: Screen, x: number, y: number): void {
    const lit = this.lit.x
    for (const [a, b] of WAYS) {
      p.stroke(x + STARS[a][0], y + STARS[a][1], x + STARS[b][0], y + STARS[b][1], tone(CHART_INK.line, CHART_INK.lit, lit), 0.55 + 0.3 * lit)
    }
    STARS.forEach(([i, j], k) => {
      p.ink(x + i, y + j, CHART_INK.star)
      if (k < 4) {
        for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          p.ink(x + i + u, y + j + v, CHART_INK.star, 0.35 + 0.35 * lit)
        }
      }
    })
    if (lit > 0.02) {
      p.glow(x, y, CHART.half * 1.9, CHART_INK.lit, lit * 0.22, 5)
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
