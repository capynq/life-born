import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import { cosmicHubble, cosmicScale, fateState, fateSystem, type Fate } from './fate'
import { boxSoftening, COSMOS_ID, cosmosState, frameFor } from './cosmosBox'
import { coolLimit, FEED_ID, feedState, feedSystem, type FeedState } from './cosmosFeed'
import { baryonBudget, cosmosBangFeature, drawModes, planPeriodicCosmos, type Mode } from './cosmosInitial'
import { seamSystem } from './cosmosSeam'

export { boxSoftening, COSMOS_ID, cosmicHubble, cosmicScale, cosmosState }
export { coolLimit, FEED_ID, feedState }
export { baryonBudget, cosmosBangFeature, drawModes, planPeriodicCosmos }
export type { FeedState, Mode }

export function createCosmosFeature(fate: Fate): Feature {
  const ends = fate === 'crunch' || fate === 'rip'
  return defineFeature({
    id: COSMOS_ID,
    systems: ends ? [seamSystem, feedSystem, fateSystem(fate)] : [seamSystem, feedSystem],
    init(region: Region): void {
      cosmosState(region)
      feedState(region)
      if (ends) {
        fateState(region)
      }
      region.cosmic = frameFor(fate)
      region.solver.useKindSoftening?.(boxSoftening(region.config.softening))
    },
  })
}

export const cosmosFeature: Feature = createCosmosFeature('lambda')
