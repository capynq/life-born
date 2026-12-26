import type { RGB } from '../../../../base/math'
import type { Screen } from '../../../../base/screen'
import { Still } from '../../../../base/still'
import type { Key } from '../../../../hints/hints.constants'
import { paintBack, smallWord, wideOf } from '../../../../hints/paintHints'
import { paintKey, roomOf } from '../../../../hints/keycap'
import { AGE, type Age } from '../night'
import type { Pace } from '../pace'
import { PACE, PACES } from '../steer.constants'
import type { Years } from '../years'
import { paintGlyph } from './glyph'
import { MOON, PANEL, SEEN, TAP_S, TINT, WORD } from './panel.constants'
import { AGES_SEEN } from './signs.constants'
import { YearsPaint } from './yearsPaint'

/* What the panel shows. */
export interface Steered {
  years: Years
  age: Age
  goal: number | null
  pace: Pace
  /* How much of the ages and the pace is seen: they go when he wakes, and the years stay. */
  share: number
}

/* The sleep and how it is steered, all in one place: the years, what the place has grown to and what comes next, and the pace. */
export class Panel {
  private readonly years = new YearsPaint()
  private readonly back = new Still()
  private readonly still = new Still()
  private moon = 0
  /* Since each key was pressed, in seconds. */
  private readonly taps: Partial<Record<Key, number>> = {}

  constructor(private readonly calm: boolean) {}

  bake(): void {
    this.years.bake()
  }

  step(dt: number, { seen }: Pace, by: number, until: boolean): void {
    this.moon = (this.moon + dt * MOON[Math.max(0, seen)]) % 1
    const { taps } = this
    for (const key of ['a', 'd', 'w'] as const) {
      const now = key === 'w' ? until : key === 'a' ? by < 0 : by > 0
      taps[key] = now ? 0 : (taps[key] ?? TAP_S) + dt
    }
  }

  paint(p: Screen, { years, age, goal, pace, share }: Steered): void {
    if (share > 0) {
      const { refused } = pace
      const off = refused.ago < PACE.refuses && !this.calm ? Math.round(Math.sin(refused.ago * 38) * 2 * (1 - refused.ago / PACE.refuses)) : 0
      const near = Math.ceil(age.near * PANEL.ages.dots) / PANEL.ages.dots
      const down = (['a', 'd', 'w'] as const).filter((k) => (this.taps[k] ?? TAP_S) < TAP_S).join('')
      const [first, last] = rowOf(age.at)
      const { back } = PANEL
      const half = ((last - first) / 2) * PANEL.ages.apart + back.x
      const mid = Math.round(p.w / 2)
      const part = [0, back.y + back.high + 2, mid - half - 2, mid + half + 2] as const
      this.back.fade(p, `${first}`, part, share, (s) => paintBack(s, s.w / 2, back.y, half, back.high, back.a))
      this.still.fade(p, `${age.at}|${near}|${goal}|${pace.seen}|${pace.most}|${off}|${down}`, part, share, (s) => {
        this.ages(s, { at: age.at, near }, goal, down)
        this.pace(s, pace, off, down)
      })
      this.dial(p, share)
    }
    if (years.share > 0) {
      this.years.paint(p, years.shown, years.share)
    }
  }

  /* One after the other: those that were, small and dim; the present one, lit; what comes as shapes, and a line of dots toward the next that says how near it is. */
  private ages(p: Screen, { at, near }: Age, goal: number | null, down: string): void {
    const { ages: { y: Y, scale, dots, flag, key }, dial } = PANEL
    const [first, last] = rowOf(at)
    const placeOf = (n: number): number => Math.round(p.w / 2 + (n - (first + last) / 2) * PANEL.ages.apart)
    const picture = (n: number, much: number, one?: RGB): void => paintGlyph(p, AGES_SEEN[n], placeOf(n), Y, much, scale, one)
    for (let n = first; n <= last; n++) {
      const x = placeOf(n)
      if (n === at) {
        p.glow(x, Y, 26, TINT.lit, 0.3, 4)
        picture(n, SEEN.now)
      } else if (n < at) {
        picture(n, SEEN.over)
      } else if (n === goal) {
        picture(n, SEEN.now, TINT.mark)
      } else {
        picture(n, n === at + 1 ? SEEN.next : SEEN.later, TINT.quiet)
      }
      for (let k = 0; k < dots && n < last; k++) {
        const on = n < at || (n === at && k < near * dots)
        square(p, Math.round(x + PANEL.ages.apart / 2 + (k - (dots - 1) / 2) * 5), Y, on ? TINT.lit : TINT.none, n >= at ? 1 : SEEN.over)
      }
    }
    if (at < last) {
      const x = placeOf(goal ?? at + 1)
      const { w } = roomOf('w', 'small')
      const long = w + WORD.gap + wideOf(WORD.until)
      const x0 = Math.round(x - long / 2)
      paintKey(p, 'w', 'small', { x: x0, y: Y + key, a: 1, down: down.includes('w') })
      smallWord(p, WORD.until, x0 + w + WORD.gap, Y + key + 2, goal === null ? 0.75 : 1)
      for (let i = -dial.rx / 2; i <= dial.rx / 2 && goal !== null; i++) {
        p.ink(x + i, Y + flag, TINT.mark, 1)
        p.ink(x + i, Y + flag + 1, TINT.mark, 1)
      }
    }
  }

  /* From years to ages: five marks, each larger than the last; those this place has no use for stay hollow, and none is lit while the years rest. */
  private pace(p: Screen, { seen, most }: Pace, off: number, down: string): void {
    const { pace: { y, wide, gap, key } } = PANEL
    const long = PACES.length * (wide + gap) - gap
    const x0 = Math.round((p.w - long) / 2) + off
    PACES.forEach((_, n) => {
      const high = 2 + n
      for (let j = 0; j < high; j++) {
        for (let i = 0; i < wide; i++) {
          const rim = j === 0 || j === high - 1 || i === 0 || i === wide - 1
          if (n <= most || (rim && (i + j) % 2 === 0)) {
            p.ink(x0 + n * (wide + gap) + i, y - j, n <= seen ? TINT.lit : n <= most ? TINT.quiet : TINT.none, n === seen ? 1 : 0.62)
          }
        }
      }
    })
    const { w, h } = roomOf('a', 'small')
    paintKey(p, 'a', 'small', { x: x0 - key - w, y: y - h + 2, a: seen > 0 ? 1 : 0.4, down: down.includes('a') })
    paintKey(p, 'd', 'small', { x: x0 + long + key, y: y - h + 2, a: seen >= 0 && seen < most ? 1 : 0.4, down: down.includes('d') })
  }

  /* A moon that runs over a bit of sky, the faster the years go. */
  private dial(p: Screen, a: number): void {
    const { dial: { rx, ry, up, moon }, pace: { y } } = PANEL
    const Y = y - up
    const mid = Math.round(p.w / 2)
    for (let i = -rx; i <= rx; i += 4) {
      p.ink(mid + i, Y - Math.round(ry * Math.sqrt(1 - (i / rx) ** 2)), TINT.quiet, a * 0.7)
    }
    const f = this.calm ? 0.5 : this.moon
    const x = Math.round(mid - rx * Math.cos(f * Math.PI))
    const top = Math.round(Y - ry * Math.sin(f * Math.PI))
    const lit = a * Math.min(1, Math.sin(f * Math.PI) * 3)
    for (let j = -moon; j <= moon; j++) {
      for (let i = -moon; i <= moon; i++) {
        if (i * i + j * j <= moon * moon + 1) {
          p.ink(x + i, top + j, TINT.mark, lit)
        }
      }
    }
  }
}

/* The ages that stand in the row: where nobody lives it ends with the first people. */
const rowOf = (at: number): [first: number, last: number] => (at < AGE.village ? [AGE.bare, AGE.village] : [AGE.camps, AGE.stars])

function square(p: Screen, x: number, y: number, c: RGB, a: number): void {
  for (let k = 0; k < 4; k++) {
    p.ink(x + (k & 1), y + (k >> 1), c, a)
  }
}
