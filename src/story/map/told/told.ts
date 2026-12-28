import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { ORIGIN } from '../../dash/brokenPane.constants'
import type { Needs } from '../../flight/needs'
import { NAMES } from '../../dash/answer/answer.constants'
import { paintBack } from '../../hints/paintHints'
import { Letters } from '../../scan/letters'
import { RING, RING_INK, TOLD, WORD } from '../map.constants'
import { paintRing } from '../paintLights'
import type { Spot } from '../stars/room'
import type { Body } from '../../hints/near/clear'

/* One word at a place of the picture, or none where something else tells it; a `star` has a ring about it. */
export interface Word {
  word: string
  at: Spot
  star: boolean
  /* It is out of reach. */
  far?: boolean
  /* Something else stands over it. */
  under?: boolean
}

/* What the map says of a thing in one word: a sign while it is pointed at, a star for a while after it was clicked. */
export class Told {
  now: Word | null = null
  private readonly letters = new Letters()
  private readonly share = new Soft(0, TOLD.eager)
  private left = 0

  /* `over`: what the pointer is on. `clicked`: what was asked by a click just now. */
  step(dt: number, over: Word | null, clicked: Word | null): void {
    this.left = clicked === null ? this.left - dt : TOLD.stays
    const next = clicked ?? (this.left > 0 ? this.now : over)
    this.now = next ?? this.now
    this.share.step(next === null ? 0 : 1, dt)
  }

  /* The word at a star, while it stands there. */
  body(wide: number): Body | null {
    const { now, letters } = this
    if (now === null || now.word === '' || this.share.x < 0.03) {
      return null
    }
    const { x, y } = this.spot(now, wide)
    return { x, y: y + WORD.high, half: letters.wide(now.word) / 2 + WORD.wide, high: 2 * WORD.high }
  }

  private spot({ word, at, under = false }: Word, wide: number): Spot {
    const half = this.letters.wide(word) / 2
    return { x: clamp(at.x, half + TOLD.edge, wide - half - TOLD.edge), y: under || at.y - TOLD.over < TOLD.edge ? at.y + TOLD.over : at.y - TOLD.over }
  }

  paint(s: Screen, a: number): void {
    const { now, letters } = this
    const f = clamp(this.share.x) * a
    if (now === null || f < 0.03) {
      return
    }
    const { word, at, star } = now
    if (star) {
      paintRing(s, at.x, at.y, RING.r + (1 - this.share.x) * RING.opens, RING_INK, f * TOLD.ring)
    }
    if (word === '') {
      return
    }
    const half = letters.wide(word) / 2
    const { x, y } = this.spot(now, s.w)
    paintBack(s, x, y + 1, half + WORD.wide, WORD.high, f)
    letters.paint(s, word, Math.round(x - half), Math.round(y - 5), TOLD.ink, f)
  }
}

/* Where a stone broke her window: it lies over the stars, and is none. On foot there is no window before him, and a whole one has nothing to say. */
export function crackAt({ w, h, foot, needs }: { w: number; h: number; foot: boolean; needs: Pick<Needs, 'hurt'> }, mx: number, my: number): Word | null {
  const at = { x: w * ORIGIN.x, y: h * ORIGIN.y }
  return !foot && needs.hurt('window') && Math.hypot(mx - at.x, my - at.y) < h * TOLD.crack ? { word: NAMES.window, at, star: false } : null
}
