import { GALAXY_A, SMBH } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind } from '../sim/bodies'
import { friendsOfFriends } from '../sim/fof'
import { wrapDelta } from '../sim/period'
import { atCapOf, capActive, capState, feedbackOn, grossOf, noteMergedHole, quasarCensus, SMBH_FEATURE_ID, ventSurplus, type CapState } from './blackHoleJets'
import { galaxyA } from './galaxyA'
import { frictionKick, frictionRate, haloRecords } from './halos/model'

export const HOLE_STATE = {
  none: 0,
  belowTarget: 1,
  atCap: 2,
  nonCentral: 3,
} as const

const FRICTION_HZ = 10
const STELLAR_HOST_KINDS: readonly number[] = [Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar]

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

interface StellarGroup {
  hostMass: number
  members: number[]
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

function stellarGroups(region: Region): StellarGroup[] {
  const { bodies } = region
  const pool: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (STELLAR_HOST_KINDS.includes(bodies.kind[i])) {
      pool.push(i)
    }
  }
  const xs = pool.map((i) => bodies.x[i])
  const ys = pool.map((i) => bodies.y[i])
  const ids = pool.map((i) => bodies.id[i])
  const { groups } = friendsOfFriends(xs, ys, ids, SMBH.hostLink)
  const out: StellarGroup[] = []
  for (const group of groups) {
    let stars = 0
    let hostMass = 0
    for (const k of group) {
      if (bodies.kind[pool[k]] === Kind.Star) {
        stars++
      }
      hostMass += bodies.mass[pool[k]]
    }
    if (stars >= SMBH.hostMinStars) {
      out.push({ hostMass, members: group.map((k) => pool[k]) })
    }
  }
  return out
}

function heldBy(region: Region, hole: number, group: StellarGroup): boolean {
  const { bodies } = region
  return group.members.some((m) => Math.hypot(bodies.x[m] - bodies.x[hole], bodies.y[m] - bodies.y[hole]) <= SMBH.hostLink)
}

function heavier(region: Region, i: number, j: number): boolean {
  const { bodies } = region
  const gi = grossOf(region, bodies.id[i])
  const gj = grossOf(region, bodies.id[j])
  return gi > gj || (gi === gj && bodies.id[i] < bodies.id[j])
}

function runCensus(region: Region): void {
  const { bodies } = region
  const holes = holeIndices(region)
  const targets: Record<number, number> = {}
  const central: Record<number, boolean> = {}
  const hosts: Record<number, number> = {}
  const claimed = new Set<number>()

  const settle = (id: number, isCentralHole: boolean, hostMass: number): void => {
    central[id] = isCentralHole
    if (isCentralHole) {
      targets[id] = targetFor(hostMass)
      hosts[id] = hostMass
    }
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

  for (const group of stellarGroups(region)) {
    const members = holes.filter((i) => !claimed.has(bodies.id[i]) && heldBy(region, i, group))
    if (members.length === 0) {
      continue
    }
    let heaviest = members[0]
    for (const i of members) {
      if (heavier(region, i, heaviest)) {
        heaviest = i
      }
    }
    for (const i of members) {
      claimed.add(bodies.id[i])
      settle(bodies.id[i], i === heaviest, group.hostMass)
    }
  }

  for (const i of holes) {
    if (!claimed.has(bodies.id[i])) {
      settle(bodies.id[i], false, 0)
    }
  }

  const state = capState(region)
  state.targets = targets
  state.central = central
  state.hosts = hosts
  state.centralLog.push([region.time, Object.values(central).filter((flag) => flag).length])
  for (const index of holes) {
    ventSurplus(region, bodies.id[index], 'census', 0)
  }
  if (feedbackOn(region)) {
    quasarCensus(region, 1 / SMBH.censusHz)
  }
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
      out[i] = atCapOf(region, id) ? HOLE_STATE.atCap : HOLE_STATE.belowTarget
    }
  }
}

export function noteHoleMerge(region: Region, keep: number, victim: number): void {
  if (!capActive(region)) {
    return
  }
  const { bodies } = region
  const keepId = bodies.id[keep]
  const lostId = bodies.id[victim]
  noteMergedHole(region, keepId, lostId, bodies.mass[victim])
  region.events.emit('holesMerged', {
    keepId,
    lostId,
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

function frictionOf(region: Region): { friction: number; frictionMass: number } {
  return galaxyA(region) ? { friction: GALAXY_A.holeFriction, frictionMass: GALAXY_A.holeFrictionMass } : { friction: SMBH.friction, frictionMass: SMBH.frictionMass }
}

const frictionSystem: System = {
  id: 'smbh.friction',
  phase: 'post',
  order: 36,
  rateHz: FRICTION_HZ,
  update(region: Region, dt: number): void {
    const { friction, frictionMass } = frictionOf(region)
    if (!(friction > 0)) {
      return
    }
    const records = haloRecords(region)
    if (records.length === 0) {
      return
    }
    const { bodies } = region
    const size = galaxyA(region) ? region.period()?.size ?? 0 : 0
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== Kind.BlackHole || bodies.mass[i] <= frictionMass) {
        continue
      }
      for (const record of records) {
        const anchor = bodies.indexOf(record.anchorId)
        if (anchor < 0 || !(record.M > 0)) {
          continue
        }
        const r = size > 0 ? Math.hypot(wrapDelta(bodies.x[i] - bodies.x[anchor], size), wrapDelta(bodies.y[i] - bodies.y[anchor], size)) : Math.hypot(bodies.x[i] - bodies.x[anchor], bodies.y[i] - bodies.y[anchor])
        if (r > record.r_t) {
          continue
        }
        const vrx = bodies.vx[i] - bodies.vx[anchor]
        const vry = bodies.vy[i] - bodies.vy[anchor]
        const rate = frictionRate(friction, bodies.mass[i], record.M, record.r_t, r, vrx * vrx + vry * vry, region.config.G)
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
  systems: [censusSystem, frictionSystem],
  init(region: Region): void {
    capState(region)
  },
})
