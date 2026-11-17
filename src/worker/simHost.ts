import { GAME_SIM, PLANET_SYSTEMS, STELLAR, WORLD } from '../config'
import { accretionFeature } from '../features/accretion'
import { bangEpoch } from '../features/bang'
import { cosmicBangFeature } from '../features/bang/cosmic'
import { collisionsFeature } from '../features/collisions'
import { coolingFeature } from '../features/cooling'
import { dustCap, dustCapFeature } from '../features/dustCap'
import type { Feature } from '../engine/feature'
import { expansionFeature } from '../features/expansion'
import { pressureFeature } from '../features/pressure'
import { inflowFeature } from '../features/inflow'
import { starFormationFeature } from '../features/starFormation'
import { stellarEvolutionFeature } from '../features/stellarEvolution'
import { NO_ROGUE, planetSystemsFeature, recordOf } from '../features/planetSystems'
import { toFeedRecords } from './feed'
import { Region } from '../engine/region'
import type { SimEvent } from '../engine/events'
import { fuelOf } from '../features/stellarFuel'
import { AutoGravity, TREE_THRESHOLD } from '../sim/autoGravity'
import { Kind } from '../sim/bodies'
import type { FrameData, FrameStats, ToWorker, WorldParams } from './protocol'

export interface GameRegionOptions {
  disable?: string[]
}

export function createGameRegion(seed: number, options: GameRegionOptions = {}): Region {
  const off = new Set(options.disable ?? [])
  const region = new Region(seed, GAME_SIM, { solver: new AutoGravity(TREE_THRESHOLD, GAME_SIM.theta) })
  const features: Feature[] = [
    cosmicBangFeature,
    expansionFeature(),
    pressureFeature,
    collisionsFeature,
    dustCapFeature,
    accretionFeature,
    coolingFeature,
    starFormationFeature,
    inflowFeature,
  ]
  if (STELLAR.enabled) {
    features.push(stellarEvolutionFeature)
  }
  if (PLANET_SYSTEMS.enabled) {
    features.push(planetSystemsFeature)
  }
  for (const feature of features) {
    if (!off.has(feature.id)) {
      region.install(feature)
    }
  }
  return region
}

export interface SimHostOptions {
  seed: number
  world?: WorldParams
  maxStepsPerTick?: number
  budgetMs?: number
  clock?: () => number
}

export interface TickResult {
  frame: FrameData
  events: SimEvent[]
  stats: FrameStats
}

type FrameArrays = Pick<
  FrameData,
  'id' | 'kind' | 'x' | 'y' | 'vx' | 'vy' | 'radius' | 'mass' | 'flags' | 'age' | 'life' | 'sysId' | 'sysMask' | 'sysCut' | 'rogueIdx'
>

const MAX_SPEED = 20
const FRAME_POOL_LIMIT = 3
const ACCUMULATOR_EPSILON = 1e-12
const SMOOTHING_MS = 1000

export class Smoother {
  private value: number | null = null
  private readonly timeConstantMs: number

  constructor(timeConstantMs: number) {
    this.timeConstantMs = timeConstantMs
  }

  push(sample: number, dtMs: number): number {
    const previous = this.value
    const next =
      previous === null ? sample : previous + (1 - Math.exp(-Math.max(0, dtMs) / this.timeConstantMs)) * (sample - previous)
    this.value = next
    return next
  }

  current(): number {
    return this.value ?? 0
  }
}

function clampSpeed(speed: number): number {
  return Math.min(MAX_SPEED, Math.max(0, speed))
}

function nextPowerOfTwo(n: number): number {
  let capacity = 1
  while (capacity < n) {
    capacity *= 2
  }
  return capacity
}

function allocateArrays(capacity: number): FrameArrays {
  return {
    id: new Uint32Array(capacity),
    kind: new Uint8Array(capacity),
    x: new Float64Array(capacity),
    y: new Float64Array(capacity),
    vx: new Float32Array(capacity),
    vy: new Float32Array(capacity),
    radius: new Float32Array(capacity),
    mass: new Float32Array(capacity),
    flags: new Uint8Array(capacity),
    age: new Float32Array(capacity),
    life: new Float32Array(capacity),
    sysId: new Int32Array(capacity),
    sysMask: new Uint32Array(capacity),
    sysCut: new Float32Array(capacity),
    rogueIdx: new Uint8Array(capacity),
  }
}

function allocateFrame(capacity: number): FrameData {
  return {
    time: 0,
    steps: 0,
    epoch: 'singularity',
    speed: 0,
    effectiveSpeed: 0,
    dustCount: 0,
    dustCap: 0,
    count: 0,
    events: [],
    ...allocateArrays(capacity),
  }
}

export interface TickLoop {
  stop(): void
}

export function startTickLoop(host: SimHost, emit: (result: TickResult) => void, intervalMs = 16): TickLoop {
  let last = performance.now()
  const timer = setInterval(() => {
    const now = performance.now()
    const realMs = now - last
    last = now
    emit(host.tick(realMs))
  }, intervalMs)
  return {
    stop: () => {
      clearInterval(timer)
    },
  }
}

export class SimHost {
  readonly region: Region
  speed = 1

  private readonly maxStepsPerTick: number
  private readonly budgetMs: number
  private readonly clock: () => number
  private readonly stepSmoother = new Smoother(SMOOTHING_MS)
  private readonly speedSmoother = new Smoother(SMOOTHING_MS)
  private accumulator = 0
  private readonly pool: FrameData[] = []
  private readonly jetLastAt = new Map<number, number>()

  constructor(options: SimHostOptions) {
    this.maxStepsPerTick = options.maxStepsPerTick ?? 24
    this.budgetMs = options.budgetMs ?? 13
    this.clock = options.clock ?? (() => performance.now())
    if (options.world !== undefined) {
      Object.assign(WORLD, options.world)
    }
    this.region = createGameRegion(options.seed)
  }

  handle(message: ToWorker): void {
    switch (message.type) {
      case 'command':
        this.region.enqueue(message.command)
        return
      case 'setSpeed':
        this.speed = clampSpeed(message.speed)
        return
      case 'recycle':
        if (this.pool.length < FRAME_POOL_LIMIT) {
          this.pool.push(message.frame)
        }
        return
      case 'init':
        return
    }
  }

  tick(realMs: number): TickResult {
    const { region } = this
    const dt = region.config.dt
    const rate = clampSpeed(this.speed)
    const elapsedReal = Math.max(0, realMs)
    const stepCap = this.maxStepsPerTick * dt

    this.accumulator = Math.min(this.accumulator + (elapsedReal / 1000) * rate, stepCap)

    const timed = Number.isFinite(this.budgetMs)
    const start = this.clock()
    let steps = 0
    while (
      rate > 0 &&
      steps < this.maxStepsPerTick &&
      this.accumulator >= dt - ACCUMULATOR_EPSILON &&
      (!timed || this.clock() - start < this.budgetMs)
    ) {
      region.step()
      this.accumulator -= dt
      steps++
    }
    const elapsedSteps = this.clock() - start

    const drained = region.events.drain()
    const frame = this.acquireFrame(region.bodies.count)
    this.fillFrame(frame)
    frame.events = toFeedRecords(drained, this.jetLastAt)
    frame.time = region.time
    frame.steps = region.steps
    frame.epoch = bangEpoch(region)
    frame.speed = rate
    const rawEffective = realMs > 0 ? (steps * dt) / (realMs / 1000) : 0
    frame.effectiveSpeed = this.speedSmoother.push(rawEffective, elapsedReal)
    const stepMs =
      steps > 0 ? this.stepSmoother.push(elapsedSteps / steps, elapsedReal) : this.stepSmoother.current()

    return {
      frame,
      events: drained,
      stats: { stepMs, stepsThisTick: steps },
    }
  }

  private acquireFrame(count: number): FrameData {
    const pooled = this.pool.pop()
    if (!pooled) {
      return allocateFrame(nextPowerOfTwo(count))
    }
    if (pooled.id.length < count) {
      Object.assign(pooled, allocateArrays(nextPowerOfTwo(count)))
    }
    return pooled
  }

  private fillFrame(frame: FrameData): void {
    const { bodies } = this.region
    const n = bodies.count
    frame.count = n
    frame.id.set(bodies.id.subarray(0, n))
    frame.kind.set(bodies.kind.subarray(0, n))
    frame.x.set(bodies.x.subarray(0, n))
    frame.y.set(bodies.y.subarray(0, n))
    frame.vx.set(bodies.vx.subarray(0, n))
    frame.vy.set(bodies.vy.subarray(0, n))
    frame.radius.set(bodies.radius.subarray(0, n))
    frame.mass.set(bodies.mass.subarray(0, n))
    frame.flags.set(bodies.flags.subarray(0, n))
    frame.age.set(bodies.age.subarray(0, n))
    let dust = 0
    for (let i = 0; i < n; i++) {
      if (frame.kind[i] === Kind.Dust) {
        dust++
      }
      frame.life[i] = frame.kind[i] === Kind.Star ? fuelOf(this.region, bodies.id[i]) : 0
      const record = recordOf(this.region, bodies.id[i])
      frame.sysId[i] = record === undefined ? -1 : record.sysId
      frame.sysMask[i] = record === undefined ? 0 : record.mask
      frame.sysCut[i] = record === undefined ? 0 : record.cut
      frame.rogueIdx[i] = record === undefined ? NO_ROGUE : record.rogueIdx
    }
    frame.dustCount = dust
    frame.dustCap = dustCap(this.region)
  }
}
