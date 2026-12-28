import { LAND_RUNG } from '../../surface/lifeGate'
import { actTook, seedWhy, type ActRow } from '../../systems/acts'
import { RIPENS } from './turn.constants'

/* What a world may still come to: life if he brings it there, a people if one waits, or it has one. */
export type Hope = 'sow' | 'wait' | 'people'

/* The act whose life stands on a world now: the last that took, as an earlier one there has died out. */
export const livingSeed = (acts: readonly ActRow[], sysId: number, slot: number): ActRow | undefined => acts.filter((a) => a.sysId === sysId && a.slot === slot && a.kind === 'seed' && a.took && a.rung > 0).at(-1)

/* From which cell the life of a world still spreads; none once it is all over the land, or when the world had life of its own, which lies along all its shores still. */
export function sownCell(acts: readonly ActRow[], sysId: number, slot: number): { sown?: number } {
  const act = livingSeed(acts, sysId, slot)
  return act === undefined || act.why === 'replaced' || act.rung >= LAND_RUNG ? {} : { sown: act.cell }
}

/* A world as the sim has it: the life in its slot, whether a people is there, the year, and whether its star leaves it fit for life for so many years more. */
export interface Hoped {
  mode: number
  rung: number
  peopled: boolean
  year: number
  lasts(years: number): boolean
}

/* Only what he sowed is waited for: life of a world's own is ages from a people. What he brings joins it while it is simple, and is not hoped for again once it was refused. Nothing is hoped for where the star does not leave it the time. */
export function hopeOf(acts: readonly ActRow[], sysId: number, slot: number, { mode, rung, peopled, year, lasts }: Hoped): Hope | null {
  if (peopled) {
    return 'people'
  }
  const seed = livingSeed(acts, sysId, slot)
  if (seed !== undefined) {
    return lasts(seed.year + RIPENS - year) ? 'wait' : null
  }
  const last = acts.filter((a) => a.sysId === sysId && a.slot === slot && a.kind === 'seed').at(-1)
  return actTook(seedWhy(mode, rung, peopled)) && last?.took !== false && lasts(RIPENS) ? 'sow' : null
}
