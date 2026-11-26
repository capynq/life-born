import { lifeTierOf, type ImpactTier, type ShieldFold, type ShieldRow } from '../../systems/bombardment'
import type { PlanetSpec } from '../../systems/types'
import type { HandRecord, SystemRecord } from './types'

const BLOCKED = 3
const SPARED = 4
const UNTIL = 2

export interface HostShields {
  fold: ShieldFold
  rows: number[][]
  changed: boolean
}

/* The value a record's hand holds, or undefined once it holds nothing (the bombard pass and the hand drop it then). */
export function keptHand(hand: HandRecord): HandRecord | undefined {
  return hand.climate === 0 && hand.comet === 0 && hand.struck < 0 && hand.shields.length === 0 && hand.marks.length === 0 ? undefined : hand
}

/* One host's shields for a bombard fold (powers design 2.2), or null with none so the fold is the plain loop: every hit a window turns away counts as blocked, and as spared when the slot's life would have felt it (lifeTierOf above 0 on a slot at rung 1 or more). */
export function shieldsOf(record: SystemRecord): HostShields | null {
  const shields = record.hand?.shields
  if (shields === undefined || shields.length === 0) {
    return null
  }
  const out: HostShields = { fold: { rows: [], onBlocked: null }, rows: shields.map((row) => [...row]), changed: false }
  out.fold = {
    rows: out.rows as unknown as ShieldRow[],
    onBlocked(planet: PlanetSpec, tier: ImpactTier, bin: number): void {
      const row = out.rows.find((r) => r[0] === planet.index && r[1] <= bin && bin < r[UNTIL])
      if (row === undefined) {
        return
      }
      const entry = record.life?.find((e) => e.slot === planet.index)
      row[BLOCKED]++
      if (entry !== undefined && entry.mode !== 0 && entry.rung >= 1 && lifeTierOf(tier, entry.mode === 2) > 0) {
        row[SPARED]++
      }
      out.changed = true
    },
  }
  return out
}

/* After the fold: the counts are written back and every row whose window the cursor has passed is dropped, then the hand itself once it holds nothing. */
export function settleShields(record: SystemRecord, shields: HostShields, cursorBin: number): void {
  const hand = record.hand
  if (hand === undefined) {
    return
  }
  const live = shields.rows.filter((row) => row[UNTIL] > cursorBin)
  if (!shields.changed && live.length === shields.rows.length) {
    return
  }
  const next = keptHand({ ...hand, shields: live })
  if (next === undefined) {
    delete record.hand
  } else {
    record.hand = next
  }
}
