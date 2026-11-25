import type { Region } from '../../engine/region'
import { defineFeature, type Feature } from '../../engine/feature'
import { bombardSystem } from './bombard'
import { noteStarBorn } from './events'
import { ledgerOf } from './record'
import { stripSystem } from './strip'
import { SYSTEM_COMPONENT } from './types'

export { noteAbsorption, noteImpact, noteRemnantExplosion, noteStarBorn, noteStarDeath, noteStarStarMerger } from './events'
export type { ImpactHit } from './events'
export { isForming } from './forming'
export { formingBits, hideOrbits, retireSystem } from './neverFormed'
export { captureHost, markScorched, recordOf } from './record'
export { captureRogues, guardRogues, passRogues } from './rogueHandlers'
export { stripReach } from './strip'
export { NO_ROGUE, SYSTEM_COMPONENT } from './types'
export type { HostMoved, HostState, PlanetLedger, ReleaseOptions, StripCause, SystemRecord } from './types'
export { planetLedger, planetRetention } from './report'
export type { PlanetCounts, RetentionReport } from './report'

export const planetSystemsFeature: Feature = defineFeature({
  id: 'planetSystems',
  components: [SYSTEM_COMPONENT],
  systems: [stripSystem, bombardSystem],
  init(region: Region): void {
    ledgerOf(region)
    region.events.on('starBorn', (event) => {
      noteStarBorn(region, event.id)
    })
  },
})
