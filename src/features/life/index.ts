import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import { lifeDigest, type LifeRecord } from '../../systems/life'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems'
import { lifeSystem } from './tick'

export { lifeFrame, lifeRowsOf, LIFE_COLUMNS, type LifeRow } from './frame'
export type { LifeStep } from './types'

/* Life (LB-7): the 1 Hz tick that opens, ends and advances each world's ladder, written onto the planet records (SystemRecord.life). It has no component and no feature state of its own: a record spread carries life onto a remnant, and a save carries it with the records. */
export const lifeFeature: Feature = defineFeature({
  id: 'life',
  dependsOn: ['planetSystems'],
  systems: [lifeSystem],
})

/* The digest the resume and golden tests pin: FNV over every record's life, sorted by system. */
export function lifeDigestOf(region: Region): string {
  const records: LifeRecord[] = region.component<SystemRecord>(SYSTEM_COMPONENT).entries().map(([, record]) => record)
  return lifeDigest(records)
}
