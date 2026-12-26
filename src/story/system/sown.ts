import { LAND_RUNG } from '../../surface/lifeGate'
import type { ActRow } from '../../systems/acts'

/* The act whose life stands on a world now: the last that took, as an earlier one there has died out. */
export const livingSeed = (acts: readonly ActRow[], sysId: number, slot: number): ActRow | undefined => acts.filter((a) => a.sysId === sysId && a.slot === slot && a.kind === 'seed' && a.took && a.rung > 0).at(-1)

/* From which cell the life of a world still spreads; none once it is all over the land, or when the world had life of its own, which lies along all its shores still. */
export function sownCell(acts: readonly ActRow[], sysId: number, slot: number): { sown?: number } {
  const act = livingSeed(acts, sysId, slot)
  return act === undefined || act.why === 'replaced' || act.rung >= LAND_RUNG ? {} : { sown: act.cell }
}
