import type { Screen } from '../base/screen'
import type { Works } from '../hands/works'
import { KNOB } from './knob.constants'
import { knobPlace } from './knobPlace'

/* Two cells of gold in a dark ring, so that it stands out on white and on blue; `a` is how much of the gold is left. */
export function inkKnob(p: Screen, x: number, y: number, a = 1): void {
  for (const e of [0, 1]) {
    p.ink(x + e, y - 1, KNOB.foot, 0.7)
    p.ink(x + e, y + 2, KNOB.foot, 0.9)
    p.ink(x - 1, y + e, KNOB.foot, 0.8)
    p.ink(x + 2, y + e, KNOB.foot, 0.8)
    p.ink(x, y + e, e === 0 ? KNOB.top : KNOB.side, a)
    p.ink(x + 1, y + e, KNOB.side, a)
  }
}

/* The knobs on her hull. */
export function paintKnobs(p: Screen, works: Works, t: number): void {
  const { here, finds } = works.bench
  for (const k of finds.lore.knobs.list) {
    const at = knobPlace(works, k)
    const x = Math.round(here.x(at.x))
    const y = Math.round(here.flat(at.y))
    p.glow(x, y, 5, KNOB.side, 0.16 + 0.06 * Math.sin(t * 1.1 + at.x), 3)
    inkKnob(p, x, y)
  }
}
