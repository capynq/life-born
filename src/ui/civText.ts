import { BRINK_CAUSE, CIV, END, STAGE, TP } from '../systems/civ/config'

/* The words for civilisations (LB-9 C5, design 5): stage phrases, turning point titles and questions, epitaphs, and odds in words. Card and panel lines are upper case; toasts and Story rows use the message sentences. */

export const STAGE_PHRASE: Record<number, string> = {
  [STAGE.rising]: 'MINDS ARE RISING',
  [STAGE.settled]: 'FARMS AND VILLAGES',
  [STAGE.worldwide]: 'CITIES COVER THE WORLD',
  [STAGE.spacefaring]: 'IN SPACE',
  [STAGE.starfaring]: 'AMONG THE STARS',
  [STAGE.inward]: 'STAYED HOME',
  [STAGE.ended]: 'ENDED',
}

export const ICE_PHRASE = 'BENEATH THE ICE'

/* A civ's stage in words; a civ under ice says so until it leaves its world. */
export function stagePhrase(stage: number, ice: boolean): string {
  const phrase = STAGE_PHRASE[stage] ?? ''
  return ice && stage <= STAGE.spacefaring ? `${phrase} · ${ICE_PHRASE}` : phrase
}

export const TP_TITLE: Record<number, string> = {
  [TP.filter]: 'THE FILTER',
  [TP.leap]: 'THE LEAP',
  [TP.contact]: 'CONTACT',
  [TP.crisis]: 'A CRISIS',
  [TP.shortage]: 'SHORTAGES',
  [TP.brink]: 'THE BRINK',
}

/* The turning point's title in a sentence: "the filter". */
export function tpWord(tp: number): string {
  return (TP_TITLE[tp] ?? 'A TURNING POINT').toLowerCase()
}

const BRINK_QUESTION: Record<number, string> = {
  [BRINK_CAUSE.dusk]: 'Their long age is ending. How do they meet it?',
  [BRINK_CAUSE.collapse]: 'They are falling apart. What becomes of them?',
  [BRINK_CAUSE.few]: 'Only a few worlds are left to them. What now?',
  [BRINK_CAUSE.home]: 'Their home world is dying. Stay, or flee?',
}

/* The one question the ask panel puts; `other` names the civ met at contact. */
export function tpQuestion(tp: number, cause: number, other: string): string {
  switch (tp) {
    case TP.filter:
      return 'Their power could now end them. Hold back, or race ahead?'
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
  [1 / 20, '1 IN 20'],
  [1 / 12, '1 IN 12'],
  [1 / 10, '1 IN 10'],
  [1 / 8, '1 IN 8'],
  [1 / 6, '1 IN 6'],
  [1 / 5, '1 IN 5'],
  [1 / 4, '1 IN 4'],
  [1 / 3, '1 IN 3'],
  [2 / 5, '2 IN 5'],
  [1 / 2, 'EVEN ODDS'],
  [3 / 5, '3 IN 5'],
  [2 / 3, '2 IN 3'],
  [3 / 4, '3 IN 4'],
  [4 / 5, '4 IN 5'],
  [9 / 10, '9 IN 10'],
]

/* A chance in words, the nearest plain fraction: 0.08 is "1 IN 12", 0.65 "2 IN 3". */
export function oddsWords(p: number): string {
  if (!(p > 0)) {
    return 'NEVER'
  }
  if (p >= 0.95) {
    return 'ALMOST SURELY'
  }
  let best = ODDS[0]
  for (const row of ODDS) {
    if (Math.abs(row[0] - p) < Math.abs(best[0] - p)) {
      best = row
    }
  }
  return best[1]
}

export const FALL_RESTRAINT = `A FALL BACK TO FARMS ${oddsWords(CIV.fallRestraint)}`
export const FALL_RACE = `A FALL BACK TO FARMS ${oddsWords(CIV.fallRace)}`

const END_LINE: Record<number, string> = {
  [END.self]: 'THEY ENDED THEMSELVES',
  [END.cosmic]: 'THEIR STARS FAILED THEM',
  [END.other]: 'ANOTHER CIVILISATION ENDED THEM',
  [END.faded]: 'THEY FADED',
  [END.worldLost]: 'THEIR WORLD WAS LOST',
  [END.universe]: 'THE UNIVERSE ENDED',
}

export function endLine(cause: number): string {
  return END_LINE[cause] ?? 'THEY ARE GONE'
}

/* "42 YEARS LEFT" on the ask panel and the HUD; a year past the deadline the civ decides. */
export function yearsLeftText(deadline: number, year: number): string {
  const left = Math.max(0, Math.ceil(deadline - year))
  return left === 1 ? '1 YEAR LEFT' : `${left} YEARS LEFT`
}
