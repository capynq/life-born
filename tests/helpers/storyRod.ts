import type { Company } from '../../src/story/beasts/company'
import { Currents } from '../../src/story/rod/currents'
import { felled, lies } from '../../src/story/rod/felled'
import { BLOW, ROD, ROD_PLACE } from '../../src/story/rod/rod.constants'
import { FORE } from '../../src/story/land/ground/ground.constants'
import type { Ground } from '../../src/story/land/ground/ground'
import type { Cell } from '../../src/story/land/here'
import { offBy } from '../../src/story/village/lay/lie'
import { DT } from './storyAfoot'
import { amongBeasts, MEADOW } from './storyBeasts'

export { felled }

/* He among a herd with the rod in his hand, and all on that ground that answers it. */
export function sparked(ground: Ground = MEADOW, sunny = false, calm = false, company: Partial<Company> = {}) {
  const r = amongBeasts(ground, 23, company)
  const { works, pilot, gear } = r
  gear.wear(ROD, ROD_PLACE)
  const { rod } = works.hands
  works.bench.yard.things = []
  const currents = new Currents({ works, calm, herds: () => r.beasts.herds, sunny: () => sunny })
  const step = (f = false): void => {
    works.hands.rest(DT)
    currents.step(DT, true)
    if (!lies(DT, works.hands)) {
      r.step({}, f)
    }
  }
  const run = (s: number, f = false, each: () => void = () => undefined): void => {
    for (let k = 0; k < s / DT; k++) {
      step(f)
      each()
    }
  }
  const look = (to: Cell): void => {
    pilot.look = Math.atan2((to.row - pilot.row) / FORE, to.col - pilot.col)
  }
  /* F held for so long towards a place, and let go; before that the rod is at rest. */
  const crack = (to: Cell, held = 1): void => {
    run(BLOW.rest + DT)
    look(to)
    run(held, true)
    step()
  }
  /* The herd stands where it is put and does nothing by itself. */
  const herded = (at: Cell[]): typeof r.herd.beasts => {
    r.herd.beasts.length = at.length
    at.forEach((k, n) => Object.assign(r.herd.beasts[n], { col: k.col, row: k.row, speed: 0 }))
    return r.herd.beasts
  }
  /* A place of its own for him, far from the herd. */
  const alone = (): Cell => {
    const at = offBy(r.herd.home, -260, 0)
    r.stand(at)
    return at
  }
  /* The trunks of the ground are laid with the first step. */
  step()
  r.line.drifts.all.length = 0
  return { ...r, rod, currents, step, run, look, crack, herded, alone }
}
