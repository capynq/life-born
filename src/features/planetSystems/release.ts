import { ROGUE } from '../../config'
import type { Region } from '../../engine/region'
import { Flag, Kind } from '../../sim/bodies'
import { hash32 } from '../../sim/rng'
import { displayOffset, displayRadius } from '../../systems/display'
import type { PlanetSpec } from '../../systems/types'
import { bodyRoom } from '../dustCap'
import { isForming } from './forming'
import { draw, isLost, ledgerOf, planetsOf, rogueCount, setRecord } from './record'
import type { HostState, ReleaseOptions, Source, RogueOrigin, StripCause, SystemRecord } from './types'

/* What a released planet takes with it from the record of its system. */
export function inherited(record: SystemRecord, originMass: number): RogueOrigin {
  return { originMass, ...(record.ceiling === undefined ? {} : { ceiling: record.ceiling }), ...(record.bornAt === undefined ? {} : { originBornAt: record.bornAt }) }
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
  setRecord(region, id, { sysId, mask: 0, cut: 0, rogueIdx: planet.index, ...options.origin, ...(options.guard === undefined ? {} : { guard: options.guard }) })
  ledger.rogueSpawned++
  return id
}

export function release(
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

export function releaseAll(region: Region, host: HostState, cause: StripCause, chance: number, passer: Source | null, options: ReleaseOptions = {}): void {
  const { record } = host
  if (record === undefined) {
    return
  }
  for (const planet of planetsOf(region, record)) {
    if (!isLost(record, planet) && !isForming(region, record, planet)) {
      release(region, record.sysId, planet, host, cause, passer, chance, { ...options, origin: inherited(record, host.originMass) })
    }
  }
}
