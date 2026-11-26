import { HAND } from '../config'
import { climateStep, impactsInBin, isBareNow, isWetNow, RESPONSE, scratchImpacts, TRAIT_SLOTS, withClimateStep, type HazardRow, type ImpactTier, type ShieldRow } from './bombardment'
import { BARREN_MASS } from './constants'
import { modeOfState, slotStateOf, type SlotMode } from './habitability'
import { habitableUntil, handReset, stalled, type HostAgeing, type LifeKey, type LifeSlot } from './life'
import { slotStatus } from './lost'
import type { PairDisplay } from './pairDisplay'
import type { PlanetClass, PlanetSpec, StarLight } from './types'

/* The pure rules of LB-8's hand on rocky and icy planets in trait slots 0 to 7 (design 2026-11-26-powers.md, sections 2.1 to 2.3): what a comet, a shield or a climate step would do to one world, or why it is refused, and the outcome key a command must match to apply. Nothing here keeps state, reads a clock or draws, so a preview and the handler that lands later agree whenever the key does. */
export type HandPower = 'comet' | 'shield' | 'climate'

const POWER_CODE: Record<HandPower, number> = { comet: 1, shield: 2, climate: 3 }

/* Why a power is refused. `notYet` is the comet's seam for moons, rogues, giants, sub-Neptunes, hot Jupiters and slots past the trait word, whose comet rows are later patches. Shield and climate are offered only on rocky and icy slots 0 to 7 and refuse every other target with `noTarget`. */
export const HAND_REFUSAL = {
  none: 0,
  notYet: 1,
  noTarget: 2,
  gone: 3,
  forming: 4,
  iceShell: 5,
  onlyMicrobes: 6,
  nothingToDeliver: 7,
  tooSmall: 8,
  nudgedTwice: 9,
  endsLife: 10,
  shieldStrong: 11,
  late: 12,
} as const
export type HandRefusal = (typeof HAND_REFUSAL)[keyof typeof HAND_REFUSAL]

const CLASS_CODE: Record<PlanetClass, number> = {
  lava: 1,
  desert: 2,
  ocean: 3,
  temperate: 4,
  frozen: 5,
  'super-earth': 6,
  'gas-giant': 7,
  'ice-giant': 8,
  barren: 9,
  greenhouse: 10,
  'sub-neptune': 11,
  'hot-jupiter': 12,
  'icy-ocean': 13,
}

/* What the slot is read with: its host's light now, the record's mask and cut, the forming bits and the pair display. */
export interface SlotView {
  light: StarLight
  mask: number
  cut: number
  forming: number
  pair: PairDisplay | null
}

export interface HandWorld {
  /* The slot's planet as its spec has it, not the effective copy: the depth rule reads the world's own water. */
  planet: PlanetSpec
  /* The moon index on that planet, -1 for the planet itself. */
  moon: number
  rogue: boolean
  traits: number
  climate: number
  /* hand.comet: bit s, slot s's oceans came from your comet; bit 8 + s, its organics were given. */
  comet: number
  view: SlotView
  /* The slot's life entry, read at the power's moment. */
  life: LifeSlot | undefined
  lifeKey: LifeKey
}

/* The shield's inputs: the host's hazard row and birth, its bombard cursor after the catch-up (the next bin to fold), the slots that never formed, the clock, the commanded rate in game seconds per wall second, and the host's shield rows. */
export interface HandSchedule {
  row: HazardRow
  bornAt: number
  bin: number
  never: number
  time: number
  rate: number
  shields: readonly ShieldRow[]
}

export type HandQuery = { power: 'comet' } | { power: 'shield'; schedule: HandSchedule; fromBin?: number } | { power: 'climate'; dir: 1 | -1 }

export interface HandReading {
  cls: PlanetClass | null
  mode: SlotMode
}

export type CometKind = 'water' | 'air' | 'organics' | 'reset' | 'redraw'

export interface CometEffect {
  power: 'comet'
  kind: CometKind
  traits: number
  comet: number
  /* Effective habitable seconds of organics, banked toward first life after the host is read. */
  credit: number
  /* The entry after a reset or a redraw (handReset); a delivery leaves life to the host's read. */
  life: LifeSlot | undefined
  fall: { from: number; to: number } | null
}

export interface ShieldHit {
  bin: number
  tier: ImpactTier
}

export interface ShieldEffect {
  power: 'shield'
  fromBin: number
  untilBin: number
  renew: boolean
  /* The scheduled base hits on the slot that the window turns away; showers cannot be foreseen and are turned away too. */
  hits: readonly ShieldHit[]
  boiling: number
  sterilising: number
  /* A dry world a tier 3 hit could still bring water to: the shield turns that away as well. */
  waterAtStake: boolean
}

export interface ClimateEffect {
  power: 'climate'
  from: number
  to: number
  climate: number
}

export interface HandOutcome {
  power: HandPower
  refusal: HandRefusal
  cost: number
  key: readonly number[]
  before: HandReading
  after: HandReading
  effect: CometEffect | ShieldEffect | ClimateEffect | null
}

const NO_READING: HandReading = { cls: null, mode: 0 }
const shieldScratch = scratchImpacts()

export const cometOceansBit = (slot: number): number => 1 << slot
export const cometOrganicsBit = (slot: number): number => 1 << (TRAIT_SLOTS + slot)

/* How deep a comet's ocean-boiling hit leaves a world's life, exactly and with no draw: 0 sterile, 1 deep microbes. A rocky world under HAND.sterileMass cannot hold the steam, and a rocky world that was dry in its spec holds one late shallow ocean (its wet-flip bit, from a hit or a comet); both are sterilised. A bigger rocky world with its own water, and an icy world at any mass, keep their microbes. Read on the spec planet: climate and the host's light are not inputs. */
export function cometDepth(planet: PlanetSpec, traits: number): 0 | 1 {
  if (planet.composition === 'icy') {
    return 1
  }
  if (planet.composition !== 'rocky' || planet.massEarth < HAND.sterileMass) {
    return 0
  }
  const delivered = !planet.wet && planet.index < TRAIT_SLOTS && ((traits >>> planet.index) & 1) !== 0
  return delivered ? 0 : 1
}

export function shieldLead(rate: number): number {
  return Math.max(1, Math.ceil(rate * HAND.leadSeconds))
}

/* The scheduled base hits on one slot over the half-open window, from the pure schedule, dropped as foldBins drops them on a slot that never formed. */
export function scheduledHits(schedule: HandSchedule, slot: number, fromBin: number, untilBin: number): ShieldHit[] {
  const hits: ShieldHit[] = []
  if (((schedule.never >>> slot) & 1) !== 0) {
    return hits
  }
  for (let bin = fromBin; bin < untilBin; bin++) {
    const n = impactsInBin(schedule.row, bin, schedule.bornAt, false, shieldScratch)
    for (let j = 0; j < n; j++) {
      if (shieldScratch[j].slot === slot) {
        hits.push({ bin, tier: shieldScratch[j].tier })
      }
    }
  }
  return hits
}

export function sameKey(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i])
}

export function handOutcome(world: HandWorld, query: HandQuery): HandOutcome {
  if (query.power === 'comet') {
    return cometOutcome(world)
  }
  return query.power === 'shield' ? shieldOutcome(world, query.schedule, query.fromBin) : climateOutcome(world, query.dir)
}

/* The light-curve forecast of the slot under a climate word: seconds until it stops carrying the mode it has now, as its host ages (habitableUntil), or 0 for a world that carries nothing. The climate preview reads it before and after a step. */
export function forecastOf(world: HandWorld, host: HostAgeing, climate: number): number {
  const { planet, view } = world
  const mode = readingOf(world, world.traits, climate).mode
  if (mode === 0) {
    return 0
  }
  return habitableUntil(planet, host, mode, { mask: view.mask, cut: view.cut, forming: view.forming, traits: world.traits, climate })
}

const onTraitSlot = (planet: PlanetSpec): boolean => RESPONSE[planet.composition].target && planet.index < TRAIT_SLOTS
const rungOf = (life: LifeSlot | undefined): number => (life === undefined || life.mode === 0 ? 0 : life.rung)
const bit = (word: number, at: number): number => (word >>> at) & 1
const classCode = (reading: HandReading): number => (reading.cls === null ? 0 : CLASS_CODE[reading.cls])

function readingOf(world: HandWorld, traits: number, climate: number): HandReading {
  const { planet, view } = world
  const state = slotStateOf(planet, view.light, view.mask, view.cut, view.forming, view.pair, traits, climate)
  return state === null ? NO_READING : { cls: state.cls, mode: modeOfState(state) }
}

function head(power: HandPower, world: HandWorld, refusal: HandRefusal): number[] {
  return [POWER_CODE[power], world.planet.index, world.moon, refusal]
}

function refuse(power: HandPower, world: HandWorld, refusal: HandRefusal, before: HandReading = NO_READING): HandOutcome {
  return { power, refusal, cost: 0, key: head(power, world, refusal), before, after: before, effect: null }
}

/* The slot's presence for a power: refused for a target outside rocky and icy slots 0 to 7 (the comet's seam, or no target), for a lost slot, and (unless `formingOk`) for one still forming; else null. */
function presence(power: HandPower, world: HandWorld, formingOk: boolean): HandRefusal | null {
  const { planet, view } = world
  if (world.moon >= 0 || world.rogue || !onTraitSlot(planet)) {
    return power === 'comet' ? HAND_REFUSAL.notYet : HAND_REFUSAL.noTarget
  }
  const status = slotStatus(planet, view.mask, view.cut, view.forming)
  if (status === 'forming') {
    return formingOk ? null : HAND_REFUSAL.forming
  }
  if (status !== null || readingOf(world, world.traits, world.climate) === NO_READING) {
    return HAND_REFUSAL.gone
  }
  return null
}

/* Section 2.1's table. A world with surface life takes an ocean-boiling hit whose depth is cometDepth: a fall when that is below its rung, a redraw of a stalled ladder where it keeps the rung, else nothing to set back. Life under ice is out of reach. A lifeless world gets what it lacks: water (and organics if that makes it surface-habitable), then air, then organics once. */
function cometOutcome(world: HandWorld): HandOutcome {
  const refusal = presence('comet', world, false)
  if (refusal !== null) {
    return refuse('comet', world, refusal)
  }
  const before = readingOf(world, world.traits, world.climate)
  const life = world.life
  if (life !== undefined && rungOf(life) > 0) {
    return life.mode === 2 ? refuse('comet', world, HAND_REFUSAL.iceShell, before) : cometOnLife(world, life, before)
  }
  return cometDelivery(world, before)
}

function cometOnLife(world: HandWorld, life: LifeSlot, before: HandReading): HandOutcome {
  const depth = cometDepth(world.planet, world.traits)
  const to = Math.min(life.rung, depth)
  const stall = stalled(life, world.lifeKey)
  if (to === life.rung && !stall) {
    return refuse('comet', world, HAND_REFUSAL.onlyMicrobes, before)
  }
  const fall = to < life.rung ? { from: life.rung, to } : null
  const effect: CometEffect = { power: 'comet', kind: fall === null ? 'redraw' : 'reset', traits: world.traits, comet: world.comet, credit: 0, life: handReset(life, depth), fall }
  return cometResult(world, before, before, life.rung, to, stall, effect, HAND.cost.reset)
}

function cometDelivery(world: HandWorld, before: HandReading): HandOutcome {
  const { planet, traits, comet } = world
  const s = planet.index
  const organicsGiven = (comet & cometOrganicsBit(s)) !== 0
  let kind: CometKind
  let after = traits
  let marks = comet
  if (!isWetNow(planet, traits)) {
    if (planet.massEarth < BARREN_MASS) {
      return refuse('comet', world, HAND_REFUSAL.tooSmall, before)
    }
    kind = 'water'
    after = (traits ^ (1 << s)) & ~(1 << (TRAIT_SLOTS + s))
    marks = comet | cometOceansBit(s)
  } else if (isBareNow(planet, traits)) {
    kind = 'air'
    after = traits & ~(1 << (TRAIT_SLOTS + s))
  } else if (before.mode === 1 && !organicsGiven) {
    kind = 'organics'
  } else {
    return refuse('comet', world, planet.massEarth < BARREN_MASS ? HAND_REFUSAL.tooSmall : HAND_REFUSAL.nothingToDeliver, before)
  }
  const reading = after === traits ? before : readingOf(world, after, world.climate)
  const credit = kind !== 'air' && reading.mode === 1 && !organicsGiven ? HAND.organics : 0
  if (credit > 0) {
    marks |= cometOrganicsBit(s)
  }
  const effect: CometEffect = { power: 'comet', kind, traits: after, comet: marks, credit, life: world.life, fall: null }
  return cometResult(world, before, reading, 0, 0, false, effect, HAND.cost.delivery)
}

/* Key: the slot's trait and comet bits, mode, class, rung and stall flag before; its wet and air bits, mode, class and rung after; the credit. */
function cometResult(world: HandWorld, before: HandReading, after: HandReading, rungBefore: number, rungAfter: number, stall: boolean, effect: CometEffect, cost: number): HandOutcome {
  const s = world.planet.index
  const key = head('comet', world, HAND_REFUSAL.none)
  key.push(bit(world.traits, s), bit(world.traits, TRAIT_SLOTS + s), bit(world.comet, s), bit(world.comet, TRAIT_SLOTS + s), before.mode, classCode(before), rungBefore, stall ? 1 : 0)
  key.push(bit(effect.traits, s), bit(effect.traits, TRAIT_SLOTS + s), after.mode, classCode(after), rungAfter, effect.credit)
  return { power: 'comet', refusal: HAND_REFUSAL.none, cost, key, before, after, effect }
}

/* Section 2.2: a window of HAND.shieldBins bins from `fromBin` (the preview's; else the next bin after the lead at the commanded rate). Refused while the slot's live window has more than its last quarter left, and late when the window would start before the bins already folded. A forming world may be shielded: its young bombardment is the point. Key: the window, whether it renews a live one, the scheduled tier 3 and tier 4 hits, and whether water is at stake. */
function shieldOutcome(world: HandWorld, schedule: HandSchedule, fromBin: number | undefined): HandOutcome {
  const refusal = presence('shield', world, true)
  if (refusal !== null) {
    return refuse('shield', world, refusal)
  }
  const { planet } = world
  const s = planet.index
  const before = readingOf(world, world.traits, world.climate)
  const now = Math.max(schedule.bin, Math.floor(schedule.time))
  const start = fromBin ?? now + shieldLead(schedule.rate)
  if (start < schedule.bin) {
    return refuse('shield', world, HAND_REFUSAL.late, before)
  }
  const live = schedule.shields.find((row) => row[0] === s && row[2] > now)
  if (live !== undefined && live[2] - now > HAND.renewShare * (live[2] - live[1])) {
    return refuse('shield', world, HAND_REFUSAL.shieldStrong, before)
  }
  const untilBin = start + HAND.shieldBins
  const hits = scheduledHits(schedule, s, start, untilBin)
  const sterilising = hits.filter((hit) => hit.tier === 4).length
  const boiling = hits.length - sterilising
  const waterAtStake = !isWetNow(planet, world.traits) && RESPONSE[planet.composition].delivers && planet.massEarth >= BARREN_MASS
  const effect: ShieldEffect = { power: 'shield', fromBin: start, untilBin, renew: live !== undefined, hits, boiling, sterilising, waterAtStake }
  const key = head('shield', world, HAND_REFUSAL.none)
  key.push(start, untilBin, live === undefined ? 0 : 1, boiling, sterilising, waterAtStake ? 1 : 0)
  return { power: 'shield', refusal: HAND_REFUSAL.none, cost: HAND.cost.shield, key, before, after: before, effect }
}

/* Section 2.3: one step of the slot's climate nibble, at most HAND.climateSteps from its own climate either way. A step that would change what a living world carries (surface, ice or nothing) is refused: the comet is the hard verb. Key: the step before and after, the mode before and after, the class after and the rung. */
function climateOutcome(world: HandWorld, dir: 1 | -1): HandOutcome {
  const refusal = presence('climate', world, false)
  if (refusal !== null) {
    return refuse('climate', world, refusal)
  }
  const s = world.planet.index
  const before = readingOf(world, world.traits, world.climate)
  const from = climateStep(world.climate, s)
  const to = from + dir
  if (Math.abs(to) > HAND.climateSteps) {
    return refuse('climate', world, HAND_REFUSAL.nudgedTwice, before)
  }
  const climate = withClimateStep(world.climate, s, to)
  const after = readingOf(world, world.traits, climate)
  const rung = rungOf(world.life)
  if (rung > 0 && after.mode !== before.mode) {
    return refuse('climate', world, HAND_REFUSAL.endsLife, before)
  }
  const key = head('climate', world, HAND_REFUSAL.none)
  key.push(from, to, before.mode, after.mode, classCode(after), rung)
  return { power: 'climate', refusal: HAND_REFUSAL.none, cost: HAND.cost.climate, key, before, after, effect: { power: 'climate', from, to, climate } }
}
