import { STAGE } from '../../systems/civ/config'
import { FULL_PEAK, LEAST_GROWN, LEAST_RUIN, MARK_STEPS } from './colonies.constants'

/* What stands of a colony (LB-143), from what the sim holds of it: the share of a settled light, the stage and the hue of the people who hold it. */
export interface ColonyFacts {
  stage: number
  /* The share of the light that is theirs, 0 to 1. */
  share: number
  hue: number
  dark: boolean
  /* The colony has become a people of its own and this is their home world. */
  own: boolean
  /* The most lights an ended people held, and whether it ever reached the stars. */
  peak: number
  leapt: boolean
}

export interface ColonyLook {
  /* Both 0 to 1. */
  grown: number
  lit: number
  hue: number
  ruined: boolean
}

/* What a small picture of it changes with. */
export const colonyMark = (look: ColonyLook | null): string => (look === null ? '' : `${look.hue}|${look.ruined}|${Math.round(look.grown * MARK_STEPS)}|${Math.round(look.lit)}`)

const unit = (v: number): number => Math.min(1, Math.max(0, v))

export function colonyOf(f: ColonyFacts): ColonyLook | null {
  if (f.stage === STAGE.ended) {
    return f.leapt || f.own ? { grown: unit(Math.max(LEAST_RUIN, Math.sqrt(f.peak / FULL_PEAK))), lit: 0, hue: f.hue, ruined: true } : null
  }
  if (!f.own && (f.stage < STAGE.starfaring || !(f.share > 0))) {
    return null
  }
  return { grown: f.own ? 1 : Math.max(LEAST_GROWN, unit(f.share)), lit: f.dark ? 0 : 1, hue: f.hue, ruined: false }
}
