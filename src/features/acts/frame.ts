import type { Region } from '../../engine/region'
import { ACT_COLUMNS, ACT_WHY, kindCode, type ActRecord } from '../../systems/acts'
import { actsOf, hostOfSys } from './state'

/* The rung surface life stands on now on a world, its people's included: 0 when there is none, -1 when no star holds the system. `was` is the host tried first. */
export function surfaceRung(region: Region, sysId: number, slot: number, was?: number): number {
  const host = hostOfSys(region, sysId, was)
  if (host === null) {
    return -1
  }
  const entry = host.record.life?.find((candidate) => candidate.slot === slot)
  return entry?.mode === 1 ? entry.rung : 0
}

const rungOf = (region: Region, act: ActRecord): number => (act.took ? Math.max(0, surfaceRung(region, act.sysId, act.slot, act.hostId)) : 0)

export const actNumbers = (act: ActRecord): number[] => [act.seq, act.year, act.sysId, act.slot, act.cell, kindCode(act.kind), act.strength, act.took ? 1 : 0, ACT_WHY.indexOf(act.why)]

export function actsFrame(region: Region): Float64Array {
  const rows = actsOf(region)?.rows ?? []
  const out = new Float64Array(rows.length * ACT_COLUMNS)
  rows.forEach((act, k) => {
    out.set([...actNumbers(act), rungOf(region, act)], k * ACT_COLUMNS)
  })
  return out
}
