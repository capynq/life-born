import { clamp, smooth } from '../../base/math'
import { Screen } from '../../base/screen'
import type { Toward } from '../cue'
import type { Load } from '../../hands/things/load'
import type { Drawn } from '../../station/view/sprites'
import { OPEN, type Told } from '../../rounds/told'
import type { Role } from '../../village/roles/role'
import { paintMark, paintPointer } from '../../paint/pointer'
import { STAGE } from './film.constants'

type Span = readonly [number, number]

/* Where a film plays, and how far it has come: `f` runs from 0 to 1 and begins again. */
export class Stage {
  readonly s = new Screen()
  f = 0
  t = 0
  /* It is done with the mouse: its pointer is seen. */
  mouse = false
  /* It draws the thing along. */
  draws = false
  /* It is only pointed with, and a key does it. */
  aims = false
  /* What he has in his hands, or is about to take. */
  load: Load = 'iron'
  /* The same on a station. */
  bears: Drawn | 'small' = 'iron'
  /* What it makes of the one who gets it, if that is known. */
  makes: Role | null = null
  /* The key that leads there: the film goes that way. */
  toward: Toward = 'd'
  /* In a thought the key of its deed is shown: whether his hands work by the keys, and that nothing may move. */
  keys: { readonly byKeys: boolean; readonly calm: boolean } | null = null
  /* What a look told of a world. */
  told: Told = OPEN
  private span: Span = [0, 1]
  private before: Span | null = null

  constructor({ w, h }: { w: number; h: number } = STAGE) {
    this.s.size(w, h, false)
  }

  set(f: number, t: number, span: Span, before: Span | null = null): void {
    this.f = f
    this.t = t
    this.span = span
    this.before = before
  }

  /* What goes to the right goes to the left. */
  mirror(): void {
    const { px32, w, h } = this.s
    for (let j = 0; j < h; j++) {
      px32.subarray(j * w, (j + 1) * w).reverse()
    }
  }

  /* 0 before one share of the film, 1 after the other, and softly from one to the other. */
  at(from: number, to: number): number {
    return smooth(from, to, this.f)
  }

  in(from: number, to: number): boolean {
    return this.f >= from && this.f < to
  }

  /* The key is down; and how much of its time it was. */
  get down(): boolean {
    return this.in(...this.span) || (this.before !== null && this.in(...this.before))
  }

  get held(): number {
    return clamp((this.f - this.span[0]) / (this.span[1] - this.span[0]))
  }

  /* How far the pointer still is from what it goes to, 1 to 0. */
  get away(): number {
    return 1 - smooth(0, this.span[0] * 0.8, this.f)
  }

  /* The pointer comes to a place, and where its button goes down a ring opens. While it is held it may go on by dx, dy. */
  hand(x: number, y: number, dx = 0, dy = 0): void {
    if (!this.mouse && !this.aims) {
      return
    }
    const [from] = this.span
    const { away } = this
    paintPointer(this.s, x + dx - away * 16, y + dy + away * 13, this.mouse && this.down)
    if (this.aims) {
      return
    }
    const ring = (this.f - from) / 0.16
    if (ring > 0 && ring < 1) {
      paintMark(this.s, x, y, ring)
    }
  }
}
