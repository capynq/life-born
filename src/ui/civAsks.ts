import { BRINK_CAUSE, CIV, OPTION, STAGE, TP } from '../systems/civ/config'
import { FALL_RACE, FALL_RESTRAINT, oddsWords } from './civText'
import { lowerFirst } from './sentence'

/* The answers an open turning point offers (design 2.4), built on the page from the model's own tables: the page has no CivWorld, so each option carries the model's option index (what civChoice sends), a label, what it does, and, where the frame holds what the odds need, how often the civ picks it when left alone. Filter and leap odds hang on the civ's traits, which the frame does not ship, so those two say only what each answer risks. */

export interface AskOption {
  option: number
  label: string
  effect: string
  alone?: string
  /* What the civ did, for the Story row: "held back". */
  did: string
}

export interface AskContext {
  tp: number
  cause: number
  stage: number
  lights: number
  /* The other civ at contact: its title ("The Orin"), its name in a sentence ("the Orin") and its lights (-1 when the frame no longer shows it). */
  otherName: string
  otherWord: string
  otherLights: number
}

interface Draft {
  option: number
  label: string
  effect: string
  did: string
  weight?: number
}

function withOdds(drafts: readonly Draft[]): AskOption[] {
  const total = drafts.reduce((sum, d) => sum + (d.weight ?? 0), 0)
  return drafts.map((d) => ({ option: d.option, label: d.label, effect: d.effect, did: d.did, alone: d.weight === undefined || !(total > 0) ? undefined : oddsWords(d.weight / total) }))
}

const BRINK_DRAFTS: Record<number, Omit<Draft, 'weight'>> = {
  [OPTION.endure]: { option: OPTION.endure, label: 'Endure', effect: 'A dark age · they live on', did: 'endured' },
  [OPTION.ascend]: { option: OPTION.ascend, label: 'Ascend', effect: 'They end by their own choice', did: 'ascended' },
  [OPTION.scatter]: { option: OPTION.scatter, label: 'Scatter', effect: 'New peoples · the old one ends', did: 'scattered into new peoples' },
  [OPTION.fall]: { option: OPTION.fall, label: 'Fall', effect: 'They end', did: 'fell' },
  [OPTION.brinkFlee]: { option: OPTION.brinkFlee, label: 'Flee', effect: 'Leave the dying world', did: 'fled their dying world' },
}

function brinkTable(cause: number): readonly number[] {
  return cause === BRINK_CAUSE.dusk ? CIV.brink.dusk : cause === BRINK_CAUSE.home ? CIV.brink.home : CIV.brink.collapse
}

/* Every answer the model would take now, in its option order. */
export function askOptions(c: AskContext): AskOption[] {
  switch (c.tp) {
    case TP.filter:
      return withOdds([
        { option: OPTION.restraint, label: 'Hold back', effect: FALL_RESTRAINT, did: 'held back' },
        { option: OPTION.race, label: 'Race ahead', effect: `Sooner to the stars · ${lowerFirst(FALL_RACE)}`, did: 'raced ahead' },
      ])
    case TP.leap:
      return withOdds([
        { option: OPTION.go, label: 'To the stars', effect: 'Settle star after star', did: 'left for the stars' },
        { option: OPTION.stay, label: 'Stay home', effect: 'Live on their one world', did: 'stayed home' },
      ])
    case TP.contact: {
      const union = c.otherLights >= CIV.unionRatio * Math.max(1, c.lights)
      const drafts: Draft[] = [
        { option: OPTION.trade, label: 'Trade', effect: `Open trade with ${c.otherWord}`, did: `opened trade with ${c.otherWord}`, weight: CIV.contact[0] },
        { option: OPTION.border, label: 'A border', effect: `No settling toward ${c.otherWord}`, did: `closed the border to ${c.otherWord}`, weight: CIV.contact[1] },
      ]
      if (union) {
        drafts.push({ option: OPTION.union, label: 'Union', effect: `Join ${c.otherWord} · they end as a people`, did: `joined ${c.otherWord}`, weight: CIV.contact[2] })
      }
      return withOdds(drafts)
    }
    case TP.crisis:
      return withOdds([
        { option: OPTION.shelter, label: 'Hold on', effect: 'Stay and hold together', did: 'held on', weight: CIV.crisisOptions[0] },
        { option: OPTION.flee, label: 'Move on', effect: c.stage === STAGE.inward ? 'Leave home for the stars' : 'Spread toward rich stars', did: 'moved on', weight: CIV.crisisOptions[1] },
      ])
    case TP.shortage:
      return withOdds([
        { option: OPTION.tradeHarder, label: 'Trade harder', effect: 'More trade along every link', did: 'traded harder', weight: CIV.shortageOptions[0] },
        { option: OPTION.seekRich, label: 'Seek rich systems', effect: 'Spread toward rich systems', did: 'sought rich systems', weight: CIV.shortageOptions[1] },
        { option: OPTION.take, label: 'Take', effect: 'Border wars ten times likelier', did: 'took what they needed', weight: CIV.shortageOptions[2] },
      ])
    default: {
      const table = brinkTable(c.cause)
      const drafts: Draft[] = []
      table.forEach((weight, option) => {
        const draft = BRINK_DRAFTS[option]
        if (weight > 0 && draft !== undefined) {
          drafts.push({ ...draft, weight })
        }
      })
      return withOdds(drafts)
    }
  }
}
