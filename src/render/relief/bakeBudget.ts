import { bakeStep, GROUND_WIDTHS, type Bake } from './groundBake'
import { BUDGET_MS, FRAME_MS, WIDTH_PER_R } from './bakeBudget.constants'

let windowStart = Number.NEGATIVE_INFINITY
let spent = 0

export function groundWidthFor(R: number): number {
  let best = GROUND_WIDTHS[0]
  for (const w of GROUND_WIDTHS) {
    if (w <= R * WIDTH_PER_R) {
      best = w
    }
  }
  return best
}

/* Takes steps, until one returns false, while this frame's budget lasts. */
export function workWithin(step: () => boolean): void {
  let now = performance.now()
  if (now - windowStart > FRAME_MS) {
    windowStart = now
    spent = 0
  }
  const from = now
  const left = BUDGET_MS - spent
  while (now - from < left && step()) {
    now = performance.now()
  }
  spent += now - from
}

/* Bakes toward a level within it. */
export function bakeWithin(bake: Bake, width: number): void {
  workWithin(() => bakeStep(bake, width))
}
