import type { Region } from '../engine/region'
import { contactPlan, contactSeparation } from '../systems/contact'
import type { PairRecord } from './binaries'

/* Some of the tightest light pairs come to share one skin, a Gyr or two after birth. */
export function spiralIn(region: Region, id: number, record: PairRecord, born: number | undefined): void {
  const plan = contactPlan(region.seed, id, record.a0, record.mA + record.mB)
  if (plan !== null && born !== undefined && region.time - born >= plan.after) {
    record.a = Math.min(record.a, contactSeparation(record.mA, record.mB, plan.depth))
  }
}
