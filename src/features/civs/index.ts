import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import { applyCommand } from '../../systems/civ/loop'
import { civSinkFor, touchCivs } from './events'
import { listen } from './hooks'
import { createCivLoop } from './loop'
import { civPass } from './pass'
import { civStateOf, civWorldOf, setCivSink } from './state'
import { CIVS_ID } from './types'

export { civDigestOf } from './digest'
export { civFrame, CIV_ASK_COLUMNS, CIV_EPITAPH_COLUMNS, CIV_FLAG, CIV_LIGHT_COLUMNS, CIV_MARK, CIV_ROW_COLUMNS, CIV_SHIP_COLUMNS, SHIP_KIND, type CivTables } from './frame'
export { ownsLoop } from './loop'
export { hearNow } from './pass'
export { seatCandidate, seatForLoss } from './seat'
export { civStateOf, civWorldOf } from './state'
export { CIVS_ID, REFRESH_STEPS, type CivState } from './types'

/* Civilisations in the sim (LB-9 C3): the pure model (src/systems/civ) on the sim's own light graph, driven by a CivLoop that jumps from key to key and a pass last in `post`. State is one feature-state key, `civs`; no body column, no component. Inputs are life's minds arrivals and falls, hosts that moved, galaxy mergers and the lights re-read every REFRESH_STEPS; commands civWatch, civMayAsk and civChoice are keyed by world-year. */
export const civsFeature: Feature = defineFeature({
  id: CIVS_ID,
  dependsOn: ['planetSystems', 'life', 'galaxyRecords'],
  systems: [civPass],
  yearKeyed: ['civWatch', 'civMayAsk', 'civChoice'],
  commands: {
    civWatch(region: Region, command: { type: 'civWatch'; sysId: number; slot: number; on: boolean }): void {
      const w = civWorldOf(region)
      if (w !== null) {
        applyCommand(w, { type: 'civWatch', sysId: command.sysId, slot: command.slot, on: command.on }, w.civYear)
        touchCivs(region)
      }
    },
    civMayAsk(region: Region, command: { type: 'civMayAsk'; civ: number; on: boolean }): void {
      const w = civWorldOf(region)
      if (w !== null) {
        applyCommand(w, { type: 'civMayAsk', civ: command.civ, on: command.on }, w.civYear)
        touchCivs(region)
      }
    },
    civChoice(region: Region, command: { type: 'civChoice'; civ: number; tp: number; option: number }): void {
      const w = civWorldOf(region)
      if (w !== null) {
        applyCommand(w, { type: 'civChoice', civ: command.civ, tp: command.tp, option: command.option }, w.civYear)
      }
    },
  },
  init(region: Region): void {
    setCivSink(region, civSinkFor(region))
    civStateOf(region)
    listen(region)
    region.civ = createCivLoop(region)
  },
})
