import { OPTION, TP } from '../systems/civ/config'
import type { CivIcon } from './civIcons'

/* The picture of each answer, by turning point and option; what they mean is written beside them. */
export const ANSWER_ICON: Readonly<Record<number, Readonly<Record<number, CivIcon>>>> = {
  [TP.filter]: { [OPTION.restraint]: 'farms', [OPTION.race]: 'space' },
  [TP.leap]: { [OPTION.go]: 'stars', [OPTION.stay]: 'home' },
  [TP.contact]: { [OPTION.trade]: 'trade', [OPTION.border]: 'border', [OPTION.union]: 'union' },
  [TP.crisis]: { [OPTION.shelter]: 'home', [OPTION.flee]: 'space' },
  [TP.shortage]: { [OPTION.tradeHarder]: 'trade', [OPTION.seekRich]: 'stars', [OPTION.take]: 'war' },
  [TP.brink]: { [OPTION.endure]: 'dark', [OPTION.ascend]: 'golden', [OPTION.scatter]: 'uprising', [OPTION.fall]: 'ended', [OPTION.brinkFlee]: 'space' },
}

export const ALONE_ICON: CivIcon = 'contact'

/* How long an answered question stays with its key pressed before the card gives back what it covered. */
export const ASK_SENT_MS = 900
