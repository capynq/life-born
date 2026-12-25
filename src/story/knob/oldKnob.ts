import type { Screen } from '../base/screen'
import { seenAt } from '../hands/bench'
import type { Works } from '../hands/works'
import type { Sight } from '../scan/pick'
import { IRON, WORDS } from '../scan/scan.constants'
import { OLD_KNOB } from './knob.constants'
import type { Knob } from './knobs'
import { knobSeed } from './knobSpot'
import { inkKnob } from './paintKnobs'

/* The seam on the old ship ends as the pilot's own do. Until one has closed the first of them it is not to be made out. */
function oldKnob({ bench }: Works): { k: Knob; x: number; y: number } | null {
  const { wreck } = bench.yard
  const k = bench.finds.lore.knobs.list.at(0)
  return wreck === null || k === undefined ? null : { k, x: wreck.col + OLD_KNOB.x, y: seenAt(bench.here, wreck) + OLD_KNOB.y }
}

export function oldKnobSight(works: Works): Sight[] {
  const on = oldKnob(works)
  return on === null ? [] : [{ id: 'old-knob', x: on.x, y: on.y, rx: 5, ry: 5, model: 'knob', seed: knobSeed(on.k), c: IRON, word: WORDS.knob }]
}

export function paintOldKnob(p: Screen, works: Works): void {
  const on = oldKnob(works)
  if (on !== null) {
    const { here } = works.bench
    inkKnob(p, Math.round(here.x(on.x)), Math.round(here.flat(on.y)), OLD_KNOB.worn)
  }
}
