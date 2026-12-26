import type { Screen } from '../../../../base/screen'
import { Letters, paintCells } from '../../../../scan/letters'
import { FIGURES } from '../../../../start/wait/loading.constants'
import { UNITS, ONE } from '../years.constants'
import { yearsTold } from '../years'
import { PANEL, TINT } from './panel.constants'

/* The years in the large figures of the age, and their word. */
export class YearsPaint {
  private readonly letters = new Letters()

  /* The words are cut before they are needed. */
  bake(): void {
    ;[...UNITS.map((u) => u.word), ONE].find((word) => this.letters.wide(word) === 0)
  }

  /* `share` 0 to 1: they come and go from the middle row on. */
  paint(p: Screen, years: number, share: number): void {
    const { years: { scale, digit, gap, blank, wide }, top } = PANEL
    const { figures, word } = yearsTold(years)
    /* Every figure has the same room, or the number would tremble as it runs. */
    const wideOf = (c: string): number => (c === ' ' ? blank : (c === '.' ? FIGURES[c][0].length : wide) * scale + digit)
    const long = [...figures].reduce((n, c) => n + wideOf(c), 0) + gap + this.letters.wide(word)
    let x = Math.round((p.w - long) / 2)
    for (const c of figures) {
      if (c !== ' ') {
        const rows = FIGURES[c]
        const h = rows.length * scale
        paintCells(p, x, top, { w: rows[0].length * scale, h, lit: (i, j) => Math.abs(j - h / 2) <= (h / 2) * share && rows[Math.floor(j / scale)]?.[Math.floor(i / scale)] === '#' }, TINT.figure)
      }
      x += wideOf(c)
    }
    if (share > 0.5) {
      this.letters.paint(p, word, x + gap, top + 8, TINT.word)
    }
  }
}
