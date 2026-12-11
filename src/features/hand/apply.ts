import type { Region } from '../../engine/region'
import { BIN_S, TRAIT_SLOTS } from '../../systems/bombardment'
import { sameKey, type CometEffect, type ShieldEffect } from '../../systems/hand'
import { LIFE_CAUSE } from '../../systems/life'
import { civWorldOf, hearNow } from '../civs'
import { climateLife } from '../life/impact'
import { touchLife } from '../life/stamp'
import { noteTraits } from '../planetSystems/events'
import { catchUp } from '../planetSystems/bombard'
import { noteLandMoved } from '../planetSystems/landMoved'
import { keptHand } from '../planetSystems/shields'
import type { HandRecord, SystemRecord } from '../planetSystems/types'
import { HAND_ID, HAND_MISS, type HandCommand, type HandState } from './types'
import { catchingUp, handVerdict, recordFor } from './verdict'

const HIT_SPAN = 16
const NO_HAND: HandRecord = { climate: 0, comet: 0, struck: -1, shields: [], marks: [] }

/* bit 16 + s of `comet`: slot s's air came back by your comet. */
export const cometAirBit = (slot: number): number => 1 << (2 * TRAIT_SLOTS + slot)

export function handStateOf(region: Region): HandState {
  return region.state<HandState>(HAND_ID, () => ({ spent: 0, last: [0, 0, 0] }))
}

function setHand(record: SystemRecord, change: Partial<HandRecord>): void {
  const next = keptHand({ ...(record.hand ?? NO_HAND), ...change })
  if (next === undefined) {
    delete record.hand
  } else {
    record.hand = next
  }
}

/* A delivery: the traits through the same bits as a base hit, the host's worlds read at once (a spell the water opens starts now), then the organics on the entry that read opened or kept. Not an impact: no hit, no ledger count, no event. */
function deliver(region: Region, command: HandCommand, record: SystemRecord, effect: CometEffect): void {
  const before = record.traits ?? 0
  const air = effect.kind === 'air' ? cometAirBit(command.slot) : 0
  setHand(record, { comet: effect.comet | air })
  if (effect.traits !== before) {
    record.traits = effect.traits
    noteTraits(region, command.hostId, record, before)
  }
  const life = record.life ?? []
  const k = life.findIndex((entry) => entry.slot === command.slot && entry.mode !== 0)
  if (effect.credit > 0 && k >= 0) {
    record.life = life.map((entry, j) => (j === k ? { ...entry, banked: entry.banked + effect.credit } : entry))
    touchLife(region)
  }
}

/* A reset or a redraw: the entry handReset gave, the system's last large hit at this bin (tier 3, the slot), which the card, the crater and a waiting civ's calm read; a fall is announced with cause hand (LifeWatch tells no toast for it), and fed to the civs at once so its consequence lands at this year. */
function strike(region: Region, command: HandCommand, record: SystemRecord, effect: CometEffect, hearsCiv: boolean): void {
  const life = record.life ?? []
  const k = life.findIndex((entry) => entry.slot === command.slot)
  const next = effect.life
  if (k < 0 || next === undefined) {
    return
  }
  const mode = life[k].mode
  record.life = life.map((entry, j) => (j === k ? next : entry))
  record.hit = (Math.floor(region.time / BIN_S) + 1) * HIT_SPAN + command.slot
  setHand(record, { struck: record.hit })
  touchLife(region)
  if (effect.fall === null) {
    return
  }
  const { bodies } = region
  const host = bodies.indexOf(command.hostId)
  region.events.emit('lifeFell', { sysId: record.sysId, hostId: command.hostId, index: command.slot, from: effect.fall.from, to: effect.fall.to, mode, cause: LIFE_CAUSE.hand, x: bodies.x[host], y: bodies.y[host] })
  const w = hearsCiv ? civWorldOf(region) : null
  if (w !== null) {
    hearNow(region, w.civYear)
  }
}

function shield(record: SystemRecord, slot: number, effect: ShieldEffect): void {
  const rows = (record.hand?.shields ?? []).filter((row) => row[0] !== slot)
  setHand(record, { shields: [...rows, [slot, effect.fromBin, effect.untilBin, 0, 0]] })
}

/* The `hand` command (powers design 2): find the record, catch its bombardment and life up to now, compute the outcome the preview computed and apply it only when its key matches `expect`, charging its cost. A climate step reads the host's worlds again at once under the new word (climateLife). Any mismatch changes nothing but the answer, `last`. No draw at command time. */
export function applyHand(region: Region, command: HandCommand): void {
  const state = handStateOf(region)
  const found = recordFor(region, command)
  if (found !== null && !catchingUp(region, found.record)) {
    catchUp(region, command.hostId, found.record)
    noteTraits(region, command.hostId, found.record, found.record.traits ?? 0)
  }
  const verdict = handVerdict(region, command, 0, false)
  const { record, outcome } = verdict
  if (verdict.miss !== 0 || record === null || outcome === null || outcome.effect === null || !sameKey(verdict.key, command.expect)) {
    state.last = [command.seq, 0, verdict.miss !== 0 ? verdict.miss : HAND_MISS.changed]
    return
  }
  const effect = outcome.effect
  if (effect.power === 'comet') {
    if (effect.kind === 'reset' || effect.kind === 'redraw') {
      strike(region, command, record, effect, verdict.civ !== null)
    } else {
      deliver(region, command, record, effect)
    }
  } else if (effect.power === 'shield') {
    shield(record, command.slot, effect)
  } else {
    const before = record.hand?.climate ?? 0
    setHand(record, { climate: effect.climate })
    climateLife(region, command.hostId, record, before)
    noteLandMoved(region, command.hostId)
  }
  state.spent += verdict.cost
  state.last = [command.seq, 1, 0]
}
