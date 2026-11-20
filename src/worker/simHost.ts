import { BINARY, COSMOS_BY_DEFAULT, GAME_SIM, GRAVITY, HALOS, PLANET_SYSTEMS, SMBH, STAR_GROWTH, STELLAR, WORLD } from '../config'
import { accretionFeature } from '../features/accretion'
import { BINARY_COMPONENT, binariesFeature, pairFrameOf } from '../features/binaries'
import { STAR_GROWTH_ID } from '../features/accretion'
import { bangEpoch } from '../features/bang'
import { cosmicBangFeature } from '../features/bang/cosmic'
import { collisionsFeature } from '../features/collisions'
import { COSMOS_ID, cosmosBangFeature, cosmosState, createCosmosFeature } from '../features/cosmos'
import { fateEndOf, type Fate } from '../features/fate'
import { coolingFeature } from '../features/cooling'
import { dustCap, dustCapFeature } from '../features/dustCap'
import type { Feature } from '../engine/feature'
import { expansionFeature } from '../features/expansion'
import { haloFeature, haloFrame } from '../features/halos'
import { pressureFeature } from '../features/pressure'
import { inflowFeature } from '../features/inflow'
import { discStarFormationFeature, starFormationFeature } from '../features/starFormation'
import { QUASAR_ID } from '../features/blackHoleJets'
import { ENVELOPE_ESCAPES_ID, stellarEvolutionFeature } from '../features/stellarEvolution'
import { fillHoleStates, smbhFeature } from '../features/smbh'
import { NO_ROGUE, planetSystemsFeature, recordOf } from '../features/planetSystems'
import { toFeedRecords } from './feed'
import { Region } from '../engine/region'
import type { SimEvent } from '../engine/events'
import { fuelOf } from '../features/stellarFuel'
import { AutoGravity, TREE_THRESHOLD } from '../sim/autoGravity'
import { Kind } from '../sim/bodies'
import { MAX_SPEED } from '../speedLadder'
import type { FrameData, FrameStats, ResumeState, ToWorker, WorkerSave, WorldParams } from './protocol'

export interface GameRegionOptions {
  disable?: string[]
  threads?: number
  spin?: number
  parallelMinMassive?: number
  binaries?: boolean
  halos?: boolean
  smbh?: boolean
  keepBirthMass?: boolean
  envelopeEscapes?: boolean
  quasar?: boolean
  cosmos?: boolean
  fate?: Fate
}

function haloFeatureSlot(): Feature[] {
  return [haloFeature()]
}

function capFeatureSlot(): Feature[] {
  return [smbhFeature]
}

/* The expanding periodic box: always the tree, no block steps, analytic halos and the central cap with quasar feedback on; no wall, no dark-energy push and no inflow, since a closed box has nowhere to inflow from. The fate picks its a(t). */
function cosmosFeatures(fate: Fate): Feature[] {
  return [cosmosBangFeature, createCosmosFeature(fate), ...haloFeatureSlot(), pressureFeature, collisionsFeature, dustCapFeature, accretionFeature, coolingFeature, starFormationFeature, discStarFormationFeature]
}

export function createGameRegion(seed: number, options: GameRegionOptions = {}): Region {
  const off = new Set(options.disable ?? [])
  const cosmos = options.cosmos ?? COSMOS_BY_DEFAULT
  const region = new Region(seed, GAME_SIM, {
    solver: new AutoGravity(cosmos ? 0 : TREE_THRESHOLD, GAME_SIM.theta, {
      threads: options.threads,
      spin: options.spin,
      parallelMinMassive: options.parallelMinMassive,
    }),
    blocks: GRAVITY.blockSteps && !cosmos ? { eta: GRAVITY.eta, maxRung: GRAVITY.maxRung, speedEta: GRAVITY.speedEta } : null,
  })
  const halos = cosmos || (options.halos ?? HALOS.enabled)
  const capOn = cosmos || (options.smbh ?? options.halos ?? SMBH.enabled)
  const features: Feature[] = cosmos
    ? cosmosFeatures(options.fate ?? 'lambda')
    : [
        cosmicBangFeature,
        ...(halos ? haloFeatureSlot() : []),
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
  if (options.binaries ?? BINARY.enabled) {
    features.push(binariesFeature)
  }
  if (capOn) {
    features.push(...capFeatureSlot())
  }
  for (const feature of features) {
    if (!off.has(feature.id)) {
      region.install(feature)
    }
  }
  if (options.keepBirthMass ?? STAR_GROWTH.keepBirthMass) {
    region.state(STAR_GROWTH_ID, () => true)
  }
  region.state(ENVELOPE_ESCAPES_ID, () => options.envelopeEscapes ?? STELLAR.envelopeEscapes)
  if (options.quasar === true || cosmos) {
    region.state(QUASAR_ID, () => true)
  }
  return region
}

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

type FrameArrays = Pick<
  FrameData,
  | 'id'
  | 'kind'
  | 'x'
  | 'y'
  | 'vx'
  | 'vy'
  | 'radius'
  | 'mass'
  | 'flags'
  | 'age'
  | 'life'
  | 'sysId'
  | 'sysMask'
  | 'sysCut'
  | 'rogueIdx'
  | 'pairStage'
  | 'pairMassA'
  | 'pairMassB'
  | 'pairSep'
  | 'holeState'
>

const MAX_STEPS_PER_TICK = 128
const FRAME_POOL_LIMIT = 3
const ACCUMULATOR_EPSILON = 1e-12
const SMOOTHING_MS = 1000
const FRAME_HZ = 60
const FAST_FRAME_HZ = 30
const FAST_FRAME_ABOVE = 16
const SLICE_MS = 8
const SAVE_MIN_SIM_S = 30
const COLLISIONS_STATE = 'collisions'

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
    pairStage: new Uint8Array(capacity),
    pairMassA: new Float32Array(capacity),
    pairMassB: new Float32Array(capacity),
    pairSep: new Float32Array(capacity),
    holeState: new Uint8Array(capacity),
  }
}

function allocateFrame(capacity: number): FrameData {
  return {
    time: 0,
    epochTime: 0,
    steps: 0,
    epoch: 'singularity',
    speed: 0,
    effectiveSpeed: 0,
    dustCount: 0,
    dustCap: 0,
    period: 0,
    originX: 0,
    originY: 0,
    hubble: 0,
    scale: 1,
    fateEnd: null,
    count: 0,
    events: [],
    halos: new Float32Array(0),
    ...allocateArrays(capacity),
  }
}

export interface TickLoop {
  stop(): void
}

function frameIntervalMs(speed: number): number {
  return 1000 / (speed > FAST_FRAME_ABOVE ? FAST_FRAME_HZ : FRAME_HZ)
}

export function startTickLoop(host: SimHost, emit: (result: TickResult) => void, emitSave?: (save: WorkerSave) => void): TickLoop {
  const channel = typeof MessageChannel === 'undefined' ? null : new MessageChannel()
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false
  let last = performance.now()
  let nextFrameAt = last

  const yieldNow = (): void => {
    if (channel !== null) {
      channel.port2.postMessage(null)
    } else {
      timer = setTimeout(pump, 0)
    }
  }

  host.anchor(last)

  const pump = (): void => {
    timer = null
    if (stopped) {
      return
    }
    const now = performance.now()
    const realMs = now - last
    last = now
    const backlog = host.advance(realMs, SLICE_MS)
    const postedAt = performance.now()
    const saving = emitSave !== undefined && host.wantsSave(postedAt)
    if (saving || now >= nextFrameAt) {
      emit(host.snapshot(postedAt))
      nextFrameAt = Math.max(nextFrameAt + frameIntervalMs(host.speed), now)
    }
    if (saving) {
      emitSave(host.takeSave(postedAt))
    }
    if (backlog) {
      yieldNow()
      return
    }
    const untilFrame = nextFrameAt - performance.now()
    timer = setTimeout(pump, Math.max(0, Math.min(untilFrame, host.msUntilNextStep())))
  }

  if (channel !== null) {
    channel.port1.onmessage = (): void => {
      pump()
    }
  }
  yieldNow()

  return {
    stop: () => {
      stopped = true
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      channel?.port1.close()
      channel?.port2.close()
    },
  }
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
    const given = Object.keys(resume.snapshot.components).sort()
    if (expected.join() !== given.join()) {
      throw new Error(`save feature components [${given.join(', ')}] differ from this universe [${expected.join(', ')}]`)
    }
    this.region.restore(resume.snapshot)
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
    this.fillFrame(frame)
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
    frame.pairStage.fill(0, 0, n)
    frame.pairMassA.fill(0, 0, n)
    frame.pairMassB.fill(0, 0, n)
    frame.pairSep.fill(0, 0, n)
    frame.holeState.fill(0, 0, n)
    fillHoleStates(this.region, frame.holeState)
    frame.halos = haloFrame(this.region)
    if (this.region.hasComponent(BINARY_COMPONENT)) {
      for (let i = 0; i < n; i++) {
        const pair = pairFrameOf(this.region, bodies.id[i])
        if (pair !== undefined) {
          frame.pairStage[i] = pair.stage
          frame.pairMassA[i] = pair.mA
          frame.pairMassB[i] = pair.mB
          frame.pairSep[i] = pair.sep
        }
      }
    }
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
    this.fillBox(frame)
  }

  private fillBox(frame: FrameData): void {
    frame.period = 0
    frame.originX = 0
    frame.originY = 0
    frame.hubble = 0
    frame.scale = 1
    frame.fateEnd = fateEndOf(this.region)
    if (!this.region.installed.includes(COSMOS_ID) || bangEpoch(this.region) !== 'cosmos') {
      return
    }
    const box = cosmosState(this.region).box
    frame.period = box.size
    frame.originX = box.lowX
    frame.originY = box.lowY
    frame.hubble = this.region.cosmic?.hubble(this.region.epochTime()) ?? 0
    frame.scale = this.region.cosmic?.scale(this.region.epochTime()) ?? 1
  }
}
