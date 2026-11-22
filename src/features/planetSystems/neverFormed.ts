import type { Region } from '../../engine/region'
import { FORMATION_MAX, NEVER_SHIFT } from '../../systems/formation'
import { systemOfStar } from '../../systems/seed'
import { isForming, neverFields } from './forming'
import { isLost, planetsOf, recordOf, setRecord } from './record'
import type { SystemRecord } from './types'

/* The part of `slots` (a bit per planet index) that is still forming now. */
export function formingAmong(region: Region, record: SystemRecord, slots: number): number {
  if (slots === 0 || record.bornAt === undefined) {
    return 0
  }
  let bits = 0
  for (const planet of systemOfStar(region.seed, record.sysId).planets) {
    if (planet.index < 32 && ((slots >>> planet.index) & 1) !== 0 && isForming(region, record, planet)) {
      bits |= 1 << planet.index
    }
  }
  return bits >>> 0
}

/* The frame word of a host: the low byte has a bit per slot still forming, the next byte a bit per slot that never formed. It is 0 for a host past the longest window that lost nothing early. */
export function formingBits(region: Region, record: SystemRecord): number {
  const never = ((record.never ?? 0) & 0xff) << NEVER_SHIFT
  if (record.bornAt === undefined || region.time - record.bornAt >= FORMATION_MAX) {
    return never
  }
  let bits = 0
  for (const planet of planetsOf(region, record)) {
    if (!isLost(record, planet) && isForming(region, record, planet)) {
      bits |= 1 << planet.index
    }
  }
  return bits | never
}

/* Binary orbits are hidden at birth. A slot hidden while it is still forming never formed, so it is not lost. */
export function hideOrbits(region: Region, id: number, hidden: number): void {
  const record = recordOf(region, id)
  if (record !== undefined && hidden !== 0) {
    const never = formingAmong(region, record, hidden)
    setRecord(region, id, { ...record, hidden: (record.hidden ?? 0) | hidden, mask: (record.mask | hidden) >>> 0, ...neverFields(record, never) })
  }
}

export function retireSystem(region: Region, id: number): void {
  const record = recordOf(region, id)
  if (record !== undefined) {
    setRecord(region, id, { ...record, mask: 0xffffffff, ...neverFields(record, formingAmong(region, record, 0xffffffff)) })
  }
}
