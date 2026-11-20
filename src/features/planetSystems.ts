import { ROGUE, STRIP } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { InteractionHandler } from '../engine/interactions'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Flag, Kind, type Bodies } from '../sim/bodies'
import { hash32, Rng } from '../sim/rng'
import { engulfX } from '../systems/engulf'
import { displayOffset, displayRadius } from '../systems/display'
import { systemOfStar } from '../systems/seed'
import type { PlanetSpec } from '../systems/types'
import { bodyRoom } from './dustCap'
import { CellGrid } from '../sim/neighbors'

export type StripCause = 'pass' | 'supernova' | 'merger' | 'swallowed'

declare module '../engine/events' {
  interface EventMap {
    planetStripped: { sysId: number; index: number; cause: StripCause; rogueId: number | null; x: number; y: number }
    rogueAbsorbed: { rogueId: number; byId: number; x: number; y: number }
  }
}

export const SYSTEM_COMPONENT = 'planetSystems'
export const NO_ROGUE = 255
const STATE_KEY = 'planetSystems'
const RNG_SALT = 0x51a7e5
const MASSIVE_KINDS: readonly number[] = [Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole]
const HOST_KINDS: readonly number[] = [Kind.Star, Kind.WhiteDwarf]

export interface SystemRecord {
  sysId: number
  mask: number
  cut: number
  rogueIdx: number
  guard?: number
  hidden?: number
  scorchedAt?: number
}

export interface ReleaseOptions {
  guard?: number
  unbindMass?: number
}

export interface PlanetLedger {
  stripped: Record<StripCause, number>
  destroyed: number
  engulfed: number
  rogueSpawned: number
  rogueAbsorbed: number
  capHits: number
  rng: number
}

interface Source {
  x: number
  y: number
  vx: number
  vy: number
  mass: number
}

export interface HostState extends Source {
  id: number
  kind: number
  record: SystemRecord | undefined
}

function ledgerOf(region: Region): PlanetLedger {
  return region.state<PlanetLedger>(STATE_KEY, () => ({
    stripped: { pass: 0, supernova: 0, merger: 0, swallowed: 0 },
    destroyed: 0,
    engulfed: 0,
    rogueSpawned: 0,
    rogueAbsorbed: 0,
    capHits: 0,
    rng: hash32(region.seed, RNG_SALT),
  }))
}

function active(region: Region): boolean {
  return region.hasComponent(SYSTEM_COMPONENT)
}

export function recordOf(region: Region, id: number): SystemRecord | undefined {
  if (!active(region)) {
    return undefined
  }
  return region.component<SystemRecord>(SYSTEM_COMPONENT).get(id)
}

function setRecord(region: Region, id: number, record: SystemRecord): void {
  if (active(region)) {
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, record)
  }
}

function draw(region: Region): number {
  const ledger = ledgerOf(region)
  const rng = new Rng(ledger.rng)
  const u = rng.next()
  ledger.rng = rng.getState()
  return u
}

function isRogue(bodies: Bodies, index: number): boolean {
  return (bodies.flags[index] & Flag.Rogue) !== 0
}

function rogueCount(region: Region): number {
  const { bodies } = region
  let n = 0
  for (let i = 0; i < bodies.count; i++) {
    if (isRogue(bodies, i)) {
      n++
    }
  }
  return n
}

export function captureHost(region: Region, index: number): HostState {
  const { bodies } = region
  const id = bodies.id[index]
  return {
    id,
    kind: bodies.kind[index],
    x: bodies.x[index],
    y: bodies.y[index],
    vx: bodies.vx[index],
    vy: bodies.vy[index],
    mass: bodies.mass[index],
    record: recordOf(region, id),
  }
}

function planetsOf(region: Region, record: SystemRecord): PlanetSpec[] {
  const planets = systemOfStar(region.seed, record.sysId).planets
  const hidden = record.hidden ?? 0
  if (hidden === 0) {
    return planets
  }
  return planets.filter((planet) => ((hidden >>> planet.index) & 1) === 0)
}

export function hideOrbits(region: Region, id: number, hidden: number): void {
  const record = recordOf(region, id)
  if (record !== undefined && hidden !== 0) {
    setRecord(region, id, { ...record, hidden: (record.hidden ?? 0) | hidden, mask: (record.mask | hidden) >>> 0 })
  }
}

export function markScorched(region: Region, id: number, time: number): void {
  const record = recordOf(region, id)
  if (record !== undefined) {
    setRecord(region, id, { ...record, scorchedAt: time })
  }
}

export function retireSystem(region: Region, id: number): void {
  const record = recordOf(region, id)
  if (record !== undefined) {
    setRecord(region, id, { ...record, mask: 0xffffffff })
  }
}

function isLost(record: SystemRecord, planet: PlanetSpec): boolean {
  return (record.mask & (1 << planet.index)) !== 0 || planet.x < record.cut
}

function spawnRogue(region: Region, sysId: number, planet: PlanetSpec, source: Source, passer: Source | null, options: ReleaseOptions): number | null {
  const ledger = ledgerOf(region)
  const { bodies } = region
  if (rogueCount(region) >= ROGUE.maxActive || bodyRoom(region) <= 0) {
    ledger.capHits++
    return null
  }
  const offset = displayOffset(planet.x, planet.e, planet.omega, planet.m0, planet.period, region.epochTime())
  let ux = 0
  let uy = 0
  if (passer !== null && (source.x !== passer.x || source.y !== passer.y)) {
    const dx = source.x - passer.x
    const dy = source.y - passer.y
    const len = Math.hypot(dx, dy)
    ux = dx / len
    uy = dy / len
  } else {
    const len = Math.hypot(offset.dx, offset.dy)
    if (len > 0) {
      ux = offset.dx / len
      uy = offset.dy / len
    } else {
      const theta = 2 * Math.PI * draw(region)
      ux = Math.cos(theta)
      uy = Math.sin(theta)
    }
  }
  const jitter = ROGUE.angleJitter * (2 * draw(region) - 1)
  const cos = Math.cos(jitter)
  const sin = Math.sin(jitter)
  const dirX = ux * cos - uy * sin
  const dirY = ux * sin + uy * cos
  let speed = ROGUE.kick * Math.sqrt((region.config.G * source.mass) / displayRadius(planet.x))
  if (options.unbindMass !== undefined) {
    const r = Math.hypot(offset.dx, offset.dy) || displayRadius(planet.x)
    speed = Math.max(speed, ROGUE.unbindFactor * Math.sqrt((2 * region.config.G * options.unbindMass) / r))
  }
  const id = region.addBody({
    kind: Kind.Planet,
    x: source.x + offset.dx,
    y: source.y + offset.dy,
    vx: source.vx + speed * dirX,
    vy: source.vy + speed * dirY,
    mass: ROGUE.mass,
    radius: ROGUE.radius,
    flags: Flag.Rogue,
  })
  bodies.seed[bodies.indexOf(id)] = hash32(region.seed, id)
  setRecord(region, id, { sysId, mask: 0, cut: 0, rogueIdx: planet.index, ...(options.guard === undefined ? {} : { guard: options.guard }) })
  ledger.rogueSpawned++
  return id
}

function release(
  region: Region,
  sysId: number,
  planet: PlanetSpec,
  source: Source,
  cause: StripCause,
  passer: Source | null,
  chance: number,
  options: ReleaseOptions = {},
): void {
  const ledger = ledgerOf(region)
  ledger.stripped[cause]++
  const becomes = chance >= 1 || draw(region) < chance
  const rogueId = becomes ? spawnRogue(region, sysId, planet, source, passer, options) : null
  if (rogueId === null) {
    ledger.destroyed++
  }
  region.events.emit('planetStripped', { sysId, index: planet.index, cause, rogueId, x: source.x, y: source.y })
}

function releaseAll(region: Region, host: HostState, cause: StripCause, chance: number, passer: Source | null, options: ReleaseOptions = {}): void {
  const { record } = host
  if (record === undefined) {
    return
  }
  for (const planet of planetsOf(region, record)) {
    if (!isLost(record, planet)) {
      release(region, record.sysId, planet, host, cause, passer, chance, options)
    }
  }
}

export function noteStarBorn(region: Region, id: number): void {
  setRecord(region, id, { sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE })
}

export function noteStarStarMerger(
  region: Region,
  heavy: HostState,
  light: HostState,
  remnantId: number | null,
  remnantKind: number,
): void {
  if (!active(region)) {
    return
  }
  const starRemnant = remnantId !== null && remnantKind === Kind.Star
  if (starRemnant && heavy.record !== undefined) {
    setRecord(region, remnantId, { ...heavy.record, rogueIdx: NO_ROGUE })
  }
  const guard = remnantId ?? undefined
  releaseAll(region, light, 'merger', ROGUE.mergerChance, heavy, { guard })
  if (!starRemnant) {
    releaseAll(region, heavy, 'merger', ROGUE.mergerChance, light, { guard })
  }
}

export function noteStarDeath(region: Region, host: HostState, remnantId: number, remnantKind: number): void {
  if (!active(region) || host.record === undefined) {
    return
  }
  const { record } = host
  if (remnantKind !== Kind.WhiteDwarf) {
    const remnantMass = region.bodies.mass[region.bodies.indexOf(remnantId)]
    releaseAll(region, host, 'supernova', ROGUE.supernovaChance, null, { guard: remnantId, unbindMass: remnantMass })
    return
  }
  const cut = Math.max(record.cut, engulfX(host.mass))
  const ledger = ledgerOf(region)
  ledger.engulfed += planetsOf(region, record).filter(
    (planet) => planet.x >= record.cut && planet.x < cut && (record.mask & (1 << planet.index)) === 0,
  ).length
  setRecord(region, remnantId, { ...record, cut })
}

export function noteAbsorption(region: Region, keep: number, victim: number): void {
  if (!active(region)) {
    return
  }
  const { bodies } = region
  if (isRogue(bodies, victim)) {
    ledgerOf(region).rogueAbsorbed++
    region.events.emit('rogueAbsorbed', { rogueId: bodies.id[victim], byId: bodies.id[keep], x: bodies.x[victim], y: bodies.y[victim] })
    return
  }
  if (!HOST_KINDS.includes(bodies.kind[victim])) {
    return
  }
  const host = captureHost(region, victim)
  if (bodies.kind[keep] === Kind.BlackHole) {
    releaseAll(region, host, 'swallowed', ROGUE.swallowChance, null, { guard: bodies.id[keep] })
  } else {
    releaseAll(region, host, 'merger', ROGUE.mergerChance, null, { guard: bodies.id[keep] })
  }
}

export function passRogues(inner: InteractionHandler): InteractionHandler {
  return (region, i, j) => {
    const { bodies } = region
    if (isRogue(bodies, i) || isRogue(bodies, j)) {
      return
    }
    inner(region, i, j)
  }
}

function inOwnWindow(region: Region, keep: number, victim: number): boolean {
  const { bodies } = region
  const record = recordOf(region, bodies.id[victim])
  const keepId = bodies.id[keep]
  return bodies.age[victim] < ROGUE.selfCaptureWindow && record !== undefined && (record.sysId === keepId || record.guard === keepId)
}

export function guardRogues(inner: InteractionHandler): InteractionHandler {
  return (region, keep, victim) => {
    if (isRogue(region.bodies, victim) && inOwnWindow(region, keep, victim)) {
      return
    }
    inner(region, keep, victim)
  }
}

export function captureRogues(inner: InteractionHandler): InteractionHandler {
  return (region, keep, victim) => {
    const { bodies } = region
    if (isRogue(bodies, victim)) {
      if (inOwnWindow(region, keep, victim)) {
        return
      }
      const dist = Math.hypot(bodies.x[victim] - bodies.x[keep], bodies.y[victim] - bodies.y[keep])
      if (dist > ROGUE.hostCapture * bodies.radius[keep]) {
        return
      }
    }
    inner(region, keep, victim)
  }
}

const PLANET_X_MAX = 0.25 * Math.pow(2.2, 7)

export function stripReach(): number {
  return Math.min(STRIP.maxRange, (STRIP.scale * PLANET_X_MAX) / (STRIP.k * STRIP.ratioMin))
}

function passerCutoff(region: Region, host: number, passer: number, distance: number): number {
  const { bodies } = region
  const ratio = Math.min(STRIP.ratioMax, Math.max(STRIP.ratioMin, Math.cbrt(bodies.mass[host] / bodies.mass[passer])))
  return distance * STRIP.k * ratio
}

let stripScratch = new Int32Array(64)

const stripSystem: System = {
  id: 'planetSystems.strip',
  phase: 'post',
  order: 27,
  rateHz: STRIP.rateHz,
  update(region: Region): void {
    if (!active(region)) {
      return
    }
    const { bodies } = region
    const reach = stripReach()
    const reachClear = reach * reach * (1 + 1e-9)
    const hostIds: number[] = []
    const cells = new CellGrid(bodies, (i) => MASSIVE_KINDS.includes(bodies.kind[i]), reach)
    for (let i = 0; i < bodies.count; i++) {
      if (HOST_KINDS.includes(bodies.kind[i]) && recordOf(region, bodies.id[i]) !== undefined) {
        hostIds.push(bodies.id[i])
      }
    }
    for (const hostId of hostIds) {
      const h = bodies.indexOf(hostId)
      const record = recordOf(region, hostId)
      if (h < 0 || record === undefined) {
        continue
      }
      let cutoff = Infinity
      let passer = -1
      const cx = cells.colOf(bodies.x[h])
      const cy = cells.rowOf(bodies.y[h])
      let count = 0
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const c = cells.cellAt(cx + dx, cy + dy)
          if (c < 0) {
            continue
          }
          for (let p = cells.starts[c]; p < cells.starts[c + 1]; p++) {
            if (count === stripScratch.length) {
              const grown = new Int32Array(count * 2)
              grown.set(stripScratch)
              stripScratch = grown
            }
            stripScratch[count++] = cells.members[p]
          }
        }
      }
      const candidates = stripScratch.subarray(0, count).sort()
      for (let q = 0; q < count; q++) {
        const j = candidates[q]
        if (j === h) {
          continue
        }
        const ex = bodies.x[j] - bodies.x[h]
        const ey = bodies.y[j] - bodies.y[h]
        if (ex * ex + ey * ey > reachClear) {
          continue
        }
        const d = Math.hypot(ex, ey)
        if (d > reach) {
          continue
        }
        const c = passerCutoff(region, h, j, d)
        if (c < cutoff) {
          cutoff = c
          passer = j
        }
      }
      if (passer < 0) {
        continue
      }
      const host = captureHost(region, h)
      const passerState: Source = {
        x: bodies.x[passer],
        y: bodies.y[passer],
        vx: bodies.vx[passer],
        vy: bodies.vy[passer],
        mass: bodies.mass[passer],
      }
      for (const planet of planetsOf(region, record)) {
        if (isLost(record, planet) || STRIP.scale * planet.x <= cutoff) {
          continue
        }
        record.mask = (record.mask | (1 << planet.index)) >>> 0
        setRecord(region, hostId, record)
        release(region, record.sysId, planet, host, 'pass', passerState, 1)
      }
    }
  },
}

export interface RetentionReport {
  stars: number
  median: number
}

export function planetRetention(region: Region, minAge: number): RetentionReport {
  if (!active(region)) {
    return { stars: 0, median: NaN }
  }
  const { bodies } = region
  const fractions: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star || bodies.age[i] <= minAge) {
      continue
    }
    const record = recordOf(region, bodies.id[i])
    if (record === undefined) {
      continue
    }
    const planets = planetsOf(region, record)
    if (planets.length === 0) {
      continue
    }
    fractions.push(planets.filter((planet) => !isLost(record, planet)).length / planets.length)
  }
  fractions.sort((a, b) => a - b)
  const mid = fractions.length >> 1
  const median =
    fractions.length === 0 ? NaN : fractions.length % 2 === 1 ? fractions[mid] : (fractions[mid - 1] + fractions[mid]) / 2
  return { stars: fractions.length, median }
}

export interface PlanetCounts {
  stripped: Record<StripCause, number>
  destroyed: number
  engulfed: number
  rogueSpawned: number
  rogueAbsorbed: number
  capHits: number
  active: number
}

export function planetLedger(region: Region): PlanetCounts | null {
  if (!active(region)) {
    return null
  }
  const ledger = ledgerOf(region)
  return {
    stripped: { ...ledger.stripped },
    destroyed: ledger.destroyed,
    engulfed: ledger.engulfed,
    rogueSpawned: ledger.rogueSpawned,
    rogueAbsorbed: ledger.rogueAbsorbed,
    capHits: ledger.capHits,
    active: rogueCount(region),
  }
}

export const planetSystemsFeature: Feature = defineFeature({
  id: 'planetSystems',
  components: [SYSTEM_COMPONENT],
  systems: [stripSystem],
  init(region: Region): void {
    ledgerOf(region)
    region.events.on('starBorn', (event) => {
      noteStarBorn(region, event.id)
    })
  },
})
