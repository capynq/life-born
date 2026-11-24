import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import { galaxyRecordsSystem, noteHaloMerge } from './census'
import { galaxyRecordState, GALAXY_RECORDS_ID } from './model'

export { galaxyFrame, galaxyRowsOf, GALAXY_COLUMNS, type GalaxyRow } from './frame'
export { galaxyRecordDigest, galaxyRecords, galaxyRecordState, liveKeyOf, NO_GALAXY, type GalaxyRecord, type GalaxyRecordState } from './model'

export const galaxyRecordsFeature: Feature = defineFeature({
  id: GALAXY_RECORDS_ID,
  systems: [galaxyRecordsSystem],
  init(region: Region): void {
    galaxyRecordState(region)
    region.events.on('halosMerged', (event) => {
      noteHaloMerge(region, event.keepUid, event.lostUid)
    })
  },
})
