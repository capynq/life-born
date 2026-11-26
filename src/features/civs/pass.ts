import { yearOfStep } from '../../engine/civClock'
import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { endUniverse } from '../../systems/civ'
import { pass } from '../../systems/civ/loop'
import { fateEndOf } from '../fate'
import { touchCivs } from './events'
import { applyHeard, heardOf } from './hooks'
import { anchoredState, ownsLoop } from './loop'
import { refreshLights } from './refresh'
import { civWorldOf } from './state'
import { CIV_PASS_ID, CIV_PASS_ORDER, REFRESH_STEPS } from './types'

/* What the step has told the civs so far, fed to the model now at `year` instead of at the step's end (design 2.4): the hand's comet lands between steps, and its fall must reach the civ at the command's year. Inert where the civs feature does not own the loop. */
export function hearNow(region: Region, year: number): void {
  if (!ownsLoop(region)) {
    return
  }
  const state = anchoredState(region)
  const w = civWorldOf(region)
  if (state.origin >= 0 && w !== null && !w.halted) {
    applyHeard(region, state, w, year)
  }
}

/* The civ pass, last in `post` (design 3.1): at the landing year of the step, the step's happenings (minds, home falls, hosts that moved, galaxy mergers), a light refresh every REFRESH_STEPS steps, then the model's step pass (relabels, the light tier, the civ tier). At the step that ends the universe every live civ ends. Inert when another civ loop owns the region. */
export const civPass: System = {
  id: CIV_PASS_ID,
  phase: 'post',
  order: CIV_PASS_ORDER,
  update(region: Region): void {
    const heard = heardOf(region)
    if (!ownsLoop(region)) {
      heard.length = 0
      return
    }
    const state = anchoredState(region)
    const w = civWorldOf(region)
    if (state.origin < 0 || w === null || w.halted) {
      heard.length = 0
      return
    }
    const k = region.steps + 1 - state.origin
    const year = yearOfStep(k)
    applyHeard(region, state, w, year)
    if (k % REFRESH_STEPS === 0) {
      refreshLights(region, state, w, year)
      touchCivs(region)
    }
    if (fateEndOf(region) !== null) {
      endUniverse(w, year)
      return
    }
    pass(w, k, year)
    w.step = k + 1
  },
}
