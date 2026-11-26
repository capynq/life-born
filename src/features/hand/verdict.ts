import { HAND } from '../../config'
import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { BIN_S, foldBins, hazardRow, type ShieldRow } from '../../systems/bombardment'
import { LOSS, lossBranch, lossCrisis, lostOf, sameWorld, type Seat } from '../../systems/civ/seat'
import type { CivWorld } from '../../systems/civ/types'
import { forecastOf, HAND_REFUSAL, handOutcome, type HandOutcome, type HandQuery, type HandWorld } from '../../systems/hand'
import type { HostAgeing } from '../../systems/life'
import { civStateOf, civWorldOf, seatForLoss } from '../civs'
import { civOfSeat } from '../civs/hooks'
import { indexOfSys } from '../civs/state'
import { hostFacts, type HostFacts } from '../life/facts'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { HAND_MISS, type HandCommand, type HandTarget } from './types'

/* How far an old save's bombard cursor may trail now before a power waits for its back-fill (powers design 2, step 2). */
const CATCH_UP_BINS = 2

/* The civ consequence of a comet's fall on a live civ's seat world (powers design 2.4): the civ, homeLost's branch, whether the crisis opens, and the seat it would move to (its system id, or -1). */
export interface HandCiv {
  civ: number
  branch: number
  crisis: boolean
  seat: Seat | null
  seatSys: number
}

export interface HandVerdict {
  /* 0 when the outcome stands; else a HAND_MISS code or the outcome's refusal. */
  miss: number
  outcome: HandOutcome | null
  key: number[]
  cost: number
  civ: HandCiv | null
  /* A live civ whose lost world this reset hits, so its return waits (-1 for none). */
  waits: number
  /* The forecast in game-s before and after a climate step (0 for a world that carries nothing). */
  forecast: [number, number]
  record: SystemRecord | null
  world: HandWorld | null
}

const missed = (miss: number): HandVerdict => ({ miss, outcome: null, key: [], cost: 0, civ: null, waits: -1, forecast: [0, 0], record: null, world: null })

/* Step 1: the record of a live star or white dwarf that still holds the system. Rogues and moons are later patches (P2d). */
export function recordFor(region: Region, target: HandTarget): { index: number; record: SystemRecord } | null {
  const index = region.bodies.indexOf(target.hostId)
  const kind = index < 0 ? -1 : region.bodies.kind[index]
  if (!region.hasComponent(SYSTEM_COMPONENT) || (kind !== Kind.Star && kind !== Kind.WhiteDwarf)) {
    return null
  }
  const record = region.component<SystemRecord>(SYSTEM_COMPONENT).get(target.hostId)
  return record === undefined || record.sysId !== target.sysId ? null : { index, record }
}

/* An old save's host whose schedule or life is still being back-filled. */
export function catchingUp(region: Region, record: SystemRecord): boolean {
  return record.bin === undefined || record.bin < Math.floor(region.time / BIN_S) - CATCH_UP_BINS || record.life === undefined
}

function queryOf(region: Region, record: SystemRecord, command: Pick<HandCommand, 'power' | 'arg'>, rate: number, preview: boolean): HandQuery {
  if (command.power === 'comet') {
    return { power: 'comet' }
  }
  if (command.power === 'climate') {
    return { power: 'climate', dir: command.arg > 0 ? 1 : -1 }
  }
  const schedule = { row: hazardRow(region.seed, record.sysId), bornAt: record.bornAt ?? -Infinity, bin: record.bin ?? 0, never: record.never ?? 0, time: region.time, rate, shields: (record.hand?.shields ?? []) as unknown as ShieldRow[] }
  return { power: 'shield', schedule, fromBin: preview ? undefined : command.arg }
}

/* The preview's traits: the record's, with the bins still pending folded on a scratch cursor that hears nothing, so the preview sees what the handler's catch-up will. */
function pendingTraits(region: Region, record: SystemRecord): number {
  const toBin = Math.floor(region.time / BIN_S)
  const cursor = { bin: record.bin ?? toBin, traits: record.traits ?? 0 }
  if (cursor.bin >= toBin) {
    return cursor.traits
  }
  const rows = (record.hand?.shields ?? []) as unknown as ShieldRow[]
  foldBins(hazardRow(region.seed, record.sysId), record.bornAt ?? -Infinity, cursor, toBin, CATCH_UP_BINS, record.showerBin ?? -1, record.never ?? 0, null, rows.length === 0 ? null : { rows, onBlocked: null })
  return cursor.traits
}

function worldOf(region: Region, facts: HostFacts, record: SystemRecord, target: HandTarget, traits: number): HandWorld | null {
  const planet = facts.spec.planets.find((p) => p.index === target.slot)
  if (planet === undefined) {
    return null
  }
  const hand = record.hand
  return {
    planet,
    moon: target.moon,
    rogue: false,
    traits,
    climate: hand?.climate ?? 0,
    comet: hand?.comet ?? 0,
    view: { light: facts.light, mask: record.mask, cut: record.cut, forming: facts.forming, pair: facts.pair },
    life: record.life?.find((entry) => entry.slot === target.slot),
    lifeKey: { seed: region.seed, sysId: record.sysId },
  }
}

const foundingPending = (w: CivWorld, light: number, slot: number): boolean => w.births.some((birth) => birth !== null && birth.kind === 0 && birth.home === light && birth.slot === slot)

/* Steps 1 and 3 of the handler (powers design 2): the outcome of `command` on the world as it stands, with the civ branch when a comet's fall lands on a live civ's seat world, which joins the key and costs HAND.cost.minds. The handler runs it after its catch-up; the preview runs it read-only, folding pending bins on a scratch cursor. */
export function handVerdict(region: Region, command: Pick<HandCommand, 'power' | 'arg' | 'hostId' | 'sysId' | 'slot' | 'moon'>, rate: number, preview: boolean): HandVerdict {
  const found = recordFor(region, command)
  if (found === null) {
    return missed(HAND_REFUSAL.gone)
  }
  const { index, record } = found
  if (catchingUp(region, record)) {
    return missed(HAND_MISS.catchingUp)
  }
  const traits = preview ? pendingTraits(region, record) : (record.traits ?? 0)
  const facts = hostFacts(region, index, record, traits)
  const world = facts === undefined ? null : worldOf(region, facts, record, command, traits)
  if (facts === undefined || world === null) {
    return missed(HAND_REFUSAL.noTarget)
  }
  const outcome = handOutcome(world, queryOf(region, record, command, rate, preview))
  const verdict: HandVerdict = { miss: outcome.refusal, outcome, key: [...outcome.key], cost: outcome.cost, civ: null, waits: -1, forecast: [0, 0], record, world }
  if (outcome.effect?.power === 'climate') {
    const host: HostAgeing = { mass: facts.mass, pair: facts.pair, kind: facts.kind, ageSeconds: facts.age }
    verdict.forecast = [forecastOf(world, host, world.climate), forecastOf(world, host, outcome.effect.climate)]
  }
  const w = region.installed.includes('civs') ? civWorldOf(region) : null
  const effect = outcome.effect
  if (w === null || effect?.power !== 'comet' || (effect.kind !== 'reset' && effect.kind !== 'redraw')) {
    return verdict
  }
  const state = civStateOf(region)
  const light = indexOfSys(region, state, record.sysId)
  if (light >= 0 && foundingPending(w, light, command.slot)) {
    return { ...verdict, miss: HAND_MISS.mindsPending }
  }
  for (const id of w.live) {
    const lost = lostOf(w.civs[id])
    if (lost !== null && sameWorld(lost, light, command.slot)) {
      verdict.waits = id
    }
  }
  const id = light < 0 || effect.fall === null ? -1 : civOfSeat(w, light, command.slot, effect.fall.from)
  const civ = id < 0 ? null : w.civs[id]
  if (civ === null) {
    return verdict
  }
  const seat = seatForLoss(region, state, w, civ)
  const branch = lossBranch(civ, seat)
  const crisis = lossCrisis(civ, branch)
  const seatSys = seat === null ? -1 : w.graph.sys[seat.light]
  verdict.civ = { civ: civ.id, branch, crisis, seat, seatSys }
  verdict.key.push(civ.id, branch, crisis ? 1 : 0, seatSys, seat === null ? -1 : seat.slot)
  if (branch !== LOSS.none) {
    verdict.cost = HAND.cost.minds
  }
  return verdict
}
