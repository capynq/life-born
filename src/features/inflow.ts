import { COSMIC, INFLOW, LIMITS } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind } from '../sim/bodies'
import { dustCap, headroom } from './dustCap'

declare module '../engine/events' {
  interface EventMap {
    inflowStarted: { angles: number[] }
  }
}

interface InflowState {
  initialCap: number
  angles: number[] | null
  accumulator: number
  spawned: number
  inflowMass: number
}

const BIN_COUNT = 36
const TWO_PI = 2 * Math.PI
const BIN_WIDTH = TWO_PI / BIN_COUNT

function inflowState(region: Region): InflowState {
  return region.state<InflowState>('inflow', () => ({
    initialCap: 0,
    angles: null,
    accumulator: 0,
    spawned: 0,
    inflowMass: 0,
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
  const inner = 0.5 * COSMIC.radius
  const outer = 1.5 * COSMIC.radius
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

function spawnParcel(region: Region, state: InflowState, angles: number[]): void {
  const filament = angles[state.spawned % angles.length]
  if (state.spawned === 0) {
    region.events.emit('inflowStarted', { angles: [...angles] })
  }
  state.spawned++
  const angle = filament + INFLOW.spread * region.rng.gaussian()
  const radius = INFLOW.radius * (1 + 0.05 * region.rng.gaussian())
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

const spawnSystem: System = {
  id: 'inflow.spawn',
  phase: 'pre',
  order: 0,
  rateHz: 2,
  update(region: Region, dt: number): void {
    const state = inflowState(region)
    const angles = state.angles
    if (angles === null || angles.length === 0) {
      return
    }
    const ratio = state.initialCap > 0 ? dustCap(region) / state.initialCap : 1
    state.accumulator += INFLOW.baseRate * Math.sqrt(ratio) * dt
    const room = headroom(region)
    const n = Math.max(0, Math.min(Math.floor(state.accumulator), room, LIMITS.maxBodies - region.bodies.count))
    for (let k = 0; k < n; k++) {
      spawnParcel(region, state, angles)
    }
    state.accumulator -= n
    if (room === 0) {
      state.accumulator = Math.min(state.accumulator, 1)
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
      inflowState(region).angles = filamentAngles(region)
    })
  },
})
