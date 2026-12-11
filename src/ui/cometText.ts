import type { CardLines } from './describeKind'
import { formatYears } from './timeScale'

export const COMET_TITLE = 'Comet'
export const COMET_TIP = 'Comet, falling'
const GIANT_TIER = 4
const COMET_KIND = 'Comet'
const GIANT_KIND = 'Giant comet'
const SHIELD_WORDS = 'A shield will turn it away'
const WITHIN_A_YEAR = 'Falls within a year'

export interface CometCardInput {
  targetName: string
  sizeKm: number
  years: number
  shielded: boolean
  tier: number
}

/* The card of a selected comet (LB-129 P2): what it is, which world it falls on, its size, when it lands and whether a shield will turn it away. The card's rows are the star card's: kind, size (the mass row), the fall (the age row) and the shield (the stage row). */
export function cometCardLines(input: CometCardInput): CardLines {
  const lines: CardLines = {
    title: COMET_TITLE,
    kind: `${input.tier >= GIANT_TIER ? GIANT_KIND : COMET_KIND} · falls on ${input.targetName}`,
    mass: `About ${Math.round(input.sizeKm).toLocaleString('en-US')} km across`,
    age: input.years < 1 ? WITHIN_A_YEAR : `Falls in ${formatYears(input.years)}`,
  }
  if (input.shielded) {
    lines.stage = SHIELD_WORDS
  }
  return lines
}
