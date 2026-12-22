import { edgeInk, fillInk, routeInk, washInk } from './civInk'
import { C, RAMP } from './palette'
import { DERELICT_OUTER } from './plates.constants'

const outer = new Map<number, readonly number[]>()
const inner = new Map<number, readonly number[]>()

function kept(book: Map<number, readonly number[]>, key: number, make: () => readonly number[]): readonly number[] {
  const had = book.get(key)
  if (had !== undefined) {
    return had
  }
  const made = make()
  book.set(key, made)
  return made
}

/* The outside's five inks, dark to light: the people's hue, or a derelict's greys (hue -1). */
export function outerInks(hue: number): readonly number[] {
  return hue < 0 ? DERELICT_OUTER : kept(outer, hue, () => [C.abyss, washInk(hue), fillInk(hue), routeInk(hue), edgeInk(hue)])
}

/* The star ramp's step of a star of tone 0 to 1. */
export function starStep(tone: number): number {
  return Math.round(Math.min(1, Math.max(0, tone)) * (RAMP.star.length - 1))
}

/* The inside's five inks, dark to light, up to the star's own colour: a deep red star starts from maroon alone. */
export function innerInks(tone: number): readonly number[] {
  const k = starStep(tone)
  return kept(inner, k, () => (k <= 1 ? [C.void, C.maroon, RAMP.star[0], RAMP.star[1], RAMP.star[2]] : [C.maroon, C.rust, RAMP.star[k - 2], RAMP.star[k - 1], RAMP.star[k]]))
}

/* The star seen through a seam: a step hotter than its disc, up to pale. */
export function hotInk(tone: number): number {
  return RAMP.star[Math.max(starStep(tone), Math.min(4, starStep(tone) + 1))]
}
