import type { Region } from '../../engine/region'
import { LAND_RUNG } from '../../surface/lifeGate'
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

/* How far the life of an act has come. Below land life it is only there while it is carried: after its end the world's own may stand there again. */
function rungOf(region: Region, act: ActRecord): number {
  const rung = act.took ? surfaceRung(region, act.sysId, act.slot, act.hostId) : 0
  const carried = rung >= LAND_RUNG || hostOfSys(region, act.sysId, act.hostId)?.record.life?.some((entry) => entry.slot === act.slot && entry.carried === true) === true
  return carried ? Math.max(0, rung) : 0
}

export const actNumbers = (act: ActRecord): number[] => [act.seq, act.year, act.sysId, act.slot, act.cell, kindCode(act.kind), act.strength, act.took ? 1 : 0, ACT_WHY.indexOf(act.why)]

export function actsFrame(region: Region): Float64Array {
  const rows = actsOf(region)?.rows ?? []
  const out = new Float64Array(rows.length * ACT_COLUMNS)
  rows.forEach((act, k) => {
    out.set([...actNumbers(act), rungOf(region, act)], k * ACT_COLUMNS)
  })
  return out
}
