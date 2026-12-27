import type { Cradle } from '../../features/acts/cradle'
import { Kind } from '../../sim/bodies'
import type { FrameData } from '../../worker/protocol'
import { aged, noFinds, type FindsState } from '../hands/finds'
import { starFactsAt, type StarFacts } from '../system/starFacts'

/* What makes a star hers again. */
export interface Left {
  cradle: Cradle
  since: number
  turn: number | null
  finds: FindsState | null
}

/* A star she comes to, as it is now. */
export interface There extends Left {
  facts: StarFacts
  finds: FindsState
}

export const indexIn = (frame: FrameData, id: number): number => frame.id.subarray(0, frame.count).indexOf(id)

/* What she left at a star. One that ran into another may shine on under its own name with the other's worlds: then no slot of hers means what it did, and only what does not hang on a place is left. */
export function leftAt(sysId: number, was: Left): Left {
  if (was.cradle.sysId === sysId) {
    return was
  }
  const { cradle, since, finds } = was
  const { cleft: _, station: __, stood: ___, ...took } = finds ?? noFinds(null)
  return { cradle: { ...cradle, sysId, wet: -1, dead: -1, giant: -1, belt: false }, since, turn: null, finds: { ...took, wreck: null, seen: [] } }
}

/* `was`: what she knows of it. A star she has been at is hers again as she left it, what she took and where the old ship lies and all, older by the years between. Of another she knows nothing yet, and no old ship lies there. Null when it burns no more. */
export function thereAt(frame: FrameData, seed: number, id: number, was: Partial<Left> | undefined): There | null {
  const index = indexIn(frame, id)
  if (index < 0 || frame.kind[index] !== Kind.Star) {
    return null
  }
  const since = was?.since ?? frame.time
  const facts = starFactsAt(frame, seed, index, since)
  const cradle = was?.cradle ?? { hostId: id, sysId: facts.sysId, wet: -1, dead: -1, giant: -1, belt: false, stage: 0 }
  const left = leftAt(facts.sysId, { cradle, since, turn: was?.turn ?? null, finds: was?.finds ?? null })
  return { ...left, facts, finds: aged(left.finds ?? noFinds(null)) }
}
