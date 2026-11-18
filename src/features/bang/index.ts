import { BANG } from '../../config'
import { Kind } from '../../sim/bodies'
import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { scaledBang } from '../world'
import { planBigBang, type BangPlan, type HaloParams } from './plan'

export type Epoch = 'singularity' | 'inflation' | 'cosmos'

export type BangPlanner = (region: Region, count: number) => BangPlan

export interface BangFeatureOptions {
  inflationDuration?: number
  id?: string
  defaultCount?: () => number
}

interface Inflation {
  ids: Uint32Array
  tx: Float64Array
  ty: Float64Array
  fvx: Float64Array
  fvy: Float64Array
  elapsed: number
  duration: number
}

interface BangState {
  epoch: Epoch
  inflation: Inflation | null
}

const BANG_SPAWN_RADIUS = 0.5
const POSITION_EPSILON = 1e-6

function easeOutCubic(t: number): number {
  const inv = 1 - t
  return 1 - inv * inv * inv
}

function bangState(region: Region): BangState {
  return region.state<BangState>('bang', () => ({ epoch: 'singularity', inflation: null }))
}

function haloParams(region: Region): HaloParams | undefined {
  return region.installed.includes('halo') ? (region.featureState.halo as HaloParams) : undefined
}

function classicPlanner(region: Region, count: number): BangPlan {
  return planBigBang(region.rng, count, region.config.G, haloParams(region))
}

export function bangEpoch(region: Region): Epoch {
  return bangState(region).epoch
}

function placeInflation(region: Region, inflation: Inflation, scale: number, velocities: boolean): void {
  const { bodies } = region
  for (let k = 0; k < inflation.ids.length; k++) {
    const index = bodies.indexOf(inflation.ids[k])
    if (index < 0) {
      continue
    }
    bodies.x[index] = inflation.tx[k] * scale
    bodies.y[index] = inflation.ty[k] * scale
    bodies.vx[index] = velocities ? inflation.fvx[k] : 0
    bodies.vy[index] = velocities ? inflation.fvy[k] : 0
  }
}

function inflationSystem(): System {
  return {
    id: 'bang.inflation',
    phase: 'pre',
    order: 0,
    update(region: Region, dt: number): void {
      const state = bangState(region)
      const inflation = state.inflation
      if (state.epoch !== 'inflation' || !inflation) {
        return
      }
      inflation.elapsed += dt
      if (inflation.elapsed < inflation.duration) {
        placeInflation(region, inflation, easeOutCubic(inflation.elapsed / inflation.duration), false)
        return
      }
      placeInflation(region, inflation, 1, true)
      state.epoch = 'cosmos'
      region.events.emit('inflationEnd', {})
    },
  }
}

const settleSystem: System = {
  id: 'bang.settle',
  phase: 'post',
  order: 0,
  update(region: Region): void {
    const state = bangState(region)
    if (state.epoch !== 'cosmos' || !state.inflation) {
      return
    }
    state.inflation = null
    region.physicsEnabled = true
    region.markAccelDirty()
  },
}

function startBang(region: Region, planner: BangPlanner, duration: number, count: number): void {
  const plan = planner(region, count)
  const n = plan.tx.length
  const ids = new Uint32Array(n)
  for (let i = 0; i < n; i++) {
    const tx = plan.tx[i]
    const ty = plan.ty[i]
    const r = Math.hypot(tx, ty)
    const scale = r > POSITION_EPSILON ? BANG_SPAWN_RADIUS / r : 0
    ids[i] = region.addBody({
      kind: plan.kind[i] as Kind,
      x: tx * scale,
      y: ty * scale,
      mass: plan.mass[i],
    })
  }
  const state = bangState(region)
  state.inflation = {
    ids,
    tx: plan.tx,
    ty: plan.ty,
    fvx: plan.vx,
    fvy: plan.vy,
    elapsed: 0,
    duration,
  }
  state.epoch = 'inflation'
  region.events.emit('bang', { count: n })
  region.markAccelDirty()
}

export function createBangFeature(planner: BangPlanner, options: BangFeatureOptions = {}): Feature {
  const duration = options.inflationDuration ?? BANG.inflationDuration
  const defaultCount = options.defaultCount ?? (() => scaledBang().initialDust)
  return defineFeature({
    id: options.id ?? 'bang',
    systems: [inflationSystem(), settleSystem],
    commands: {
      bang: (region: Region, command: { type: 'bang'; count?: number }): void => {
        if (bangState(region).epoch !== 'singularity' || region.bodies.count !== 0) {
          return
        }
        region.startEpoch()
        startBang(region, planner, duration, command.count ?? defaultCount())
      },
    },
    init(region: Region): void {
      region.physicsEnabled = false
      bangState(region)
    },
  })
}

export const bangFeature: Feature = createBangFeature(classicPlanner)
