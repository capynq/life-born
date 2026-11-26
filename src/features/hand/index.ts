import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import { applyHand } from './apply'
import { HAND_ID, type HandCommand } from './types'

export { handStateOf } from './apply'
export { handDigestOf } from './digest'
export { HAND_HEADER, HAND_ROW, HAND_ROW_COLUMNS, handFrame } from './frame'
export { handPreview, type HandPreview } from './preview'
export { HAND_ID, HAND_MISS, type HandCommand, type HandState, type HandTarget } from './types'

/* LB-8's hand in the sim (powers design 2 and 3): one command, `hand`, keyed by world-year where a civ loop runs. It has no system and no component; its state is `featureState.hand` and `SystemRecord.hand`, both created by the first power, so a universe where no power is used is bit-identical to one without the feature. */
export const handFeature: Feature = defineFeature({
  id: HAND_ID,
  dependsOn: ['planetSystems', 'life'],
  yearKeyed: ['hand'],
  commands: {
    hand(region: Region, command: { type: 'hand' } & HandCommand): void {
      applyHand(region, command)
    },
  },
})
