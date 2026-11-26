import type { Region } from '../../engine/region'
import { numbersDigest } from '../../systems/civ/digest'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { HAND_ID, type HandState } from './types'

/* The hand digest the resume tests pin (powers design 3): each record's traits, last large hit and hand, by record key, then `featureState.hand`. Neither the body hash nor the life digest sees them. */
export function handDigestOf(region: Region): string {
  const out: number[] = []
  if (region.hasComponent(SYSTEM_COMPONENT)) {
    const entries = region.component<SystemRecord>(SYSTEM_COMPONENT).entries().sort((a, b) => a[0] - b[0])
    for (const [key, record] of entries) {
      out.push(key, record.traits ?? -1, record.hit ?? -1)
      const hand = record.hand
      if (hand !== undefined) {
        out.push(hand.climate, hand.comet, hand.struck, hand.shields.length, ...hand.shields.flat(), hand.marks.length, ...hand.marks.flat())
      }
    }
  }
  const state = region.featureState[HAND_ID] as HandState | undefined
  if (state !== undefined) {
    out.push(state.spent, ...state.last)
  }
  return numbersDigest(out)
}
