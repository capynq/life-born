import type { Framebuffer } from '../render/framebuffer'
import { starMarks, type StarMarks } from '../render/rare/markBook'
import { drawMarksOver, drawMarksUnder, drawSoot, placeAt } from '../render/rare/starMarks'
import type { Partner } from '../render/rare/sootShells'
import { stillMoment } from '../render/starTime'
import { MARK_STEPS, MARKED_LEAST_PX, MARKED_RADIUS } from './starFace.constants'

/* What a rare star wears, on a card: still, and the star small enough that it fits the frame. */

/* The marks of a star at the steps a card tells apart, so that one coming in is not painted anew each tick. */
export function cardMarks(id: number): StarMarks | undefined {
  const marks = starMarks.of(id)
  if (marks === undefined) {
    return undefined
  }
  const step = (v: number): number => Math.ceil(v * MARK_STEPS) / MARK_STEPS
  return { ...marks, disc: step(marks.disc), soot: step(marks.soot), bow: step(marks.bow), dust: step(marks.dust), bowX: Math.round(marks.bowX * MARK_STEPS) / MARK_STEPS, bowY: Math.round(marks.bowY * MARK_STEPS) / MARK_STEPS }
}

/* The radius of a star alone in its frame, whose art pixels are `k` to one of the 48-pixel frame. */
export function markedRadius(own: number, marks: StarMarks | undefined, k = 1): number {
  if (marks === undefined) {
    return own
  }
  let most = own
  for (const part of ['disc', 'soot', 'bow', 'dust'] as const) {
    if (marks[part] > 0) {
      most = Math.min(most, Math.max(MARKED_RADIUS[part], MARKED_LEAST_PX[part] / k))
    }
  }
  return most
}

export function marksKey(marks: StarMarks | undefined): string {
  return marks === undefined ? '' : [marks.disc, marks.soot, marks.bow, marks.bow > 0 ? marks.bowX : 0, marks.bow > 0 ? marks.bowY : 0, marks.dust].join(',')
}

export function paintSoot(fb: Framebuffer, id: number, marks: StarMarks | undefined, cx: number, cy: number, r: number, partner: Partner | null): void {
  drawSoot(fb, placeAt(cx, cy, r, id), marks, stillMoment(), partner)
}

/* The marks of a star round the drawing of it. */
export function paintMarked(fb: Framebuffer, id: number, marks: StarMarks | undefined, mass: number, giant: boolean, cx: number, cy: number, r: number, star: () => void): void {
  drawMarksUnder(fb, placeAt(cx, cy, r, id), marks, mass, giant, stillMoment())
  star()
  drawMarksOver(fb, placeAt(cx, cy, r, id), marks, stillMoment())
}
