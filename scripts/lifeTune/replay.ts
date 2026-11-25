import { hash32 } from '../../src/sim/rng'
import { BIN_S, hazardRow, impactsInBin, lifeTierOf, scratchImpacts } from '../../src/systems/bombardment'
import { LIFE_CAUSE, MINDS_RUNG, lifeImpact, lifeWorld, nextRung, openLife, shiftMode, stalled, stepLadder, type LifeSlot, type LifeWorld } from '../../src/systems/life'
import { specFor } from '../../src/systems/specMemo'
import { LIFE_TIER_AT_LANDING, type Hit, type Recorded, type SlotOutcome, type Spell } from './types'

const BISECTIONS = 40
const GAP = 1e-6

export interface SlotData {
  sysId: number
  slot: number
  spells: Spell[]
  chainOf: number[]
}

export type HitMode = 'real' | 'salted'

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key)
  if (list === undefined) {
    map.set(key, [value])
  } else {
    list.push(value)
  }
}

/* The ever-habitable slots of one universe with their spells in order and the continuity chain of each spell (a surface/ice switch keeps the chain, a gap starts a new one). */
export function slotsOf(data: Recorded): SlotData[] {
  const by = new Map<string, Spell[]>()
  for (const spell of data.spells) {
    push(by, `${spell.sysId}:${spell.slot}`, spell)
  }
  const out: SlotData[] = []
  for (const list of by.values()) {
    list.sort((a, b) => a.start - b.start)
    let chain = 0
    const chainOf = list.map((spell, i) => {
      if (i > 0 && Math.abs(list[i - 1].end - spell.start) >= GAP) {
        chain++
      }
      return chain
    })
    out.push({ sysId: list[0].sysId, slot: list[0].slot, spells: list, chainOf })
  }
  return out
}

interface Event {
  t: number
  kind: 'hit' | 'end' | 'start'
  spell: number
  hit?: Hit
}

const ORDER = { hit: 0, end: 1, start: 2 }

function eventsOf(slot: SlotData, hits: readonly Hit[]): Event[] {
  const events: Event[] = hits.map((hit) => ({ t: hit.bin + BIN_S, kind: 'hit', spell: -1, hit }))
  slot.spells.forEach((spell, i) => {
    events.push({ t: spell.start, kind: 'start', spell: i })
    const joined = i < slot.spells.length - 1 && Math.abs(spell.end - slot.spells[i + 1].start) < GAP
    if (spell.end >= 0 && !joined) {
      events.push({ t: spell.end, kind: 'end', spell: i })
    }
  })
  return events.sort((a, b) => a.t - b.t || ORDER[a.kind] - ORDER[b.kind])
}

function arrivalTime(entry: LifeSlot, world: LifeWorld, from: number, to: number, target: number): number {
  let lo = from
  let hi = to
  for (let i = 0; i < BISECTIONS; i++) {
    const mid = (lo + hi) / 2
    if (stepLadder(entry, world, from, mid).rung >= target) {
      hi = mid
    } else {
      lo = mid
    }
  }
  return hi
}

function noteStall(out: SlotOutcome, entry: LifeSlot, world: LifeWorld, closed: boolean): void {
  const stuck = entry.rung < MINDS_RUNG && stalled(entry, world)
  out.stalledRung = stuck ? (nextRung(entry.mode, entry.rung)?.rung ?? 0) : 0
  out.closedStalled = stuck && closed
}

/* One slot through its recorded history with the real life.ts functions: stepLadder between events (arrival times found by bisecting the pure step), shiftMode on spell starts and ends, lifeImpact on hits. `salt` re-rolls every life draw by salting the world's seed; salt 0 is the draws the sim itself will use. */
export function replaySlot(slot: SlotData, base: LifeWorld, hits: readonly Hit[], salt: number, horizon: number): SlotOutcome {
  const world = salt === 0 ? base : { ...base, seed: hash32(base.seed, salt) }
  const out: SlotOutcome = { sysId: slot.sysId, slot: slot.slot, firstLife: Infinity, minds: [], stalledRung: 0, closedStalled: false, lastMode: slot.spells[slot.spells.length - 1].mode, everLife: false, everSurfaceLife: false }
  let entry: LifeSlot | null = null
  let at = 0
  let current = 0
  const stepTo = (to: number): void => {
    if (entry === null || entry.mode === 0 || to <= at) {
      at = Math.max(at, to)
      return
    }
    const w = { ...world, locked: slot.spells[current].locked }
    const before: LifeSlot = entry
    const after = stepLadder(before, w, at, to)
    if (before.rung < 1 && after.rung >= 1) {
      out.everLife = true
      out.everSurfaceLife ||= before.mode === 1
      out.firstLife = Math.min(out.firstLife, arrivalTime(before, w, at, to, 1))
    }
    if (before.rung < MINDS_RUNG && after.rung >= MINDS_RUNG) {
      out.minds.push({ time: arrivalTime(before, w, at, to, MINDS_RUNG), mode: before.mode, key: slot.spells[current].key, chain: slot.chainOf[current] })
    }
    entry = after
    at = to
  }
  for (const event of eventsOf(slot, hits)) {
    stepTo(event.t)
    if (event.kind === 'start') {
      current = event.spell
      const spell = slot.spells[current]
      entry = entry === null ? openLife(slot.slot, spell.mode, spell.start) : shiftMode(entry, spell.mode, spell.start)
      at = spell.start
    } else if (event.kind === 'end' && entry !== null) {
      noteStall(out, entry, world, true)
      entry = shiftMode(entry, 0, event.t, LIFE_CAUSE.star)
    } else if (event.kind === 'hit' && entry !== null && event.hit !== undefined) {
      const tier = event.hit.lifeTier === LIFE_TIER_AT_LANDING ? lifeTierOf(event.hit.tier, entry.mode === 2) : event.hit.lifeTier
      entry = lifeImpact(entry, world, tier as 0 | 3 | 4, event.hit.bin)
    }
  }
  stepTo(horizon)
  if (entry !== null && entry.mode !== 0) {
    noteStall(out, entry, world, false)
  }
  return out
}

export function realHits(data: Recorded): Map<string, Hit[]> {
  const by = new Map<string, Hit[]>()
  for (const hit of data.hits) {
    push(by, `${hit.sysId}:${hit.slot}`, hit)
  }
  return by
}

/* The salted hit mode: the real schedule function (impactsInBin) over the system's row with its key re-drawn per salt, over the bins its slots can be habitable in, shower bins as recorded. A hit's life tier is read from the slot's mode when it lands. */
export function saltedHits(data: Recorded, slots: readonly SlotData[], salt: number): Map<string, Hit[]> {
  const out = new Map<string, Hit[]>()
  const scratch = scratchImpacts()
  const systems = new Map<number, SlotData[]>()
  for (const slot of slots) {
    push(systems, slot.sysId, slot)
  }
  const lastBin = Math.floor(data.duration + data.offset)
  for (const [sysId, list] of systems) {
    const bornAt = data.born[sysId]
    if (bornAt === undefined) {
      continue
    }
    const row = hazardRow(data.seed, sysId)
    const salted = { ...row, key: hash32(row.key, salt) }
    const first = Math.floor(Math.min(...list.map((slot) => slot.spells[0].start)))
    const showers = new Set(data.showerBins[sysId] ?? [])
    const wanted = new Set(list.map((slot) => slot.slot))
    for (let bin = first; bin <= lastBin; bin++) {
      const n = impactsInBin(salted, bin, bornAt, showers.has(bin), scratch)
      for (let j = 0; j < n; j++) {
        const impact = scratch[j]
        if (wanted.has(impact.slot)) {
          push(out, `${sysId}:${impact.slot}`, { sysId, slot: impact.slot, bin, tier: impact.tier, lifeTier: LIFE_TIER_AT_LANDING, shower: impact.shower })
        }
      }
    }
  }
  return out
}

export function worldOf(data: Recorded, slot: SlotData): LifeWorld {
  const planet = specFor(data.seed, slot.sysId).planets.find((candidate) => candidate.index === slot.slot)
  if (planet === undefined) {
    throw new Error(`no planet ${slot.sysId}:${slot.slot}`)
  }
  return lifeWorld(hazardRow(data.seed, slot.sysId), planet, data.born[slot.sysId] ?? slot.spells[0].start - 300, false)
}

export function replayUniverse(data: Recorded, slots: readonly SlotData[], mode: HitMode, salt: number): SlotOutcome[] {
  const hits = mode === 'real' ? realHits(data) : saltedHits(data, slots, salt)
  return slots.map((slot) => replaySlot(slot, worldOf(data, slot), hits.get(`${slot.sysId}:${slot.slot}`) ?? [], salt, data.duration + data.offset))
}
