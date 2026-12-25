import { STRIP } from '../../config'
import { Flag, Kind } from '../../sim/bodies'
import { wrapDelta } from '../../sim/period'
import { applyHit, BIN_S, effectivePlanet, hazardRow, impactsInBin, scratchImpacts } from '../../systems/bombardment'
import { BARREN_MASS } from '../../systems/constants'
import { habitabilityLight, modeOfState, slotStateOf } from '../../systems/habitability'
import { habitableUntil, isLocked, lifeImpact, lifeWorld, MINDS_RUNG, openLife, stepLadder, type LifeWorld } from '../../systems/life'
import { seedLife } from '../../systems/lifeCarried'
import { hostClimate } from '../../systems/handRows'
import { pairDisplayOf, type PairDisplay } from '../../systems/pairDisplay'
import { starSystemSeed } from '../../systems/seed'
import { specFor } from '../../systems/specMemo'
import { GAME_MASS_PER_SUN } from '../../systems/star'
import type { PlanetSpec, PlanetState, StarLight, SystemSpec } from '../../systems/types'
import { axialTiltRad, generateClimate, generateSurface, MAP_COLS, planetSeed } from '../../surface'
import { BIOME } from '../../surface/biomes'
import { isGreenBiome, LAND_RUNG } from '../../surface/lifeGate'
import { TERRAIN } from '../../surface/terrain'
import type { FrameData } from '../../worker/protocol'
import { lifeRowsOf, type LifeRow } from '../life/frame'
import { MASSIVE_KINDS, SHOWER_RANGE } from '../planetSystems/types'
import { tearingX } from '../planetSystems/strip'
import { CRADLE, CRADLE_STAGE } from './cradle.constants'

/* The pilot's first star: its wet world (to seed), another solid world for the wreck (a dead rocky one while the stage asks it; -1 only when the system has no other), its giant (-1 when it has none), whether it has an asteroid belt, and how far the search had to loosen for it (CRADLE_STAGE). */
export interface Cradle {
  hostId: number
  sysId: number
  wet: number
  dead: number
  giant: number
  belt: boolean
  stage: number
}

interface Host {
  index: number
  id: number
  sysId: number
  spec: SystemSpec
  pair: PairDisplay | null
  light: StarLight
  bornAt: number
  /* A single calm sun-like star. */
  sunlike: boolean
}

/* The massive neighbours that matter: whether one would tear the outermost orbit, whether one stirs a shower, and whether one is close enough to merge or strip. */
function neighbours(frame: FrameData, host: number, outer: number): { tears: boolean; shower: boolean; crowded: boolean } {
  let shower = false
  let crowded = false
  for (let j = 0; j < frame.count; j++) {
    if (j === host || !MASSIVE_KINDS.includes(frame.kind[j])) {
      continue
    }
    const dx = frame.x[j] - frame.x[host]
    const dy = frame.y[j] - frame.y[host]
    const ex = frame.period > 0 ? wrapDelta(dx, frame.period) : dx
    const ey = frame.period > 0 ? wrapDelta(dy, frame.period) : dy
    if (Math.abs(ex) > CRADLE.calmRange || Math.abs(ey) > CRADLE.calmRange) {
      continue
    }
    const d = Math.hypot(ex, ey)
    shower ||= d <= SHOWER_RANGE
    crowded ||= d <= CRADLE.calmRange
    const ratio = Math.min(STRIP.ratioMax, Math.max(STRIP.ratioMin, Math.cbrt(frame.mass[host] / frame.mass[j])))
    if (d <= STRIP.maxRange && STRIP.scale * tearingX(outer) > d * CRADLE.tearMargin * STRIP.k * ratio) {
      return { tears: true, shower, crowded }
    }
  }
  return { tears: false, shower, crowded }
}

const stateOf = (frame: FrameData, host: Host, planet: PlanetSpec, traits: number): PlanetState | null =>
  slotStateOf(planet, host.light, frame.sysMask[host.index], frame.sysCut[host.index], frame.sysForming[host.index], host.pair, traits, hostClimate(frame, host.index))

/* The world as the boots' first sleep leaves it, and whether their people are forecast to rise on it. */
interface Woken {
  hits: number
  traits: number
  state: PlanetState
  people: boolean
}

/* The boots' life on a wet world through the hits already scheduled: null when it would not wake green from the first sleep. The sim draws again with counters the frame does not carry, so this is a forecast. */
function forecast(frame: FrameData, seed: number, host: Host, planet: PlanetSpec, rung: number, shower: boolean): Woken | null {
  const from = frame.time
  const greenBy = from + CRADLE.sleep * CRADLE.greenBy
  const wakeAt = from + CRADLE.sleep
  const until = from + CRADLE.peopleWithin
  const row = hazardRow(seed, host.sysId)
  const state = stateOf(frame, host, planet, frame.sysTraits[host.index])
  const world: LifeWorld = lifeWorld(row, planet, host.bornAt, state !== null && isLocked(state))
  let entry = seedLife({ ...openLife(planet.index, 1, from), rung })
  if (entry === null) {
    return null
  }
  const out = scratchImpacts()
  let traits = frame.sysTraits[host.index]
  let at = from
  let hits = 0
  let woken: Omit<Woken, 'people'> | null = null
  const wake = (): Omit<Woken, 'people'> | null => {
    const after = stateOf(frame, host, planet, traits)
    return after !== null && modeOfState(after) === 1 && stepLadder(entry!, world, at, Math.max(at, greenBy)).rung >= LAND_RUNG ? { hits, traits, state: after } : null
  }
  for (let bin = Math.floor(from / BIN_S); bin < Math.floor(until / BIN_S); bin++) {
    const time = (bin + 1) * BIN_S
    if (woken === null && time > wakeAt && (woken = wake()) === null) {
      return null
    }
    const count = impactsInBin(row, bin, host.bornAt, shower, out)
    for (let k = 0; k < count; k++) {
      if (out[k].slot !== planet.index) {
        continue
      }
      if (woken === null && (out[k].tier === 4 || (out[k].tier === 3 && time > greenBy))) {
        return null
      }
      traits = applyHit(traits, planet, out[k].tier, out[k].uWater, out[k].uBare)
      entry = lifeImpact(stepLadder(entry, world, at, time), world, out[k].tier, bin)
      at = time
      hits++
    }
  }
  woken ??= wake()
  if (woken === null) {
    return null
  }
  const last = stateOf(frame, host, planet, traits)
  return { ...woken, people: last !== null && modeOfState(last) === 1 && stepLadder(entry, world, at, Math.max(at, until)).rung >= MINDS_RUNG }
}

/* Whether the light leaves the world a surface world until a people would have risen. */
function lasts(frame: FrameData, host: Host, planet: PlanetSpec, traits: number): boolean {
  const ageing = { mass: frame.mass[host.index], pair: host.pair, kind: frame.kind[host.index], ageSeconds: frame.age[host.index] }
  const facts = { mask: frame.sysMask[host.index], cut: frame.sysCut[host.index], forming: frame.sysForming[host.index], traits, climate: hostClimate(frame, host.index) }
  return habitableUntil(planet, ageing, 1, facts, CRADLE.peopleWithin) >= CRADLE.peopleWithin
}

/* How much of the world's map would be green, by the same map the page paints: a snowball takes the boots without showing it. */
function greenShare(seed: number, host: Host, planet: PlanetSpec, made: Woken): number {
  const worn = effectivePlanet(planet, made.traits, 0)
  const surface = generateSurface(worn, made.state.cls, planetSeed(starSystemSeed(seed, host.sysId), planet.index))
  const { biome } = generateClimate(surface, worn, made.state.tempK, 0, axialTiltRad(surface.seed))
  return biome.reduce((sum, code) => sum + (isGreenBiome(code) ? 1 : 0), 0) / biome.length
}

/* Whether there is a sea to step into now: open water, not under ice, with open land beside it, by the same map the page paints. */
export function wades(seed: number, sysId: number, planet: PlanetSpec, state: Pick<PlanetState, 'cls' | 'tempK'>, traits: number): boolean {
  const worn = effectivePlanet(planet, traits, 0)
  const surface = generateSurface(worn, state.cls, planetSeed(starSystemSeed(seed, sysId), planet.index))
  const { biome } = generateClimate(surface, worn, state.tempK, 0, axialTiltRad(surface.seed))
  const { terrain } = surface
  const iced = (k: number): boolean => biome[k] === BIOME.seaIce || biome[k] === BIOME.iceSheet
  const water = (k: number): boolean => terrain[k] === TERRAIN.deepWater || terrain[k] === TERRAIN.shallowWater
  let open = 0
  let shore = 0
  for (let k = 0; k < terrain.length; k++) {
    if (iced(k)) {
      continue
    }
    if (water(k)) {
      open++
      continue
    }
    const row = k - (k % MAP_COLS)
    const beside = [row + ((k + 1) % MAP_COLS), row + ((k + MAP_COLS - 1) % MAP_COLS), k - MAP_COLS, k + MAP_COLS]
    shore += beside.some((n) => n >= 0 && n < terrain.length && water(n) && !iced(n)) ? 1 : 0
  }
  return open >= CRADLE.minOpen * terrain.length && shore >= CRADLE.minShore
}

interface Wet {
  slot: number
  hits: number
  green: number
  stage: number
}

/* The host's best world for the boots that the allowed stage takes: the least loosening, then the greenest. */
function wetWorld(frame: FrameData, seed: number, host: Host, life: readonly LifeRow[], allowed: number): Wet | null {
  const outer = host.spec.planets.reduce((far, planet) => Math.max(far, planet.x), 0)
  const near = neighbours(frame, host.index, outer)
  if (near.tears) {
    return null
  }
  let best: Wet | null = null
  for (const planet of host.spec.planets) {
    const state = stateOf(frame, host, planet, frame.sysTraits[host.index])
    if (planet.composition !== 'rocky' || planet.massEarth < BARREN_MASS || state === null || modeOfState(state) !== 1) {
      continue
    }
    const rung = life.find((row) => row.hostId === host.id && row.slot === planet.index)?.rung ?? 0
    const made = rung >= LAND_RUNG ? null : forecast(frame, seed, host, planet, rung, near.shower)
    if (made === null) {
      continue
    }
    const assured = !near.crowded && made.people && lasts(frame, host, planet, made.traits)
    if (!assured && allowed < CRADLE_STAGE.anyFuture) {
      continue
    }
    const green = greenShare(seed, host, planet, made)
    const sea = wades(seed, host.sysId, planet, state, frame.sysTraits[host.index])
    const stage = Math.max(assured ? CRADLE_STAGE.all : CRADLE_STAGE.anyFuture, green >= CRADLE.minGreen ? CRADLE_STAGE.all : CRADLE_STAGE.anyGreen, sea ? CRADLE_STAGE.all : CRADLE_STAGE.anySea)
    if (stage <= allowed && (best === null || stage < best.stage || (stage === best.stage && green > best.green))) {
      best = { slot: planet.index, hits: made.hits, green, stage }
    }
  }
  return best
}

const DEAD_CLASSES: readonly PlanetState['cls'][] = ['barren', 'desert']

/* The wreck's world and the giant. A dead rocky world is the wreck's first choice, then any other rocky one, then any other icy one. */
function othersOf(frame: FrameData, host: Host, wet: number): { dead: number; giant: number; truly: boolean } {
  let dead = -1
  let rock = -1
  let ice = -1
  let giant = -1
  for (const planet of host.spec.planets) {
    const state = planet.index === wet ? null : stateOf(frame, host, planet, frame.sysTraits[host.index])
    if (state === null) {
      continue
    }
    if (planet.composition === 'gasGiant' || planet.composition === 'iceGiant') {
      giant = giant < 0 ? planet.index : giant
    } else if (planet.composition === 'rocky' && DEAD_CLASSES.includes(state.cls)) {
      dead = dead < 0 ? planet.index : dead
    } else if (planet.composition === 'rocky') {
      rock = rock < 0 ? planet.index : rock
    } else {
      ice = ice < 0 ? planet.index : ice
    }
  }
  return { dead: dead >= 0 ? dead : rock >= 0 ? rock : ice, giant, truly: dead >= 0 }
}

function hostAt(frame: FrameData, seed: number, i: number): Host | null {
  const sysId = frame.sysId[i]
  if (frame.kind[i] !== Kind.Star || (frame.flags[i] & Flag.Giant) !== 0 || sysId < 0) {
    return null
  }
  const pair = frame.pairStage[i] === 0 ? null : pairDisplayOf(seed, frame.id[i], frame.pairStage[i], frame.pairMassA[i], frame.pairMassB[i], frame.pairSep[i])
  const bornAt = frame.sysBornAt[i] >= 0 ? frame.sysBornAt[i] : frame.time - frame.age[i]
  const sunlike = pair === null && frame.mass[i] >= CRADLE.minMass && frame.mass[i] <= CRADLE.maxMass
  return { index: i, id: frame.id[i], sysId, spec: specFor(seed, sysId), pair, light: habitabilityLight(frame.mass[i], pair), bornAt, sunlike }
}

interface Ranked {
  cradle: Cradle
  rank: readonly number[]
}

const before = (a: readonly number[], b: readonly number[]): boolean => {
  const k = a.findIndex((value, j) => value !== b[j])
  return k >= 0 && a[k] < b[k]
}

function rankOf(frame: FrameData, seed: number, host: Host, life: readonly LifeRow[], allowed: number): Ranked | null {
  const wet = wetWorld(frame, seed, host, life, allowed)
  if (wet === null) {
    return null
  }
  const { dead, giant, truly } = othersOf(frame, host, wet.slot)
  const belt = host.spec.belts.some((candidate) => candidate.kind === 'asteroid')
  const lacks = [belt ? CRADLE_STAGE.all : CRADLE_STAGE.noBelt, giant >= 0 ? CRADLE_STAGE.all : CRADLE_STAGE.noGiant, truly ? CRADLE_STAGE.all : CRADLE_STAGE.anyRock, host.sunlike ? CRADLE_STAGE.all : CRADLE_STAGE.anyStar]
  const stage = Math.max(wet.stage, ...lacks)
  if (stage > allowed) {
    return null
  }
  const rank = [stage, dead < 0 ? 1 : 0, wet.hits, -Math.round(wet.green / CRADLE.greenStep), belt ? 0 : 1, Math.abs(frame.mass[host.index] - GAME_MASS_PER_SUN), host.sysId]
  return { cradle: { hostId: host.id, sysId: host.sysId, wet: wet.slot, dead, giant, belt, stage }, rank }
}

/* The best first star in this frame that needs no more loosening than `allowed`, or null. Always: a star that is not a giant, no neighbour that would tear it, and a rocky surface world the boots are forecast to turn green within the first sleep. Pure: the same frame, seed and stage give the same star. */
export function findCradle(frame: FrameData, seed: number, allowed: number = CRADLE_STAGE.anySea): Cradle | null {
  const life = lifeRowsOf(frame.lifeRows)
  let best: Ranked | null = null
  for (let i = 0; i < frame.count; i++) {
    const host = hostAt(frame, seed, i)
    if (host === null || (!host.sunlike && allowed < CRADLE_STAGE.anyStar)) {
      continue
    }
    const made = rankOf(frame, seed, host, life, allowed)
    if (made !== null && (best === null || before(made.rank, best.rank))) {
      best = made
    }
  }
  return best?.cradle ?? null
}

/* Any rocky world at all, the mildest surface world first: it may be a dead one that nothing will grow on. */
function rockyOf(frame: FrameData, host: Host): Ranked | null {
  const rocks = host.spec.planets.flatMap((planet) => {
    const state = planet.composition === 'rocky' ? stateOf(frame, host, planet, frame.sysTraits[host.index]) : null
    return state === null ? [] : [{ slot: planet.index, rank: [modeOfState(state) === 1 ? 0 : 1, planet.massEarth >= BARREN_MASS ? 0 : 1, Math.abs(state.tempK - CRADLE.mildK)] }]
  })
  const best = rocks.sort((a, b) => (before(a.rank, b.rank) ? -1 : 1))[0]
  if (best === undefined) {
    return null
  }
  const { dead, giant } = othersOf(frame, host, best.slot)
  const belt = host.spec.belts.some((candidate) => candidate.kind === 'asteroid')
  const outer = host.spec.planets.reduce((far, planet) => Math.max(far, planet.x), 0)
  const torn = neighbours(frame, host.index, outer).tears
  const rank = [torn ? 1 : 0, ...best.rank.slice(0, 2), giant >= 0 ? 0 : 1, belt ? 0 : 1, host.sunlike ? 0 : 1, Math.abs(frame.mass[host.index] - GAME_MASS_PER_SUN), host.sysId]
  return { cradle: { hostId: host.id, sysId: host.sysId, wet: best.slot, dead, giant, belt, stage: CRADLE_STAGE.anyWorld }, rank }
}

function findRocky(frame: FrameData, seed: number): Cradle | null {
  let best: Ranked | null = null
  for (let i = 0; i < frame.count; i++) {
    const host = hostAt(frame, seed, i)
    const made = host === null ? null : rockyOf(frame, host)
    if (made !== null && (best === null || before(made.rank, best.rank))) {
      best = made
    }
  }
  return best?.cradle ?? null
}

/* One look for one who cannot wait: from `CRADLE.earlyFrom` on, the best star with any rocky world, a proper cradle where there is one already. */
export function earlySearch(frame: FrameData, seed: number): { cradle: Cradle | null; next: number } {
  const past = frame.worldYear - CRADLE.earlyFrom
  if (past < 0) {
    return { cradle: null, next: CRADLE.earlyFrom }
  }
  const cradle = findCradle(frame, seed) ?? findRocky(frame, seed)
  return { cradle, next: CRADLE.earlyFrom + (Math.floor(past / CRADLE.searchEvery) + 1) * CRADLE.searchEvery }
}

/* One look of the run-up: the cradle the universe's age allows by now, or null with the year to run to before looking again. CRADLE.stageAfter says from when one more thing may be missing. A page that runs to `next` exactly finds the same star every time. */
export function cradleSearch(frame: FrameData, seed: number): { cradle: Cradle | null; next: number } {
  const past = frame.worldYear - CRADLE.searchFrom
  if (past < 0) {
    return { cradle: null, next: CRADLE.searchFrom }
  }
  const allowed = CRADLE.stageAfter.filter((after) => past >= after).length - 1
  return { cradle: findCradle(frame, seed, allowed), next: CRADLE.searchFrom + (Math.floor(past / CRADLE.searchEvery) + 1) * CRADLE.searchEvery }
}
