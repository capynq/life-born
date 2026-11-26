import type { Region } from '../../engine/region'
import type { HandPower } from '../../systems/hand'
import type { HandTarget } from './types'
import { handVerdict } from './verdict'

/* The worker's answer to a preview query (powers design 3): the key a command must carry, why it would be refused (0 for none), its cost, and the facts the card shows: class and mode before and after, the comet's kind and fall, the shield's window and the scheduled hits it turns away, the climate forecast before and after, the civ line (its branch, the crisis tag and the new seat's system and slot) and a waiting civ whose return a reset pushes back. */
export interface HandPreview {
  seq: number
  power: HandPower
  refusal: number
  key: number[]
  cost: number
  before: { cls: string | null; mode: number }
  after: { cls: string | null; mode: number }
  comet: { kind: string; fallFrom: number; fallTo: number } | null
  shield: { fromBin: number; untilBin: number; renew: boolean; boiling: number; sterilising: number; waterAtStake: boolean } | null
  forecast: [number, number]
  civ: { civ: number; branch: number; crisis: boolean; seatSys: number; seatSlot: number } | null
  waits: number
}

/* Read-only: steps 1 and 3 of the handler on the state as it stands, with pending bins folded on a scratch cursor. It writes no state, log or draw; only the pure memos fill. `rate` is the commanded rate in game-s per wall second (the shield's lead). */
export function handPreview(region: Region, seq: number, power: HandPower, target: HandTarget, arg: number, rate: number): HandPreview {
  const v = handVerdict(region, { ...target, power, arg }, rate, true)
  const o = v.outcome
  const effect = o?.effect ?? null
  return {
    seq,
    power,
    refusal: v.miss,
    key: v.key,
    cost: v.cost,
    before: o === null ? { cls: null, mode: 0 } : { cls: o.before.cls, mode: o.before.mode },
    after: o === null ? { cls: null, mode: 0 } : { cls: o.after.cls, mode: o.after.mode },
    comet: effect?.power === 'comet' ? { kind: effect.kind, fallFrom: effect.fall?.from ?? -1, fallTo: effect.fall?.to ?? -1 } : null,
    shield: effect?.power === 'shield' ? { fromBin: effect.fromBin, untilBin: effect.untilBin, renew: effect.renew, boiling: effect.boiling, sterilising: effect.sterilising, waterAtStake: effect.waterAtStake } : null,
    forecast: v.forecast,
    civ: v.civ === null ? null : { civ: v.civ.civ, branch: v.civ.branch, crisis: v.civ.crisis, seatSys: v.civ.seatSys, seatSlot: v.civ.seat?.slot ?? -1 },
    waits: v.waits,
  }
}
