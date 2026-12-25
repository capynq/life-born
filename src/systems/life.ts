import { LIFE, STELLAR } from '../config'
import { Kind } from '../sim/bodies'
import { hash32 } from '../sim/rng'
import { LAND_RUNG } from '../surface/lifeGate'
import { uncarried } from './lifeCarried'
import { TRAIT_SLOTS } from './bombardment'
import { ageHost, habitabilityLight, slotMode, type SlotMode } from './habitability'
import { clockBetween, clockSolve, type LifeWorld } from './lifeClock'
import { turningMassOf, type PairDisplay } from './pairDisplay'
import { lifetimeOfMass } from './star'
import type { PlanetSpec, PlanetState } from './types'

export { clockBetween, clockSolve, lifeWorld, moonWorld, rogueWorld, type LifeWorld } from './lifeClock'

/* The pure core of life (LB-7, design 2026-11-24-life.md). A slot's life is one small entry on its star's record: where it stands on the ladder, how much effective habitable time it has banked toward the next rung, and the counters that salt its draws. Nothing here keeps state, reads a clock or draws an Rng, so a tick, a replay and a resume give the same answer. */
export const LIFE_CAUSE = { none: 0, star: 1, impact: 2, merger: 3, hand: 4, peopleEnded: 5 } as const
export type LifeCause = (typeof LIFE_CAUSE)[keyof typeof LIFE_CAUSE]
export const MINDS_RUNG = 7
/* A life entry's slot below this is a planet's, one of the trait slots; a moon's is 64 + 8 x slot + moon and a rogue's 128 + its origin slot (systems/moons.ts: isPlanetLifeSlot). */
export const PLANET_LIFE_SLOTS = TRAIT_SLOTS

export interface LifeSlot {
  slot: number
  mode: SlotMode
  /* When the current (or last) spell in this mode began. */
  since: number
  /* When the continuous habitable run began: a switch between surface and ice keeps it, a spell end ends it. The minds floor counts from here. */
  run: number
  rung: number
  /* Effective habitable seconds banked toward the next rung. */
  banked: number
  /* Lethal setbacks and mode switches so far; they salt the draws, so each one re-rolls. */
  tries: number
  /* LB-8's inspire count; also a salt. */
  nudges: number
  endedAt: number
  cause: LifeCause
  /* Life brought from an older universe (an act's seed): it passes every draw, climbs LIFE.carriedSpeed times faster up to land and reaches minds by LIFE.carriedMinds with no floor. Present only while true, so it ends with its first people. */
  carried?: true | undefined
}

export interface RungSpec {
  rung: number
  build: number
  mean: number
  pass: number
}

export interface LifeRecord {
  sysId: number
  life?: readonly LifeSlot[] | undefined
  lifeAt?: number | undefined
  /* The record's key (its host's or its rogue's body id), which breaks ties: a rogue's record shares its origin's sysId. */
  key?: number | undefined
  /* A rogue planet's own record: its `life` is the rogue's one entry, never a planet's. */
  rogue?: boolean | undefined
  moonLife?: readonly LifeSlot[] | undefined
  moonAt?: number | undefined
}

export type LifeKey = Pick<LifeWorld, 'seed' | 'sysId'>

const SALT_NEED = 0x6c6e6564
const SALT_PASS = 0x6c707373
const SALT_DEEP = 0x6c646570
const SALT_FLOOR = 0x6c666c72
const UINT32_SCALE = 1 / 4294967296
const WD_HORIZON = 1e5
const SEARCH_STEPS = 100
const SEARCH_BISECTIONS = 40
const FNV_PRIME = 0x01000193
const DIGEST_LANES = [0x811c9dc5, 0x2545f491] as const

/* A keyed uniform in (0, 1): never 0, so -ln(u) is finite. The key is the world and the slot plus two numbers and a salt, so a draw depends on nothing else: not the order of calls, not which other slots were drawn, not the tick. */
export function lifeDraw(seed: number, sysId: number, slot: number, a: number, b: number, salt: number): number {
  let h = hash32(seed, sysId)
  h = hash32(h, slot)
  h = hash32(h, a)
  h = hash32(h, b)
  h = hash32(h, salt)
  return (h + 0.5) * UINT32_SCALE
}

export function ladderOf(mode: SlotMode): readonly RungSpec[] {
  return mode === 2 ? LIFE.ice : LIFE.surface
}

/* The rung above `rung` on the ladder of `mode`, up to `top`; the under-ice ladder skips 2, 3 and 6. A moon or a rogue passes its cap (moonTopRung), so its ladder ends below minds. */
export function nextRung(mode: SlotMode, rung: number, top: number = MINDS_RUNG): RungSpec | undefined {
  const step = ladderOf(mode).find((candidate) => candidate.rung > rung)
  return step !== undefined && step.rung <= top ? step : undefined
}

const drawKey = (entry: LifeSlot, rung: number): number => rung | (entry.tries << 3)

export function passesRung(world: LifeKey, entry: LifeSlot, step: RungSpec): boolean {
  return entry.carried === true || lifeDraw(world.seed, world.sysId, entry.slot, drawKey(entry, step.rung), entry.nudges, SALT_PASS) < step.pass
}

/* Effective habitable seconds a rung takes: a build time plus a memoryless wait, both stretched on a locked surface world. */
export function needOf(world: LifeWorld, entry: LifeSlot, step: RungSpec): number {
  const slow = world.locked && entry.mode === 1 ? LIFE.lockSlow : 1
  const u = lifeDraw(world.seed, world.sysId, entry.slot, drawKey(entry, step.rung), entry.nudges, SALT_NEED)
  const haste = entry.carried === true && step.rung <= LAND_RUNG ? LIFE.carriedSpeed : 1
  const { build, mean } = entry.carried === true && step.rung === MINDS_RUNG ? LIFE.carriedMinds : step
  return (slow * LIFE.timeScale * (build + mean * -Math.log(u))) / haste
}

/* The earliest time minds may arrive: the floor, with its keyed jitter, after the start of the continuous run. It delays arrival, not the start of the rung. */
export function mindsFloorAt(world: LifeKey, entry: LifeSlot): number {
  const u = lifeDraw(world.seed, world.sysId, entry.slot, 0, 0, SALT_FLOOR)
  return entry.run + LIFE.mindsFloor * (1 + LIFE.mindsFloorJitter * (2 * u - 1))
}

export function openLife(slot: number, mode: SlotMode, time: number): LifeSlot {
  return { slot, mode, since: time, run: time, rung: 0, banked: 0, tries: 0, nudges: 0, endedAt: -1, cause: LIFE_CAUSE.none }
}

/* A change of what the slot carries. Mode 0 ends the spell (life is lost, the cause is kept). From 0 a new spell and a new run begin. Between surface and ice the run goes on and microbes survive, but the banked time is lost and the draws are re-rolled for the other ladder. */
export function shiftMode(entry: LifeSlot, mode: SlotMode, time: number, cause: LifeCause = LIFE_CAUSE.star): LifeSlot {
  if (mode === entry.mode) {
    return entry
  }
  if (mode === 0) {
    return uncarried({ ...entry, mode, rung: 0, banked: 0, tries: entry.tries + 1, endedAt: time, cause })
  }
  if (entry.mode === 0) {
    return { ...entry, mode, since: time, run: time, banked: 0 }
  }
  return { ...entry, mode, since: time, rung: Math.min(entry.rung, 1), banked: 0, tries: entry.tries + 1 }
}

/* Advances one entry from `from` to `to` (times on the caller's clock): banks the effective seconds and raises every rung whose need is met, carrying the remainder, so one long step and many short ones agree. It climbs no higher than `top`. A rung whose pass failed stalls the world. A locked surface world banks nothing past rung 1 before its flare wait ends. Minds arrive at the later of when they are earned and the floor, and a world waiting there keeps its banked time. */
export function stepLadder(entry: LifeSlot, world: LifeWorld, from: number, to: number, top: number = MINDS_RUNG): LifeSlot {
  if (entry.mode === 0 || to <= from) {
    return entry
  }
  const floorAt = entry.carried === true ? -Infinity : mindsFloorAt(world, entry)
  const gated = world.locked && entry.mode === 1
  let rung = entry.rung
  let banked = entry.banked
  let at = Math.max(from, entry.since)
  for (;;) {
    const step = nextRung(entry.mode, rung, top)
    if (step === undefined || !passesRung(world, entry, step)) {
      break
    }
    const need = needOf(world, entry, step)
    const start = gated && step.rung >= 2 ? Math.max(at, world.flareFrom) : at
    const avail = clockBetween(world, start, to)
    const arrival = banked + avail < need ? Infinity : settle(clockSolve(world, start, need - banked), step.rung, floorAt)
    if (arrival > to) {
      banked = Math.min(need, banked + avail)
      break
    }
    rung = step.rung
    banked = 0
    at = arrival
  }
  if (rung === entry.rung && banked === entry.banked) {
    return entry
  }
  const next = { ...entry, rung, banked }
  return rung === MINDS_RUNG ? uncarried(next) : next
}

function settle(earned: number, rung: number, floorAt: number): number {
  return rung === MINDS_RUNG ? Math.max(earned, floorAt) : earned
}

/* Whether the world is stalled: its next rung's pass draw failed, so it climbs no further until a lethal setback or a nudge re-rolls it. A world at its `top` is not stalled. */
export function stalled(entry: LifeSlot, world: LifeKey, top: number = MINDS_RUNG): boolean {
  const step = nextRung(entry.mode, entry.rung, top)
  return entry.mode !== 0 && step !== undefined && !passesRung(world, entry, step)
}

/* One hit as life feels it (`lifeTier` from bombardment's lifeTierOf: 0 none, 3 ocean-boiling, 4 sterilising). A lethal hit clears the banked time and re-rolls the draws. Tier 3 leaves microbes with chance deepSurvive (keyed by the hit's bin), else nothing; tier 4 leaves nothing. A 10 km hit is not an event: the clock already slows for it. */
export function lifeImpact(entry: LifeSlot, world: LifeKey, lifeTier: 0 | 3 | 4, bin: number): LifeSlot {
  if (lifeTier === 0 || entry.mode === 0) {
    return entry
  }
  let rung = entry.rung
  if (rung > 0) {
    const kept = lifeTier === 3 && lifeDraw(world.seed, world.sysId, entry.slot, bin, entry.tries, SALT_DEEP) < LIFE.deepSurvive
    rung = kept ? 1 : 0
  }
  const next = { ...entry, rung, banked: 0, tries: entry.tries + 1 }
  return entry.rung > 0 && rung === 0 ? uncarried(next) : next
}

/* LB-8's comet on a world with surface life (systems/hand.ts): the rung falls to `depth` if it stood higher, the banked time is lost and the draws are re-rolled, so a stalled ladder is drawn again even where the rung is kept. Nothing is drawn here. */
export function handReset(entry: LifeSlot, depth: number): LifeSlot {
  const next = { ...entry, rung: Math.min(entry.rung, depth), banked: 0, tries: entry.tries + 1 }
  return entry.rung > 0 && next.rung === 0 ? uncarried(next) : next
}

/* A people that ended by its own hand or faded, on the world it was born on (LB-132 slice C): the minds rung falls one step on the ladder of the entry's mode (6 on land, 5 under ice), the banked time is lost and the draws are re-rolled, so the climb back to minds is a fresh one. The run, the spell and the cause of the entry stay; nothing is drawn here. */
export function mindsFall(entry: LifeSlot): LifeSlot {
  const below = ladderOf(entry.mode).filter((step) => step.rung < MINDS_RUNG)
  return { ...entry, rung: below.length === 0 ? 0 : below[below.length - 1].rung, banked: 0, tries: entry.tries + 1 }
}

/* A star-star merger that keeps the record ends every open spell: life is lost, cause merger. */
export function mergerReset(life: readonly LifeSlot[] | undefined, time: number): LifeSlot[] | undefined {
  return life?.map((entry) => shiftMode(entry, 0, time, LIFE_CAUSE.merger))
}

export function isLocked(state: Pick<PlanetState, 'lock'>): boolean {
  return state.lock === 'locked'
}

export interface HostAgeing {
  mass: number
  pair: PairDisplay | null
  kind: number
  ageSeconds: number
}

export interface SlotFacts {
  mask: number
  cut: number
  forming: number
  traits: number
  climate: number
}

/* The pure light-curve forecast: seconds from now until the slot stops carrying `mode` as its host ages (the page's own ageHost, the host's present mass and pair, a giant from STELLAR.giantFrom of its life), capped at `limit` and at the host's remaining life (a white dwarf: WD_HORIZON). It samples SEARCH_STEPS times and bisects the first change; a brief excursion between samples is missed. */
export function habitableUntil(planet: PlanetSpec, host: HostAgeing, mode: SlotMode, facts: SlotFacts, limit = Infinity): number {
  const dwarf = host.kind === Kind.WhiteDwarf
  const life = lifetimeOfMass(turningMassOf(host.mass, host.pair))
  const span = Math.min(limit, dwarf ? WD_HORIZON : Math.max(0, life - host.ageSeconds))
  const modeAfter = (dt: number): SlotMode => {
    const age = host.ageSeconds + dt
    const aged = ageHost(host.mass, host.pair, { ageSeconds: age, kind: host.kind, giant: !dwarf && age >= STELLAR.giantFrom * life })
    return slotMode(planet, habitabilityLight(aged.mass, aged.pair), facts.mask, facts.cut, facts.forming, host.pair, facts.traits, facts.climate)
  }
  if (modeAfter(0) !== mode) {
    return 0
  }
  for (let i = 1; i <= SEARCH_STEPS; i++) {
    if (modeAfter((span * i) / SEARCH_STEPS) !== mode) {
      let lo = (span * (i - 1)) / SEARCH_STEPS
      let hi = (span * i) / SEARCH_STEPS
      for (let j = 0; j < SEARCH_BISECTIONS; j++) {
        const mid = (lo + hi) / 2
        if (modeAfter(mid) === mode) {
          lo = mid
        } else {
          hi = mid
        }
      }
      return hi
    }
  }
  return span
}

function fold(hash: number, bytes: Uint8Array): number {
  let h = hash
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i]
    h = Math.imul(h, FNV_PRIME)
  }
  return h >>> 0
}

const bySlot = (a: LifeSlot, b: LifeSlot): number => a.slot - b.slot

function pushEntries(numbers: number[], at: number | undefined, entries: readonly LifeSlot[]): void {
  numbers.push(at ?? -1, entries.length)
  for (const e of [...entries].sort(bySlot)) {
    numbers.push(e.slot, e.mode, e.since, e.run, e.rung, e.banked, e.tries, e.nudges, e.endedAt, e.cause)
    if (e.carried === true) {
      numbers.push(1)
    }
  }
}

/* The planets' fold: every host record's planet entries (`life` holds only planets: the generator makes at most 8, so every slot is below PLANET_LIFE_SLOTS) and the time they are credited to (`lifeAt`), sorted by sysId then slot. Records that predate life (no `life`) and rogue records are skipped; an empty list counts. */
function planetNumbers(records: readonly LifeRecord[]): number[] {
  const rows = records.filter((record) => record.life !== undefined && record.rogue !== true).sort((a, b) => a.sysId - b.sysId)
  const numbers: number[] = [rows.length]
  for (const record of rows) {
    numbers.push(record.sysId)
    pushEntries(numbers, record.lifeAt, record.life ?? [])
  }
  return numbers
}

function digestOf(numbers: readonly number[]): string {
  const array = Float64Array.from(numbers)
  const bytes = new Uint8Array(array.buffer)
  return DIGEST_LANES.map((seed) => fold(seed, bytes).toString(16).padStart(8, '0')).join('')
}

/* The planet-only life digest: the planets' fold alone, which moon and rogue life cannot move. */
export function planetLifeDigest(records: Iterable<LifeRecord>): string {
  return digestOf(planetNumbers([...records]))
}

/* The life digest the resume and golden tests pin: the planets' fold, then, when any exist, every host's moon entries (`moonLife`, credited to `moonAt`) and every rogue's entry (credited to its `lifeAt`), sorted by sysId then record key. With no moon or rogue life it equals the planet-only digest. The body hash cannot see life, so a resume that dropped it would otherwise pass. */
export function lifeDigest(records: Iterable<LifeRecord>): string {
  const all = [...records]
  const numbers = planetNumbers(all)
  const worlds = all.filter((record) => record.moonLife !== undefined || (record.rogue === true && record.life !== undefined)).sort((a, b) => a.sysId - b.sysId || (a.key ?? -1) - (b.key ?? -1))
  if (worlds.length > 0) {
    numbers.push(worlds.length)
    for (const record of worlds) {
      numbers.push(record.sysId, record.key ?? -1, record.rogue === true ? 1 : 0)
      pushEntries(numbers, record.rogue === true ? record.lifeAt : record.moonAt, (record.rogue === true ? record.life : record.moonLife) ?? [])
    }
  }
  return digestOf(numbers)
}
