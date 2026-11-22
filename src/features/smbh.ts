import { GALAXY_A, SMBH } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind } from '../sim/bodies'
import { wrapDelta } from '../sim/period'
import { atCapOf, capActive, capState, noteMergedHole, quasarCensus, SMBH_FEATURE_ID, ventSurplus, type CapState } from './blackHoleJets'
import { frictionKick, frictionRate, haloRecords } from './halos/model'
import { handOverTitle, stickyHaloPath } from './smbhCentral'

export const HOLE_STATE = {
  none: 0,
  belowTarget: 1,
  atCap: 2,
  nonCentral: 3,
} as const

const FRICTION_HZ = 10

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

  stickyHaloPath(region, holes, claimed, settle)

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
  quasarCensus(region, 1 / SMBH.censusHz)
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
  handOverTitle(region, lostId, keepId)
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

const frictionSystem: System = {
  id: 'smbh.friction',
  phase: 'post',
  order: 36,
  rateHz: FRICTION_HZ,
  update(region: Region, dt: number): void {
    const { holeFriction: friction, holeFrictionMass: frictionMass } = GALAXY_A
    if (!(friction > 0)) {
      return
    }
    const records = haloRecords(region)
    if (records.length === 0) {
      return
    }
    const { bodies } = region
    const size = region.period()?.size ?? 0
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
