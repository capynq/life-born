import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import { applyAct } from './apply'
import { ACTS_ID, type ActCommand } from './types'

export { findCradle, type Cradle } from './cradle'
export { actsDigestOf } from './digest'
export { actsFrame } from './frame'
export { actsOf } from './state'
export { ACTS_ID, type ActCommand, type ActDone, type ActsState } from './types'

/* What the pilot does to worlds (Story): one command, `act`, keyed by world-year. It has no system and no component; `featureState.acts` is made by the first act, so a universe without one is bit-identical to one without the feature. */
export const actsFeature: Feature = defineFeature({
  id: ACTS_ID,
  dependsOn: ['planetSystems', 'life'],
  yearKeyed: ['act'],
  commands: {
    act(region: Region, command: { type: 'act' } & ActCommand): void {
      applyAct(region, command)
    },
  },
})
