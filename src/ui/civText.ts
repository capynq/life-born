import { BRINK_CAUSE, CIV, END, STAGE, TP } from '../systems/civ/config'

/* The words for civilisations (LB-9 C5, design 5): stage phrases, turning point titles and questions, epitaphs, and odds in words. Card and panel lines are in sentence case, as are toasts and Story rows. */

export const STAGE_PHRASE: Record<number, string> = {
  [STAGE.rising]: 'Minds are rising',
  [STAGE.settled]: 'Farms and villages',
  [STAGE.worldwide]: 'Cities cover the world',
  [STAGE.spacefaring]: 'In space',
  [STAGE.starfaring]: 'Among the stars',
  [STAGE.inward]: 'Stayed home',
  [STAGE.ended]: 'Ended',
}

export const ICE_PHRASE = 'beneath the ice'

/* A civ's stage in words; a civ under ice says so until it leaves its world. */
export function stagePhrase(stage: number, ice: boolean): string {
  const phrase = STAGE_PHRASE[stage] ?? ''
  return ice && stage <= STAGE.spacefaring ? `${phrase} · ${ICE_PHRASE}` : phrase
}

export const TP_TITLE: Record<number, string> = {
  [TP.filter]: 'The filter',
  [TP.leap]: 'The leap',
  [TP.contact]: 'Contact',
  [TP.crisis]: 'A crisis',
  [TP.shortage]: 'Shortages',
  [TP.brink]: 'The brink',
}

/* The turning point's title in a sentence: "the filter". */
export function tpWord(tp: number): string {
  return (TP_TITLE[tp] ?? 'A turning point').toLowerCase()
}

const BRINK_QUESTION: Record<number, string> = {
  [BRINK_CAUSE.dusk]: 'Their long age is ending. How do they meet it?',
  [BRINK_CAUSE.collapse]: 'They are falling apart. What becomes of them?',
  [BRINK_CAUSE.few]: 'Only a few worlds are left to them. What now?',
  [BRINK_CAUSE.home]: 'Their home world is dying. Stay, or flee?',
}

/* The one question the question card puts; `other` names the civ met at contact. */
export function tpQuestion(tp: number, cause: number, other: string): string {
  switch (tp) {
    case TP.filter:
      return 'Their power could throw them back to farms. Hold back, or race ahead?'
    case TP.leap:
      return 'They can leave their world. Go to the stars, or stay home?'
    case TP.contact:
      return `They have met ${other}. How do they meet them?`
    case TP.crisis:
      return 'They are losing a world they need. Hold on, or move?'
    case TP.shortage:
      return 'A quarter of their worlds run short. What now?'
    default:
      return BRINK_QUESTION[cause] ?? BRINK_QUESTION[BRINK_CAUSE.collapse]
  }
}

const ODDS: readonly (readonly [number, string])[] = [
  [1 / 20, '1 in 20'],
  [1 / 12, '1 in 12'],
  [1 / 10, '1 in 10'],
  [1 / 8, '1 in 8'],
  [1 / 6, '1 in 6'],
  [1 / 5, '1 in 5'],
  [1 / 4, '1 in 4'],
  [1 / 3, '1 in 3'],
  [2 / 5, '2 in 5'],
  [1 / 2, 'even odds'],
  [3 / 5, '3 in 5'],
  [2 / 3, '2 in 3'],
  [3 / 4, '3 in 4'],
  [4 / 5, '4 in 5'],
  [9 / 10, '9 in 10'],
]

/* A chance in words, the nearest plain fraction: 0.08 is "1 in 12", 0.65 "2 in 3". */
export function oddsWords(p: number): string {
  if (!(p > 0)) {
    return 'never'
  }
  if (p >= 0.95) {
    return 'almost surely'
  }
  let best = ODDS[0]
  for (const row of ODDS) {
    if (Math.abs(row[0] - p) < Math.abs(best[0] - p)) {
      best = row
    }
  }
  return best[1]
}

export const FALL_RESTRAINT = `A fall back to farms ${oddsWords(CIV.fallRestraint)}`
export const FALL_RACE = `A fall back to farms ${oddsWords(CIV.fallRace)}`

const END_LINE: Record<number, string> = {
  [END.self]: 'They ended themselves',
  [END.cosmic]: 'Their stars failed them',
  [END.other]: 'Another civilisation ended them',
  [END.faded]: 'They faded',
  [END.worldLost]: 'Their world was lost',
  [END.universe]: 'The universe ended',
}

export function endLine(cause: number): string {
  return END_LINE[cause] ?? 'They are gone'
}

/* "42 years left" on the question card and the HUD; a year past the deadline the civ decides. */
export function yearsLeftText(deadline: number, year: number): string {
  const left = Math.max(0, Math.ceil(deadline - year))
  return left === 1 ? '1 year left' : `${left} years left`
}
