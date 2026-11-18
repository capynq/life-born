import { COSMIC, INFLOW, LIMITS, WORLD } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind } from '../sim/bodies'
import { halos } from '../sim/fof'
import { enclosedFraction, haloRecords } from './halos/model'
import { dustCap, headroom } from './dustCap'
import { scaledInflowRate } from './world'

declare module '../engine/events' {
  interface EventMap {
    inflowStarted: { angles: number[] }
    inflowSpawn: { parcels: InflowParcel[] }
  }
}

export interface InflowParcel {
  x: number
  y: number
  cx: number
  cy: number
  r90: number
  vx: number
  vy: number
  hvx: number
  hvy: number
  haloMass: number
}

interface HaloTarget {
  cx: number
  cy: number
  mass: number
  count: number
  r90: number
  vx: number
  vy: number
  M?: number
  rt?: number
}

interface InflowState {
  initialCap: number
  angles: number[] | null
  accumulator: number
  spawned: number
  inflowMass: number
  targets: HaloTarget[]
  haloTime: number
}

const BIN_COUNT = 36
const TWO_PI = 2 * Math.PI
const BIN_WIDTH = TWO_PI / BIN_COUNT
const HALO_REFRESH_SECONDS = 10
const HALO_LINKING = 0.2
const HALO_MIN_MEMBERS = 20
const HALO_JITTER = 0.05

function inflowState(region: Region): InflowState {
  return region.state<InflowState>('inflow', () => ({
    initialCap: 0,
    angles: null,
    accumulator: 0,
    spawned: 0,
    inflowMass: 0,
    targets: [],
    haloTime: -Infinity,
  }))
}

function angleOf(x: number, y: number): number {
  const a = Math.atan2(y, x)
  return a < 0 ? a + TWO_PI : a
}

function binOf(x: number, y: number): number {
  return Math.min(BIN_COUNT - 1, Math.floor(angleOf(x, y) / BIN_WIDTH))
}

function filamentAngles(region: Region): number[] {
  const { bodies } = region
  const inner = 0.5 * COSMIC.radius * WORLD.scale
  const outer = 1.5 * COSMIC.radius * WORLD.scale
  const hist = new Float64Array(BIN_COUNT)
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.DarkMatter) {
      continue
    }
    const r = Math.hypot(bodies.x[i], bodies.y[i])
    if (r < inner || r > outer) {
      continue
    }
    hist[binOf(bodies.x[i], bodies.y[i])] += bodies.mass[i]
  }

  const beats = (a: number, b: number): boolean => hist[a] > hist[b] || (hist[a] === hist[b] && a < b)
  const ranked = Array.from({ length: BIN_COUNT }, (_, b) => b).sort((a, b) => hist[b] - hist[a] || a - b)
  const maxima = ranked.filter((b) => {
    const prev = (b + BIN_COUNT - 1) % BIN_COUNT
    const next = (b + 1) % BIN_COUNT
    return hist[b] > 0 && beats(b, prev) && beats(b, next)
  })

  const chosen = maxima.slice(0, INFLOW.filaments)
  for (const b of ranked) {
    if (chosen.length >= INFLOW.filaments) {
      break
    }
    if (!chosen.includes(b)) {
      chosen.push(b)
    }
  }
  return chosen.map((b) => (b + 0.5) * BIN_WIDTH)
}

function recordTargets(region: Region): HaloTarget[] {
  const { bodies } = region
  return haloRecords(region)
    .filter((rec) => rec.M > 0 && bodies.indexOf(rec.anchorId) >= 0)
    .slice()
    .sort((p, q) => q.M - p.M || p.uid - q.uid)
    .slice(0, INFLOW.targets)
    .map((rec) => {
      const a = bodies.indexOf(rec.anchorId)
      return {
        cx: bodies.x[a],
        cy: bodies.y[a],
        mass: rec.M,
        count: rec.members.length,
        r90: 0.6 * rec.r_t,
        vx: bodies.vx[a],
        vy: bodies.vy[a],
        M: rec.M,
        rt: rec.r_t,
      }
    })
}

function refreshTargets(region: Region, state: InflowState): void {
  const { bodies } = region
  state.haloTime = region.epochTime()
  const fromRecords = recordTargets(region)
  if (fromRecords.length > 0) {
    state.targets = fromRecords
    return
  }
  const found = halos(bodies, Kind.DarkMatter, HALO_LINKING, HALO_MIN_MEMBERS).sort((a, b) => b.mass - a.mass)
  if (found.length === 0) {
    return
  }
  state.targets = found.slice(0, INFLOW.targets).map((halo) => {
    let mass = 0
    let px = 0
    let py = 0
    for (const id of halo.members) {
      const i = bodies.indexOf(id)
      mass += bodies.mass[i]
      px += bodies.mass[i] * bodies.vx[i]
      py += bodies.mass[i] * bodies.vy[i]
    }
    return {
      cx: halo.cx,
      cy: halo.cy,
      mass: halo.mass,
      count: halo.members.length,
      r90: halo.radius90,
      vx: px / mass,
      vy: py / mass,
    }
  })
}

function wrapAngle(a: number): number {
  const w = (a + Math.PI) % TWO_PI
  return (w < 0 ? w + TWO_PI : w) - Math.PI
}

function nearestAngle(angles: number[], direction: number): number {
  let best = angles[0]
  let bestGap = Infinity
  for (const a of angles) {
    const gap = Math.abs(wrapAngle(a - direction))
    if (gap < bestGap) {
      best = a
      bestGap = gap
    }
  }
  return best
}

function pickTarget(region: Region, targets: HaloTarget[]): HaloTarget {
  const total = targets.reduce((sum, t) => sum + t.mass, 0)
  let pick = region.rng.next() * total
  for (const t of targets) {
    pick -= t.mass
    if (pick < 0) {
      return t
    }
  }
  return targets[targets.length - 1]
}

function spawnFromOrigin(region: Region, state: InflowState, angles: number[]): void {
  const filament = angles[state.spawned % angles.length]
  if (state.spawned === 0) {
    region.events.emit('inflowStarted', { angles: [...angles] })
  }
  state.spawned++
  const angle = filament + INFLOW.spread * region.rng.gaussian()
  const radius = INFLOW.radius * WORLD.scale * (1 + 0.05 * region.rng.gaussian())
  const speed = INFLOW.speed * (1 + 0.1 * region.rng.gaussian())
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  region.addBody({
    kind: Kind.Dust,
    x: radius * c,
    y: radius * s,
    vx: -c * speed - s * INFLOW.swirl,
    vy: -s * speed + c * INFLOW.swirl,
    mass: COSMIC.gasMass,
  })
  state.inflowMass += COSMIC.gasMass
}

function spawnAroundHalo(region: Region, state: InflowState, angles: number[]): InflowParcel {
  const target = pickTarget(region, state.targets)
  const base = angles.length > 0 ? nearestAngle(angles, Math.atan2(target.cy, target.cx)) : TWO_PI * region.rng.next()
  if (state.spawned === 0) {
    region.events.emit('inflowStarted', { angles: [...angles] })
  }
  state.spawned++
  const angle = base + INFLOW.spread * region.rng.gaussian()
  const distance = INFLOW.haloDistance * target.r90 * (1 + HALO_JITTER * (2 * region.rng.next() - 1))
  const haloMass =
    target.M !== undefined && target.rt !== undefined
      ? target.M * enclosedFraction(distance / target.rt)
      : target.count * COSMIC.dmMass
  const circular = Math.sqrt((region.config.G * haloMass) / distance)
  const bound = INFLOW.speedMode === 'bound'
  const speed = (bound ? INFLOW.boundFactor * circular : INFLOW.speed) * (1 + 0.1 * region.rng.gaussian())
  const swirl = bound ? INFLOW.spinFactor * circular : INFLOW.swirl
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const x = target.cx + distance * c
  const y = target.cy + distance * s
  const vx = target.vx - c * speed - s * swirl
  const vy = target.vy - s * speed + c * swirl
  region.addBody({ kind: Kind.Dust, x, y, vx, vy, mass: COSMIC.gasMass })
  state.inflowMass += COSMIC.gasMass
  return { x, y, cx: target.cx, cy: target.cy, r90: target.r90, vx, vy, hvx: target.vx, hvy: target.vy, haloMass }
}

const spawnSystem: System = {
  id: 'inflow.spawn',
  phase: 'pre',
  order: 0,
  rateHz: 2,
  update(region: Region, dt: number): void {
    const state = inflowState(region)
    const angles = state.angles
    const haloMode = INFLOW.mode === 'halos'
    if (angles === null || (!haloMode && angles.length === 0)) {
      return
    }
    const refreshDue = Math.floor(region.epochTime() / HALO_REFRESH_SECONDS) > Math.floor(state.haloTime / HALO_REFRESH_SECONDS)
    if (haloMode && (refreshDue || state.targets.length === 0)) {
      refreshTargets(region, state)
    }
    const ratio = state.initialCap > 0 ? dustCap(region) / state.initialCap : 1
    state.accumulator += scaledInflowRate() * Math.sqrt(ratio) * dt
    const room = headroom(region)
    const blocked = haloMode && state.targets.length === 0
    const n = blocked
      ? 0
      : Math.max(0, Math.min(Math.floor(state.accumulator), room, LIMITS.maxBodies - region.bodies.count))
    const parcels: InflowParcel[] = []
    for (let k = 0; k < n; k++) {
      if (haloMode) {
        parcels.push(spawnAroundHalo(region, state, angles))
      } else {
        spawnFromOrigin(region, state, angles)
      }
    }
    state.accumulator -= n
    if (room === 0 || blocked) {
      state.accumulator = Math.min(state.accumulator, 1)
    }
    if (parcels.length > 0) {
      region.events.emit('inflowSpawn', { parcels })
    }
  },
}

export const inflowFeature: Feature = defineFeature({
  id: 'inflow',
  dependsOn: ['dustCap'],
  systems: [spawnSystem],
  init(region: Region): void {
    inflowState(region)
    region.events.on('bang', () => {
      inflowState(region).initialCap = dustCap(region)
    })
    region.events.on('inflationEnd', () => {
      const state = inflowState(region)
      state.angles = filamentAngles(region)
      if (INFLOW.mode === 'halos') {
        refreshTargets(region, state)
      }
    })
  },
})
