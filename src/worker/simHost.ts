import { IMPACT_WATCH, WORLD } from '../config'
import { bangEpoch } from '../features/bang'
import { fateEndOf, type Fate } from '../features/fate'
import { handPreview } from '../features/hand/preview'
import { catchUpWorlds, requestLookBack, setWorldWatch } from '../features/worlds'
import type { Feature } from '../engine/feature'
import { Region } from '../engine/region'
import type { Command } from '../engine/commands'
import type { SimEvent } from '../engine/events'
import { AutoGravity } from '../sim/autoGravity'
import { YEARS_PER_GAME_SECOND } from '../systems/star'
import { CivPacer } from './civPacer'
import { createGameRegion } from './gameRegion'
import { toFeedRecords } from './feed'
import { fillFrame } from './frameData'
import { acquireFrame } from './host/framePool'
import { ImpactWatch } from './impactWatch'
import { SysTripsWatch } from './sysTrips'
import { COMMAND_LOG_KEEP, clampSpeed, PaceEase } from './pace'
import { Smoother } from './smoother'
import { Tempo } from './tempo'
import type { FrameData, FrameStats, FromWorker, ResumeState, TakenSave, ToWorker, WorldParams } from './protocol'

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
  fate?: Fate
  resume?: ResumeState
  autosaveMs?: number
  /* A test seam, installed before a resume restores: never reachable from the worker's init message. */
  extraFeatures?: Feature[]
  /* A test seam: feature ids left out of the game region (the hand's no-power identity). */
  disable?: string[]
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

/* The page's two transports open through here: a resumed universe holds its first autosave while the page arrives. */
export function openPageHost(options: SimHostOptions): OpenedHost {
  const opened = openSimHost(options)
  if (opened.ok && options.resume !== undefined) {
    opened.host.holdAutosave(performance.now())
  }
  return opened
}

export interface News {
  events: SimEvent[]
  records: FrameData['events']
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
/* The first autosave of a resumed universe waits this long: the page is still arriving, and the store already holds it. */
const RESUMED_SAVE_AFTER_MS = 3000
const COLLISIONS_STATE = 'collisions'
/* The ask hold (LB-9): 1 world-year per wall second, in game-s per second. */
const ASK_RATE = 1 / YEARS_PER_GAME_SECOND
/* The impact watch's ceiling (LB-129) within the lead of a watched fall, in game-s per second. */
const IMPACT_RATE = IMPACT_WATCH.yearsPerSecond / YEARS_PER_GAME_SECOND

export class SimHost {
  readonly region: Region
  speed = 1
  readonly pace = new PaceEase()
  /* Story's ship clock and run to a year (pacing data, out of saves and digests). */
  readonly tempo = new Tempo()
  private commanded = false
  readonly civPacer: CivPacer
  /* The page's watched impacts (pacing data, out of saves and digests): the rows of one host's coming hits and the hold before a watched fall. */
  readonly impacts = new ImpactWatch()
  /* The page's watched system's real in-system trips (LB-133 sysTrips): the same kind of data, derived from the civ world for the one system the page watches. */
  readonly trips = new SysTripsWatch()
  /* Set by setPace: a player is watching (the page is visible and no autopilot runs). Gates the ask hold and its ceiling; never part of sim state. */
  player = false
  private capped = false
  private lastCap = ASK_RATE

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
  private autosaveFrom = Number.NEGATIVE_INFINITY
  private lastSaveSteps = -1
  private lastSaveYear = Number.NEGATIVE_INFINITY
  private savedBefore: [number, number, boolean] = [-1, Number.NEGATIVE_INFINITY, false]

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
      fate: options.fate,
      disable: options.disable,
    })
    for (const feature of options.extraFeatures ?? []) {
      this.region.install(feature)
    }
    this.civPacer = new CivPacer(this.region)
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
    this.accumulator = this.civPacer.restoredAccumulator()
  }

  holdAutosave(atMs: number): void {
    this.autosaveFrom = atMs + RESUMED_SAVE_AFTER_MS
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
    /* New sim work since the last save: a step, or at slow rungs a civ tick between steps. */
    const year = this.civPacer.year ?? Number.NEGATIVE_INFINITY
    const progressed = this.region.steps > this.lastSaveSteps || this.tempo.moved(year, this.lastSaveYear, this.commanded)
    return this.autosaveMs > 0 && atMs >= this.autosaveFrom && atMs - this.lastSaveAt >= this.autosaveMs && progressed
  }

  takeSave(atMs: number = this.clock()): TakenSave {
    const { region } = this
    catchUpWorlds(region)
    const snapshot = region.snapshot()
    delete snapshot.featureState[COLLISIONS_STATE]
    this.saveRequested = false
    this.savedBefore = [this.lastSaveSteps, this.lastSaveYear, this.commanded]
    this.commanded = false
    this.lastSaveAt = atMs
    this.lastSaveSteps = region.steps
    this.lastSaveYear = this.civPacer.year ?? Number.NEGATIVE_INFINITY
    region.limitLog(COMMAND_LOG_KEEP)
    return {
      snapshot,
      host: { jetLastAt: [...this.jetLastAt] },
      steps: region.steps,
      time: region.time,
      epochTime: region.epochTime(),
      worldYear: this.civPacer.worldYear(region.epochTime(), bangEpoch(region) === 'singularity'),
    }
  }

  /* A save that could not be sent: the request is dropped and the next autosave waits its turn. What it would have carried counts as unsaved again, or a paused universe is never saved. */
  saveFailed(atMs: number): void {
    this.saveRequested = false
    this.lastSaveAt = atMs
    const [steps, year, commanded] = this.savedBefore
    this.lastSaveSteps = steps
    this.lastSaveYear = year
    this.commanded ||= commanded
  }

  get gravityThreads(): number {
    return (this.region.solver as AutoGravity).helperCount
  }

  get gravityPooled(): number {
    return (this.region.solver as AutoGravity).pooledEvaluations
  }

  /* A message that moves the ceiling's inputs (speed, pace, the watch) first records a ceiling already in force, so the ease restarts from it when it lifts even if no advance has run since it began. */
  private latchCeiling(): void {
    const cap = this.ceiling()
    if (cap < Infinity && !this.capped && clampSpeed(this.speed) * this.pace.scale > cap) {
      this.capped = true
      this.lastCap = cap
    }
  }

  /* Applies a message; a query (the hand's preview) gets its answer back, to post at once. */
  handle(message: ToWorker): FromWorker | null {
    if (message.type === 'setSpeed' || message.type === 'setPace' || message.type === 'watchImpacts') {
      this.latchCeiling()
    }
    switch (message.type) {
      case 'command':
        this.enqueue(message.command)
        return null
      case 'handPreview': {
        const rate = clampSpeed(this.speed) * this.paceScaleNow
        const target = { hostId: message.hostId, sysId: message.sysId, slot: message.slot, moon: message.moon }
        return { type: 'handPreview', preview: handPreview(this.region, message.seq, message.power, target, message.arg ?? 0, rate) }
      }
      case 'setPace':
        this.pace.retarget(message.scale)
        if (message.now === true) {
          this.pace.settle()
        }
        this.player = message.player === true
        this.settleAtRest()
        return null
      case 'setSpeed':
        this.speed = clampSpeed(message.speed)
        this.settleAtRest()
        return null
      case 'recycle':
        if (this.pool.length < FRAME_POOL_LIMIT) {
          this.pool.push(message.frame)
        }
        return null
      case 'save':
        this.saveRequested = true
        return null
      case 'autosave':
        this.autosaveMs = Math.max(0, message.ms)
        return null
      case 'watchWorld':
        setWorldWatch(this.region, message.world)
        return null
      case 'worldLookBack':
        requestLookBack(this.region, message.civ)
        return null
      case 'watchImpacts':
        this.impacts.set(message.hostId, message.slot, message.armed)
        return null
      case 'watchTrips':
        this.trips.set(message.sysId)
        return null
      case 'rest':
      case 'runTo':
        if (this.tempo.take(message, this.civPacer.yearNow())) {
          /* A change of tempo keeps none of the game time the old one had gathered. */
          this.accumulator = this.civPacer.restoredAccumulator()
        }
        return null
      case 'init':
        return null
    }
  }

  /* A paused or resting clock takes a new pace with no ease, so the first steps after it never run faster than the rate then told. */
  private settleAtRest(): void {
    if (this.speed === 0) {
      this.pace.settle()
    }
  }

  private enqueue(command: Command): void {
    this.commanded = true
    const { civ } = this.region
    if (civ !== null && this.region.yearKeyed(command.type)) {
      this.region.enqueueAt(command, civ.year())
    } else {
      this.region.enqueue(command)
    }
  }

  /* The rate cap in game-s per second: 1 yr/s while a player is present and an ask is open, and the same within the lead of a watched fall (LB-129), else none. */
  private ceiling(): number {
    const ask = this.player && this.civPacer.asking ? ASK_RATE : Infinity
    return this.impacts.holdKey(this.region, this.player) >= 0 ? Math.min(ask, IMPACT_RATE) : ask
  }

  /* The pace scale the clock runs at now: the ease, under the ask ceiling (design 1.4: a ceiling over the ease, never a retarget). */
  get paceScaleNow(): number {
    const speed = clampSpeed(this.speed)
    const cap = this.ceiling()
    return speed > 0 && cap < Infinity ? Math.min(this.pace.scale, cap / speed) : this.pace.scale
  }

  /* The paced rate for this slice of real time. When the last ask closes, the ceiling lifts and the ease starts again from it toward the goal it kept. */
  private pacedRate(rate: number, elapsedReal: number): number {
    const eased = rate * this.pace.advance(elapsedReal)
    const cap = this.ceiling()
    if (this.capped && cap === Infinity) {
      this.capped = false
      if (rate > 0) {
        this.pace.restartFrom(this.lastCap / rate)
        return Math.min(eased, rate * this.pace.scale)
      }
    }
    if (eased > cap) {
      this.capped = true
      this.lastCap = cap
      return cap
    }
    this.capped = false
    return eased
  }

  advance(realMs: number, budgetMs: number = this.budgetMs): boolean {
    const { region } = this
    const dt = region.config.dt
    const rate = this.tempo.asked(clampSpeed(this.speed))
    const elapsedReal = Math.max(0, realMs)
    const stepCap = this.maxStepsPerTick * dt
    const paced = this.tempo.active ? Math.min(rate, this.ceiling()) : this.pacedRate(rate, elapsedReal)

    this.accumulator = Math.min(paced === Infinity ? stepCap : this.accumulator + (elapsedReal / 1000) * paced, stepCap)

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
      if (this.civPacer.year === null && this.civPacer.yearNow() >= this.tempo.hold(Infinity)) {
        break
      }
      if (!this.civPacer.beforeStep(this.player, this.tempo.hold(this.impacts.holdYear(region, this.player)))) {
        this.accumulator = this.civPacer.restoredAccumulator()
        break
      }
      region.step()
      this.tempo.meet(region)
      this.accumulator -= dt
      steps++
    }
    if (rate > 0 && fateEndOf(region) === null && !this.civPacer.catchUp(this.accumulator, this.player, this.tempo.hold(this.impacts.holdYear(region, this.player)))) {
      this.accumulator = this.civPacer.restoredAccumulator()
    }
    this.tempo.note(this.civPacer.yearNow(), region.civ?.yearAt(region.steps + 1) ?? null)
    this.busyMsTotal += this.clock() - start
    this.stepsTotal += steps
    if (fateEndOf(region) !== null) {
      this.accumulator = 0
      return false
    }
    return rate > 0 && !this.tempo.holding && this.accumulator >= dt - ACCUMULATOR_EPSILON
  }

  anchor(atMs: number): void {
    this.postedWallMs = atMs
    this.postedSimTime = this.worldClock()
  }

  /* The world clock in game-s: step time plus the civ ticks that have run past the last step. Without a civ loop it is region.time. */
  private worldClock(): number {
    return this.region.time + this.civPacer.partialGameSeconds()
  }

  msUntilNextStep(): number {
    const rate = this.tempo.rateNow(clampSpeed(this.speed), this.ceiling(), this.paceScaleNow)
    if (rate <= 0 || fateEndOf(this.region) !== null) {
      return Infinity
    }
    return Math.max(0, ((this.region.config.dt - this.accumulator) / rate) * 1000)
  }

  /* The part of a frame that writes: the events leave their queue, and the jet times a save carries move on. */
  drainNews(): News {
    const events = this.region.events.drain()
    const records = toFeedRecords(events, this.jetLastAt, this.windLastAt)
    for (const event of events) {
      if (event.type === 'holesMerged') {
        this.jetLastAt.delete(event.lostId)
        this.windLastAt.delete(event.lostId)
      }
    }
    return { events, records }
  }

  snapshot(atMs: number = this.virtualWallMs, news: News = this.drainNews()): TickResult {
    const { region } = this
    const frame = acquireFrame(this.pool, region.bodies.count)
    fillFrame(this.region, frame)
    frame.events = news.records
    frame.time = region.time
    frame.epochTime = region.epochTime()
    frame.steps = region.steps
    frame.epoch = bangEpoch(region)
    frame.speed = clampSpeed(this.speed)
    frame.paceScale = this.paceScaleNow
    this.impacts.fillFrame(region, frame, this.player)
    this.trips.fillFrame(region, frame)
    this.tempo.fillFrame(frame)
    frame.worldYear = this.civPacer.worldYear(frame.epochTime, frame.epoch === 'singularity')
    const wallMs = Math.max(0, atMs - this.postedWallMs)
    const clock = this.worldClock()
    const simSeconds = clock - this.postedSimTime
    const wallSeconds = wallMs / 1000
    const quantum = this.civPacer.active ? 1 / YEARS_PER_GAME_SECOND : region.config.dt
    const ceiling = this.tempo.rateNow(clampSpeed(this.speed), this.ceiling(), this.paceScaleNow) + quantum / wallSeconds
    const rawEffective = wallMs > 0 ? Math.min(ceiling, simSeconds / wallSeconds) : 0
    frame.effectiveSpeed = this.speedSmoother.push(rawEffective, wallMs)
    this.postedWallMs = atMs
    this.postedSimTime = clock
    const stepsThisTick = this.stepsTotal - this.postedSteps
    if (stepsThisTick > 0) {
      this.stepMs = (this.busyMsTotal - this.postedBusyMs) / stepsThisTick
    }
    this.postedSteps = this.stepsTotal
    this.postedBusyMs = this.busyMsTotal

    return {
      frame,
      events: news.events,
      stats: {
        stepMs: this.stepMs,
        stepsThisTick,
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
}
