import { SIM } from '../config'
import { Bodies, type BodyInit } from '../sim/bodies'
import { DirectGravity, potentialEnergy, type GravitySolver } from '../sim/gravity'
import { drift, kick } from '../sim/integrator'
import type { Period } from '../sim/period'
import type { BlockSettings } from '../sim/blockSteps'
import { Rng } from '../sim/rng'
import type { CivLoop } from './civClock'
import type { Command, StampedCommand } from './commands'
import { ComponentTable } from './components'
import type { Feature, SettingDef } from './feature'
import { EventBus } from './events'
import { CORE_KINDS, KindRegistry } from './kinds'
import { InteractionTable } from './interactions'
import type { Snapshot } from './snapshot'
import { Scheduler, type ForceField, type StepProfiler } from './systems'
import { resetSchedule, stepBlocks, stepCosmic } from './regionIntegrate'

/* An expanding periodic frame: H(t) and a(t) are pure functions of epoch time; `settle` wraps bodies into the box at time t and sets up the solver; `period` is the box the bodies were last settled into; `halted`, when present and true, means the universe has ended and the region no longer steps. */
export interface CosmicFrame {
  hubble(t: number): number
  scale(t: number): number
  settle(region: Region, t: number): void
  period(region: Region): Period
  halted?: (region: Region) => boolean
}

export interface RegionConfig {
  G: number
  dt: number
  softening: number
}

type AnyCommandHandler = (region: Region, command: Command) => void

function gravityLabel(solver: GravitySolver): string {
  const mode = (solver as GravitySolver & { lastMode?: string }).lastMode
  return mode === undefined ? 'gravity' : `gravity:${mode}`
}
export class Region {
  readonly bodies = new Bodies()
  readonly rng: Rng
  readonly config: RegionConfig
  private seedValue: number
  time = 0
  steps = 0
  epochElapsed = 0
  physicsEnabled = true
  readonly events: EventBus
  readonly kinds = new KindRegistry()
  readonly interactions = new InteractionTable()
  readonly scheduler = new Scheduler()
  solver: GravitySolver
  readonly forces: ForceField[] = []
  readonly featureState: Record<string, unknown> = {}
  readonly commandLog: StampedCommand[] = []
  readonly installed: string[] = []
  readonly settings: SettingDef[] = []
  profiler: StepProfiler | null = null
  cosmic: CosmicFrame | null = null
  civ: CivLoop | null = null
  logLimit: number | null = null

  private readonly components = new Map<string, ComponentTable<unknown>>()
  private readonly commandHandlers = new Map<string, AnyCommandHandler>()
  private readonly yearKeyedTypes = new Set<string>()
  private pending: StampedCommand[] = []
  accelDirty = true
  readonly blocks: BlockSettings | null
  stepPhase = 0
  maskScratch = new Uint8Array(0)
  rungScratch = new Uint8Array(0)
  gxScratch = new Float64Array(0)
  gyScratch = new Float64Array(0)

  constructor(seed: number, config: RegionConfig = SIM, options: { solver?: GravitySolver; blocks?: BlockSettings | null } = {}) {
    this.seedValue = seed
    this.rng = new Rng(seed)
    this.config = config
    this.solver = options.solver ?? new DirectGravity()
    this.blocks = options.blocks ?? null
    if (this.blocks !== null && this.solver.computeDue === undefined) {
      throw new Error('block steps need a gravity solver with computeDue')
    }
    this.events = new EventBus(() => this.time)
    for (const def of CORE_KINDS) {
      this.kinds.register(def)
    }
  }

  get seed(): number {
    return this.seedValue
  }

  epochTime(): number {
    return this.epochElapsed
  }

  period(): Period | null {
    return this.cosmic === null ? null : this.cosmic.period(this)
  }

  startEpoch(): void {
    this.epochElapsed = 0
    this.scheduler.resetAccumulators()
    this.civ?.anchor(this.steps)
  }

  install(feature: Feature): this {
    if (this.installed.includes(feature.id)) {
      throw new Error(`Feature ${feature.id} is already installed`)
    }
    for (const dep of feature.dependsOn ?? []) {
      if (!this.installed.includes(dep)) {
        throw new Error(`Feature ${feature.id} requires ${dep}`)
      }
    }
    for (const kind of feature.kinds ?? []) {
      this.kinds.register(kind)
    }
    for (const name of feature.components ?? []) {
      if (this.components.has(name)) {
        throw new Error(`Component ${name} is already registered`)
      }
      this.components.set(name, new ComponentTable<unknown>(name))
    }
    for (const system of feature.systems ?? []) {
      this.scheduler.add(system)
    }
    for (const force of feature.forces ?? []) {
      this.forces.push(force)
    }
    for (const link of feature.interactions ?? []) {
      this.interactions.set(link.a, link.b, link.handler)
    }
    for (const [type, handler] of Object.entries(feature.commands ?? {})) {
      if (!handler) {
        continue
      }
      if (this.commandHandlers.has(type)) {
        throw new Error(`Command ${type} already has a handler`)
      }
      this.commandHandlers.set(type, handler as unknown as AnyCommandHandler)
    }
    for (const type of feature.yearKeyed ?? []) {
      this.yearKeyedTypes.add(type)
    }
    this.settings.push(...(feature.settings ?? []))
    this.installed.push(feature.id)
    feature.init?.(this)
    return this
  }

  state<T>(featureId: string, init: () => T): T {
    if (!Object.hasOwn(this.featureState, featureId)) {
      this.featureState[featureId] = init()
    }
    return this.featureState[featureId] as T
  }

  hasComponent(name: string): boolean {
    return this.components.has(name)
  }

  component<T>(name: string): ComponentTable<T> {
    const table = this.components.get(name)
    if (!table) {
      throw new Error(`Component ${name} is not registered`)
    }
    return table as ComponentTable<T>
  }

  addBody(init: BodyInit): number {
    const id = this.bodies.add(init)
    if (this.blocks !== null) {
      const phase = this.stepPhase
      const n = this.steps
      this.bodies.lastStep[this.bodies.count - 1] = phase === 2 ? n + 1 : n
      this.bodies.nextStep[this.bodies.count - 1] = phase === 0 ? n : n + 1
    }
    this.accelDirty = true
    return id
  }

  removeBody(index: number): void {
    const id = this.bodies.id[index]
    this.bodies.remove(index)
    for (const table of this.components.values()) {
      table.delete(id)
    }
    this.accelDirty = true
  }

  markAccelDirty(): void {
    this.accelDirty = true
  }

  hasCommand(type: string): boolean {
    return this.commandHandlers.has(type)
  }

  /* True for a command type a feature keys by world-year, while a civ loop runs to key it by. */
  yearKeyed(type: string): boolean {
    return this.civ !== null && this.yearKeyedTypes.has(type)
  }

  enqueue(command: Command): void {
    this.pending.push({ step: this.steps, command })
  }

  /* Keys a command by world-year. A year already ticked runs at the next one, and the log records the year it was given. */
  enqueueAt(command: Command, year: number): void {
    if (this.civ === null) {
      throw new Error('enqueueAt needs a civ loop')
    }
    this.pending.push({ step: this.steps, command, year: Math.max(year, this.civ.year()) })
  }

  nextCommandYear(): number {
    let next = Infinity
    for (const entry of this.pending) {
      if (entry.year !== undefined && entry.year < next) {
        next = entry.year
      }
    }
    return next
  }

  /* Runs the year-keyed commands with a key up to `year`, in (year, arrival) order, and returns how many ran. The civ loop calls it before each tick; the commands it enqueues wait for the next call. */
  applyCommandsAt(year: number): number {
    if (this.pending.length === 0) {
      return 0
    }
    const due: StampedCommand[] = []
    const rest: StampedCommand[] = []
    for (const entry of this.pending) {
      if (entry.year !== undefined && entry.year <= year) {
        due.push(entry)
      } else {
        rest.push(entry)
      }
    }
    if (due.length === 0) {
      return 0
    }
    this.pending = rest
    due.sort((a, b) => (a.year as number) - (b.year as number))
    this.dispatch(due)
    return due.length
  }

  limitLog(max: number): void {
    this.logLimit = max
    this.trimLog()
  }

  scheduleCommands(log: StampedCommand[]): void {
    for (const entry of log) {
      this.pending.push(structuredClone(entry))
    }
  }

  computeAccelerations(): void {
    const profiler = this.profiler
    if (profiler !== null) {
      profiler.begin('gravity')
    }
    this.solver.compute(this.bodies, this.config.G, this.config.softening)
    if (profiler !== null) {
      profiler.end(gravityLabel(this.solver))
      profiler.begin('forces')
    }
    for (const force of this.forces) {
      force.apply(this)
    }
    if (profiler !== null) {
      profiler.end('forces')
    }
    this.accelDirty = false
  }

  halted(): boolean {
    return this.cosmic !== null && this.cosmic.halted !== undefined && this.cosmic.halted(this)
  }

  step(): void {
    if (this.halted()) {
      return
    }
    const civ = this.civ
    if (civ !== null) {
      const to = civ.yearAt(this.steps + 1)
      if (to !== null) {
        civ.runTo(to)
      }
    }
    const profiler = this.profiler
    if (profiler !== null) {
      profiler.begin('commands')
    }
    this.applyDueCommands()
    if (profiler !== null) {
      profiler.end('commands')
    }
    const { dt } = this.config
    this.scheduler.run(this, 'pre', dt, profiler)
    if (this.physicsEnabled && this.cosmic !== null) {
      stepCosmic(this, dt, this.cosmic, profiler)
    } else if (this.physicsEnabled && this.blocks !== null) {
      stepBlocks(this, dt, profiler)
    } else if (this.physicsEnabled) {
      if (this.accelDirty) {
        this.computeAccelerations()
      }
      if (profiler !== null) {
        profiler.begin('integrate')
      }
      kick(this.bodies, dt / 2)
      drift(this.bodies, dt)
      if (profiler !== null) {
        profiler.end('integrate')
      }
      this.scheduler.run(this, 'afterDrift', dt, profiler)
      this.computeAccelerations()
      if (profiler !== null) {
        profiler.begin('integrate')
      }
      kick(this.bodies, dt / 2)
      if (profiler !== null) {
        profiler.end('integrate')
      }
    } else if (this.blocks !== null) {
      resetSchedule(this)
    }
    this.stepPhase = 2
    this.scheduler.run(this, 'post', dt, profiler)
    const n = this.bodies.count
    const age = this.bodies.age
    for (let i = 0; i < n; i++) {
      age[i] += dt
    }
    this.time += dt
    this.epochElapsed += dt
    this.steps++
    this.stepPhase = 0
  }

  totalEnergy(): number {
    const { G, softening } = this.config
    let energy = this.bodies.kineticEnergy() + potentialEnergy(this.bodies, G, softening, this.solver.kindSoftening ?? null)
    for (const force of this.forces) {
      if (force.potential) {
        energy += force.potential(this)
      }
    }
    return energy
  }

  snapshot(): Snapshot {
    const components: Record<string, [number, unknown][]> = {}
    for (const [name, table] of this.components) {
      components[name] = table.exportState()
    }
    return {
      version: 1,
      seed: this.seedValue,
      rngState: this.rng.getState(),
      time: this.time,
      epochElapsed: this.epochElapsed,
      steps: this.steps,
      physicsEnabled: this.physicsEnabled,
      accelDirty: this.accelDirty,
      bodies: this.bodies.exportState(),
      components,
      scheduler: this.scheduler.exportState(),
      featureState: structuredClone(this.featureState),
      commandLog: structuredClone(this.commandLog),
      pending: structuredClone(this.pending),
    }
  }

  restore(s: Snapshot, keepFreshFeatureState = false): void {
    if (s.version !== 1) {
      throw new Error(`Unsupported snapshot version ${s.version}`)
    }
    const copy = structuredClone(s)
    for (const name of Object.keys(copy.components)) {
      if (!this.components.has(name)) {
        throw new Error(`Snapshot component ${name} is not registered in this region`)
      }
    }
    this.seedValue = copy.seed
    this.rng.setState(copy.rngState)
    this.time = copy.time
    this.epochElapsed = copy.epochElapsed ?? 0
    this.steps = copy.steps
    this.physicsEnabled = copy.physicsEnabled
    this.accelDirty = copy.accelDirty
    this.bodies.importState(copy.bodies)
    this.stepPhase = 0
    if (this.blocks !== null && copy.bodies.arrays.rung === undefined) {
      for (let i = 0; i < this.bodies.count; i++) {
        this.bodies.lastStep[i] = this.steps
        this.bodies.nextStep[i] = this.steps + 1
      }
    }
    for (const [name, table] of this.components) {
      table.importState(copy.components[name] ?? [])
    }
    this.scheduler.importState(copy.scheduler)
    const fresh = keepFreshFeatureState ? { ...this.featureState } : {}
    for (const key of Object.keys(this.featureState)) {
      delete this.featureState[key]
    }
    Object.assign(this.featureState, copy.featureState)
    for (const [key, value] of Object.entries(fresh)) {
      if (!Object.hasOwn(copy.featureState, key)) {
        this.featureState[key] = value
      }
    }
    this.commandLog.length = 0
    this.commandLog.push(...copy.commandLog)
    this.pending = copy.pending
    this.events.clear()
  }

  private applyDueCommands(): void {
    const due: StampedCommand[] = []
    const rest: StampedCommand[] = []
    for (const entry of this.pending) {
      if (entry.year === undefined && entry.step <= this.steps) {
        due.push(entry)
      } else {
        rest.push(entry)
      }
    }
    this.pending = rest
    this.dispatch(due)
  }

  private dispatch(due: StampedCommand[]): void {
    for (const entry of due) {
      const handler = this.commandHandlers.get(entry.command.type)
      if (!handler) {
        throw new Error(`Unknown command type ${entry.command.type}`)
      }
      this.commandLog.push(entry)
      this.trimLog()
      handler(this, entry.command)
    }
  }

  private trimLog(): void {
    const limit = this.logLimit
    if (limit !== null && this.commandLog.length > limit) {
      this.commandLog.splice(0, this.commandLog.length - limit)
    }
  }
}
