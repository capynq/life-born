import { SMBH } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind } from '../sim/bodies'
import { capActive, capState, capTargetOf, jetState, SMBH_FEATURE_ID, ventSystem, type CapState } from './blackHoleJets'
import { frictionKick, frictionRate, haloRecords } from './halos/model'

export const VENT_COUNTER = 'ventedToVoid'

export const HOLE_STATE = {
  none: 0,
  belowTarget: 1,
  atCap: 2,
  nonCentral: 3,
} as const

const FRICTION_HZ = 10

export interface VentStall {
  holeId: number
  excess: number
  since: number
}

export interface VentLedger {
  ventedToVoid: number
  stalls: VentStall[]
}

export interface HoleSpot {
  id: number
  mass: number
  distance: number
}

export interface HolesMerged {
  keepId: number
  lostId: number
  x: number
  y: number
  massKeep: number
  massLost: number
  central: boolean
}

export interface HaloEncounter {
  aUid: number
  bUid: number
  x: number
  y: number
}

export interface HalosMerged {
  keepUid: number
  lostUid: number
  massKeep: number
  massLost: number
}

export function targetFor(hostMass: number): number {
  return Math.max(SMBH.floorMass, SMBH.share * hostMass)
}

export function isCentral(hole: HoleSpot, rt: number, holes: readonly HoleSpot[]): boolean {
  const radius = SMBH.centralFraction * rt
  if (hole.distance > radius) {
    return false
  }
  for (const other of holes) {
    if (other.id === hole.id || other.distance > radius) {
      continue
    }
    if (other.mass > hole.mass || (other.mass === hole.mass && other.id < hole.id)) {
      return false
    }
  }
  return true
}

function holeIndices(region: Region): number[] {
  const { bodies } = region
  const out: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.BlackHole) {
      out.push(i)
    }
  }
  return out
}

function spotsAround(region: Region, holes: readonly number[], x: number, y: number): HoleSpot[] {
  const { bodies } = region
  return holes.map((i) => ({ id: bodies.id[i], mass: bodies.mass[i], distance: Math.hypot(bodies.x[i] - x, bodies.y[i] - y) }))
}

function hostMassWithin(region: Region, x: number, y: number, radius: number): number {
  const { bodies } = region
  let total = 0
  for (let i = 0; i < bodies.count; i++) {
    const kind = bodies.kind[i]
    if (kind !== Kind.Star && kind !== Kind.WhiteDwarf && kind !== Kind.NeutronStar) {
      continue
    }
    if (Math.hypot(bodies.x[i] - x, bodies.y[i] - y) <= radius) {
      total += bodies.mass[i]
    }
  }
  return total
}

function runCensus(region: Region): void {
  const { bodies } = region
  const holes = holeIndices(region)
  const targets: Record<number, number> = {}
  const central: Record<number, boolean> = {}
  const claimed = new Set<number>()

  const settle = (id: number, isCentralHole: boolean, hostMass: number): void => {
    central[id] = isCentralHole
    targets[id] = isCentralHole ? targetFor(hostMass) : SMBH.floorMass
  }

  for (const record of haloRecords(region)) {
    const anchor = bodies.indexOf(record.anchorId)
    if (anchor < 0) {
      continue
    }
    const cx = bodies.x[anchor]
    const cy = bodies.y[anchor]
    const spots = spotsAround(region, holes, cx, cy)
    if (!spots.some((spot) => spot.distance <= record.r_t && !claimed.has(spot.id))) {
      continue
    }
    const host = hostMassWithin(region, cx, cy, record.r_t)
    for (const spot of spots) {
      if (claimed.has(spot.id) || spot.distance > record.r_t) {
        continue
      }
      claimed.add(spot.id)
      settle(spot.id, isCentral(spot, record.r_t, spots), host)
    }
  }

  for (let k = 0; k < holes.length; k++) {
    const index = holes[k]
    const id = bodies.id[index]
    if (claimed.has(id)) {
      continue
    }
    const spots = spotsAround(region, holes, bodies.x[index], bodies.y[index])
    const host = hostMassWithin(region, bodies.x[index], bodies.y[index], SMBH.hostRadius)
    settle(id, isCentral(spots[k], SMBH.hostRadius, spots), host)
  }

  const owed = jetState(region).owed
  for (const index of holes) {
    const id = bodies.id[index]
    const surplus = bodies.mass[index] - (owed[id] ?? 0) - targets[id]
    if (surplus > 0) {
      owed[id] = (owed[id] ?? 0) + surplus
    }
  }

  const state = capState(region)
  state.targets = targets
  state.central = central
}

export function fillHoleStates(region: Region, out: Uint8Array): void {
  if (!capActive(region)) {
    return
  }
  const { bodies } = region
  const state: CapState = capState(region)
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.BlackHole) {
      continue
    }
    const id = bodies.id[i]
    if (state.central[id] !== true) {
      out[i] = HOLE_STATE.nonCentral
    } else {
      out[i] = bodies.mass[i] >= capTargetOf(region, id) ? HOLE_STATE.atCap : HOLE_STATE.belowTarget
    }
  }
}

export function noteHoleMerge(region: Region, keep: number, victim: number): void {
  if (!capActive(region)) {
    return
  }
  const { bodies } = region
  const keepId = bodies.id[keep]
  region.events.emit('holesMerged', {
    keepId,
    lostId: bodies.id[victim],
    x: bodies.x[keep],
    y: bodies.y[keep],
    massKeep: bodies.mass[keep],
    massLost: bodies.mass[victim],
    central: capState(region).central[keepId] === true,
  })
}

const censusSystem: System = {
  id: 'smbh.census',
  phase: 'post',
  order: 40,
  get rateHz(): number {
    return SMBH.censusHz
  },
  update(region: Region): void {
    runCensus(region)
  },
}

const kickScratch = new Float64Array(2)

const frictionSystem: System = {
  id: 'smbh.friction',
  phase: 'post',
  order: 36,
  rateHz: FRICTION_HZ,
  update(region: Region, dt: number): void {
    if (!(SMBH.friction > 0)) {
      return
    }
    const records = haloRecords(region)
    if (records.length === 0) {
      return
    }
    const { bodies } = region
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== Kind.BlackHole || bodies.mass[i] <= SMBH.frictionMass) {
        continue
      }
      for (const record of records) {
        const anchor = bodies.indexOf(record.anchorId)
        if (anchor < 0 || !(record.M > 0)) {
          continue
        }
        const r = Math.hypot(bodies.x[i] - bodies.x[anchor], bodies.y[i] - bodies.y[anchor])
        if (r > record.r_t) {
          continue
        }
        const vrx = bodies.vx[i] - bodies.vx[anchor]
        const vry = bodies.vy[i] - bodies.vy[anchor]
        const rate = frictionRate(SMBH.friction, bodies.mass[i], record.M, record.r_t, r, vrx * vrx + vry * vry, region.config.G)
        frictionKick(kickScratch, vrx, vry, rate, dt)
        const share = bodies.mass[i] / record.M
        bodies.vx[i] += kickScratch[0]
        bodies.vy[i] += kickScratch[1]
        bodies.vx[anchor] -= share * kickScratch[0]
        bodies.vy[anchor] -= share * kickScratch[1]
        break
      }
    }
  },
}

export const smbhFeature: Feature = defineFeature({
  id: SMBH_FEATURE_ID,
  dependsOn: ['accretion'],
  systems: [censusSystem, ventSystem, frictionSystem],
  init(region: Region): void {
    capState(region)
  },
})
