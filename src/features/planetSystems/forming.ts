import type { Region } from '../../engine/region'
import { FORMATION_MAX, formsAt } from '../../systems/formation'
import type { PlanetSpec } from '../../systems/types'
import type { SystemRecord } from './types'

export const PLANETS_FORMING_ID = 'planetsForming'

export function formingOn(region: Region): boolean {
  return region.featureState[PLANETS_FORMING_ID] === true
}

/* A slot is forming while its host is younger than the slot's formation delay. A record without bornAt, such as one written with the switch off or before it existed, is fully formed. */
export function isForming(region: Region, record: SystemRecord, planet: PlanetSpec): boolean {
  if (record.bornAt === undefined) {
    return false
  }
  const age = region.time - record.bornAt
  return age < FORMATION_MAX && age < formsAt(region.seed, record.sysId, planet)
}

/* The record fields for slots whose loss comes while they are still forming: they never formed, so they are hidden like a binary's orbits and carried in `never` rather than counted as lost. */
export function neverFields(record: SystemRecord, never: number): Partial<SystemRecord> {
  return never === 0 ? {} : { hidden: ((record.hidden ?? 0) | never) >>> 0, never: ((record.never ?? 0) | never) >>> 0 }
}
