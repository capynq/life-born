import { SMBH, WORLD } from '../config'
import { bangEpoch } from '../features/bang'
import { fateEndOf, type Fate } from '../features/fate'
import { markMetalsSince, METALS_ID } from '../features/metals'
import type { GalaxyModel, MetalsMode, PlanetsMode } from '../save/format'
import { Region } from '../engine/region'
import { tolerateSnapshot, type MigrationReport } from '../engine/restoreTolerant'
import type { SimEvent } from '../engine/events'
import { AutoGravity } from '../sim/autoGravity'
import { MAX_SPEED } from '../speedLadder'
import { createGameRegion } from './gameRegion'
import { toFeedRecords } from './feed'
import { allocateArrays, allocateFrame, fillFrame, nextPowerOfTwo } from './frameData'
import { Smoother } from './smoother'
import type { FrameData, FrameStats, ResumeState, ToWorker, WorkerSave, WorldParams } from './protocol'

export { createGameRegion, type GameRegionOptions } from './gameRegion'
export { Smoother } from './smoother'
export { startTickLoop, type TickLoop } from './tickLoop'

export interface SimHostOptions {
  seed: number
  world?: WorldParams
  maxStepsPerTick?: number
  budgetMs?: number
  clock?: () => number
  threads?: number
  spin?: number
  binaries?: boolean
  halos?: boolean
  smbh?: boolean
  keepBirthMass?: boolean
  envelopeEscapes?: boolean
  bhRule?: 'vent' | 'decline'
  quasar?: boolean
  cosmos?: boolean
  fate?: Fate
  galaxy?: GalaxyModel
  planets?: PlanetsMode
  metals?: MetalsMode
  resume?: ResumeState
  autosaveMs?: number
}

export type OpenedHost = { ok: true; host: SimHost } | { ok: false; reason: string }

export function openSimHost(options: SimHostOptions): OpenedHost {
  if (options.resume === undefined) {
    return { ok: true, host: new SimHost(options) }
  }
  try {
    return { ok: true, host: new SimHost(options) }
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) }
  }
}

export interface TickResult {
  frame: FrameData
  events: SimEvent[]
  stats: FrameStats
}

const MAX_STEPS_PER_TICK = 128
const FRAME_POOL_LIMIT = 3
const ACCUMULATOR_EPSILON = 1e-12
const SMOOTHING_MS = 1000
const SAVE_MIN_SIM_S = 30
const COLLISIONS_STATE = 'collisions'

function clampSpeed(speed: number): number {
  return Math.min(MAX_SPEED, Math.max(0, speed))
}

export class SimHost {
  readonly region: Region
  speed = 1

  private readonly maxStepsPerTick: number
  private readonly budgetMs: number
  private readonly clock: () => number
  private readonly speedSmoother = new Smoother(SMOOTHING_MS)
  private accumulator = 0
  private busyMsTotal = 0
  private stepsTotal = 0
  private postedBusyMs = 0
  private postedSteps = 0
  private stepMs = 0
  private virtualWallMs = 0
  private postedWallMs = 0
  private postedSimTime = 0
  private readonly pool: FrameData[] = []
  private readonly jetLastAt = new Map<number, number>()
  private readonly windLastAt = new Map<number, number>()
  migrated: MigrationReport | null = null
  saveRequested = false
  autosaveMs = 0
  private lastSaveAt = Number.NEGATIVE_INFINITY
  private lastSaveSteps = -1

  constructor(options: SimHostOptions) {
    this.maxStepsPerTick = options.maxStepsPerTick ?? MAX_STEPS_PER_TICK
    this.budgetMs = options.budgetMs ?? 13
    this.clock = options.clock ?? (() => performance.now())
    if (options.world !== undefined) {
      Object.assign(WORLD, options.world)
    }
    this.region = createGameRegion(options.seed, {
      threads: options.threads ?? 0,
      spin: options.spin,
      binaries: options.binaries,
      halos: options.halos,
      smbh: options.smbh,
      keepBirthMass: options.keepBirthMass,
      envelopeEscapes: options.envelopeEscapes,
      quasar: options.quasar,
      cosmos: options.cosmos,
      fate: options.fate,
      galaxy: options.galaxy,
      planets: options.planets,
      metals: options.metals,
    })
    if (options.bhRule !== undefined) {
      Object.assign(SMBH, { fullRule: options.bhRule })
    }
    this.autosaveMs = Math.max(0, options.autosaveMs ?? 0)
    if (options.resume !== undefined) {
      this.restoreFrom(options.resume)
    }
  }

  private restoreFrom(resume: ResumeState): void {
    const expected = Object.keys(this.region.snapshot().components).sort()
    let snapshot = resume.snapshot
    if (resume.tolerant === true) {
      const tolerated = tolerateSnapshot(resume.snapshot, {
        components: expected,
        featureKeys: Object.keys(this.region.featureState),
        hasCommand: (type) => this.region.hasCommand(type),
      })
      snapshot = tolerated.snapshot
      this.migrated = tolerated.report
    } else {
      const given = Object.keys(resume.snapshot.components).sort()
      if (expected.join() !== given.join()) {
        throw new Error(`save feature components [${given.join(', ')}] differ from this universe [${expected.join(', ')}]`)
      }
    }
    this.region.restore(snapshot, resume.tolerant === true)
    if (this.migrated?.missingFeatureState.includes(METALS_ID) === true) {
      markMetalsSince(this.region)
    }
    for (const [id, at] of resume.host.jetLastAt) {
      this.jetLastAt.set(id, at)
    }
  }

  saveEligible(): boolean {
    return bangEpoch(this.region) === 'cosmos' && this.region.time >= SAVE_MIN_SIM_S
  }

  wantsSave(atMs: number): boolean {
    if (!this.saveEligible()) {
      this.saveRequested = false
      return false
    }
    if (this.saveRequested) {
      return true
    }
    return this.autosaveMs > 0 && atMs - this.lastSaveAt >= this.autosaveMs && this.region.steps > this.lastSaveSteps
  }

  takeSave(atMs: number = this.clock()): WorkerSave {
    const { region } = this
    const snapshot = region.snapshot()
    delete snapshot.featureState[COLLISIONS_STATE]
    this.saveRequested = false
    this.lastSaveAt = atMs
    this.lastSaveSteps = region.steps
    return {
      snapshot,
      host: { jetLastAt: [...this.jetLastAt] },
      steps: region.steps,
      time: region.time,
      epochTime: region.epochTime(),
    }
  }

  get gravityThreads(): number {
    return (this.region.solver as AutoGravity).helperCount
  }

  get gravityPooled(): number {
    return (this.region.solver as AutoGravity).pooledEvaluations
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
      case 'save':
        this.saveRequested = true
        return
      case 'autosave':
        this.autosaveMs = Math.max(0, message.ms)
        return
      case 'init':
        return
    }
  }

  advance(realMs: number, budgetMs: number = this.budgetMs): boolean {
    const { region } = this
    const dt = region.config.dt
    const rate = clampSpeed(this.speed)
    const elapsedReal = Math.max(0, realMs)
    const stepCap = this.maxStepsPerTick * dt

    this.accumulator = Math.min(this.accumulator + (elapsedReal / 1000) * rate, stepCap)

    const timed = Number.isFinite(budgetMs)
    const start = this.clock()
    let steps = 0
    while (
      rate > 0 &&
      steps < this.maxStepsPerTick &&
      this.accumulator >= dt - ACCUMULATOR_EPSILON &&
      (!timed || this.clock() - start < budgetMs) &&
      fateEndOf(region) === null
    ) {
      region.step()
      this.accumulator -= dt
      steps++
    }
    this.busyMsTotal += this.clock() - start
    this.stepsTotal += steps
    if (fateEndOf(region) !== null) {
      this.accumulator = 0
      return false
    }
    return rate > 0 && this.accumulator >= dt - ACCUMULATOR_EPSILON
  }

  anchor(atMs: number): void {
    this.postedWallMs = atMs
    this.postedSimTime = this.region.time
  }

  msUntilNextStep(): number {
    const rate = clampSpeed(this.speed)
    if (rate <= 0 || fateEndOf(this.region) !== null) {
      return Infinity
    }
    return Math.max(0, ((this.region.config.dt - this.accumulator) / rate) * 1000)
  }

  snapshot(atMs: number = this.virtualWallMs): TickResult {
    const { region } = this
    const drained = region.events.drain()
    const frame = this.acquireFrame(region.bodies.count)
    fillFrame(this.region, frame)
    frame.events = toFeedRecords(drained, this.jetLastAt, this.windLastAt)
    frame.time = region.time
    frame.epochTime = region.epochTime()
    frame.steps = region.steps
    frame.epoch = bangEpoch(region)
    frame.speed = clampSpeed(this.speed)
    const wallMs = Math.max(0, atMs - this.postedWallMs)
    const simSeconds = region.time - this.postedSimTime
    const wallSeconds = wallMs / 1000
    const ceiling = clampSpeed(this.speed) + region.config.dt / wallSeconds
    const rawEffective = wallMs > 0 ? Math.min(ceiling, simSeconds / wallSeconds) : 0
    frame.effectiveSpeed = this.speedSmoother.push(rawEffective, wallMs)
    this.postedWallMs = atMs
    this.postedSimTime = region.time
    const stepsThisTick = this.stepsTotal - this.postedSteps
    if (stepsThisTick > 0) {
      this.stepMs = (this.busyMsTotal - this.postedBusyMs) / stepsThisTick
    }
    this.postedSteps = this.stepsTotal
    this.postedBusyMs = this.busyMsTotal

    return {
      frame,
      events: drained,
      stats: {
        stepMs: this.stepMs,
        stepsThisTick,
        busyMs: this.busyMsTotal,
        steps: this.stepsTotal,
        gravityThreads: this.gravityThreads,
        gravityPooled: this.gravityPooled,
      },
    }
  }

  tick(realMs: number): TickResult {
    this.advance(realMs)
    this.virtualWallMs += Math.max(0, realMs)
    return this.snapshot(this.virtualWallMs)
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
}
