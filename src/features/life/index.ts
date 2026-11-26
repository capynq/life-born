import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import { lifeDigest, planetLifeDigest, type LifeRecord } from '../../systems/life'
import { NO_ROGUE, SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems'
import { lifeSystem } from './tick'

export { lifeFrame, lifeRowsOf, LIFE_COLUMNS, type LifeRow } from './frame'
export type { LifeStep } from './types'

/* Life (LB-7): the 1 Hz tick that opens, ends and advances each world's ladder, written onto the planet records (SystemRecord.life; moons in SystemRecord.moonLife, a rogue in its own record's life, LB-8 P2c). It has no component and no feature state of its own: a record spread carries life onto a remnant, and a save carries it with the records. */
export const lifeFeature: Feature = defineFeature({
  id: 'life',
  dependsOn: ['planetSystems'],
  systems: [lifeSystem],
})

function lifeRecordsOf(region: Region): LifeRecord[] {
  return region
    .component<SystemRecord>(SYSTEM_COMPONENT)
    .entries()
    .map(([key, record]) => ({ sysId: record.sysId, key, rogue: record.rogueIdx !== NO_ROGUE, life: record.life, lifeAt: record.lifeAt, moonLife: record.moonLife, moonAt: record.moonAt }))
}

/* The digest the resume and golden tests pin: FNV over every record's life, its moons' and every rogue's, sorted by system. */
export function lifeDigestOf(region: Region): string {
  return lifeDigest(lifeRecordsOf(region))
}

/* The planets' part alone, which moon and rogue life (LB-8 P2c) cannot move. */
export function planetLifeDigestOf(region: Region): string {
  return planetLifeDigest(lifeRecordsOf(region))
}
