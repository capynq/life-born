import { SIM } from '../config'
import { Bodies, type BodyInit } from '../sim/bodies'
import { DirectGravity, potentialEnergy, type GravitySolver } from '../sim/gravity'
import { cosmicDrift, cosmicKick, drift, kick } from '../sim/integrator'
import type { Period } from '../sim/period'
import { alignedRung, gravityRung, type BlockSettings } from '../sim/blockSteps'
import { Rng } from '../sim/rng'
import type { Command, StampedCommand } from './commands'
import { ComponentTable } from './components'
import type { Feature, SettingDef } from './feature'
import { EventBus } from './events'
import { CORE_KINDS, KindRegistry } from './kinds'
import { InteractionTable } from './interactions'
import type { Snapshot } from './snapshot'
import { Scheduler, type ForceField, type StepProfiler } from './systems'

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
  private epochElapsed = 0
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

  private readonly components = new Map<string, ComponentTable<unknown>>()
  private readonly commandHandlers = new Map<string, AnyCommandHandler>()
  private pending: StampedCommand[] = []
  private accelDirty = true
  private readonly blocks: BlockSettings | null
  private stepPhase = 0
  private maskScratch = new Uint8Array(0)
  private rungScratch = new Uint8Array(0)
  private gxScratch = new Float64Array(0)
  private gyScratch = new Float64Array(0)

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

  enqueue(command: Command): void {
    this.pending.push({ step: this.steps, command })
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
      this.stepCosmic(dt, this.cosmic, profiler)
    } else if (this.physicsEnabled && this.blocks !== null) {
      this.stepBlocks(dt, profiler)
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
      this.resetSchedule()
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

  private stepCosmic(dt: number, cosmic: CosmicFrame, profiler: StepProfiler | null): void {
    if (this.blocks !== null) {
      throw new Error('block steps are not supported in the expanding box')
    }
    const t0 = this.epochElapsed
    cosmic.settle(this, t0)
    if (this.accelDirty) {
      this.computeAccelerations()
    }
    if (profiler !== null) {
      profiler.begin('integrate')
    }
    cosmicKick(this.bodies, dt / 2, cosmic.hubble(t0))
    cosmicDrift(this.bodies, dt, cosmic.hubble(t0 + dt / 2))
    cosmic.settle(this, t0 + dt)
    if (profiler !== null) {
      profiler.end('integrate')
    }
    this.scheduler.run(this, 'afterDrift', dt, profiler)
    this.computeAccelerations()
    if (profiler !== null) {
      profiler.begin('integrate')
    }
    cosmicKick(this.bodies, dt / 2, cosmic.hubble(t0 + dt))
    if (profiler !== null) {
      profiler.end('integrate')
    }
  }

  private resetSchedule(): void {
    const b = this.bodies
    const next = this.steps + 1
    for (let i = 0; i < b.count; i++) {
      b.lastStep[i] = next
      b.nextStep[i] = next
      b.rung[i] = 0
      b.touched[i] = 0
    }
    this.saveKickVelocities()
  }

  private stepBlocks(dt: number, profiler: StepProfiler | null): void {
    const n = this.steps
    this.noteVelocityEdits()
    if (this.accelDirty) {
      this.refreshStartKicks(n, profiler)
      this.accelDirty = false
    }
    if (profiler !== null) {
      profiler.begin('integrate')
    }
    kick(this.bodies, dt / 2)
    drift(this.bodies, dt)
    if (profiler !== null) {
      profiler.end('integrate')
    }
    this.saveKickVelocities()
    this.stepPhase = 1
    this.scheduler.run(this, 'afterDrift', dt, profiler)
    this.processBoundaries(n + 1, dt, profiler)
    this.accelDirty = false
  }

  private refreshStartKicks(n: number, profiler: StepProfiler | null): void {
    const b = this.bodies
    const count = b.count
    this.ensureScratch(count)
    const mask = this.maskScratch
    const { lastStep, nextStep, heldX, heldY, ax, ay } = b
    let any = false
    for (let i = 0; i < count; i++) {
      const on = lastStep[i] === n ? 1 : 0
      mask[i] = on
      any = any || on === 1
    }
    ax.fill(0, 0, count)
    ay.fill(0, 0, count)
    if (any) {
      if (profiler !== null) {
        profiler.begin('gravity')
      }
      this.dueGravity(mask, ax, ay)
      if (profiler !== null) {
        profiler.end('gravity')
      }
      for (let i = 0; i < count; i++) {
        if (mask[i] === 0) {
          continue
        }
        const scale = 2 ** b.rung[i]
        heldX[i] = ax[i]
        heldY[i] = ay[i]
        ax[i] *= scale
        ay[i] *= scale
        nextStep[i] = n + scale
      }
    }
    this.applyForces(profiler)
  }

  private processBoundaries(boundary: number, dt: number, profiler: StepProfiler | null): void {
    const b = this.bodies
    const count = b.count
    this.noteVelocityEdits()
    this.ensureScratch(count)
    const { mass, kind, evalMass, evalKind, lastStep, nextStep, rung, heldX, heldY, ax, ay, vx, vy, touched } = b
    const mask = this.maskScratch
    const gx = this.gxScratch
    const gy = this.gyScratch
    const newRung = this.rungScratch
    const settings = this.blocks as BlockSettings
    const halfDt = dt / 2
    let any = false
    for (let i = 0; i < count; i++) {
      const forced = mass[i] !== evalMass[i] || kind[i] !== evalKind[i] || touched[i] !== 0
      const on = forced || nextStep[i] <= boundary ? 1 : 0
      mask[i] = on
      any = any || on === 1
    }
    ax.fill(0, 0, count)
    ay.fill(0, 0, count)
    if (any) {
      if (profiler !== null) {
        profiler.begin('gravity')
      }
      this.dueGravity(mask, ax, ay)
      const cap = alignedRung(boundary, settings.maxRung)
      for (let i = 0; i < count; i++) {
        if (mask[i] === 0) {
          continue
        }
        gx[i] = ax[i]
        gy[i] = ay[i]
        const forced = mass[i] !== evalMass[i] || kind[i] !== evalKind[i] || touched[i] !== 0
        const speed2 = vx[i] * vx[i] + vy[i] * vy[i]
        const r = forced ? 0 : Math.min(gravityRung(gx[i] * gx[i] + gy[i] * gy[i], speed2, dt, this.config.softening, settings), cap)
        newRung[i] = r
        const scale = 2 ** r
        ax[i] = gx[i] * scale
        ay[i] = gy[i] * scale
      }
      if (profiler !== null) {
        profiler.end('gravity')
      }
    }
    this.applyForces(profiler)
    if (profiler !== null) {
      profiler.begin('integrate')
    }
    kick(b, halfDt)
    for (let i = 0; i < count; i++) {
      if (mask[i] === 0) {
        continue
      }
      const r = newRung[i]
      const length = 2 ** r
      const prev = boundary - lastStep[i]
      const oldLength = nextStep[i] - lastStep[i]
      if (prev !== length || oldLength !== prev) {
        vx[i] += halfDt * (gx[i] * (prev - length) - heldX[i] * (oldLength - prev))
        vy[i] += halfDt * (gy[i] * (prev - length) - heldY[i] * (oldLength - prev))
      }
      lastStep[i] = boundary
      nextStep[i] = boundary + length
      rung[i] = r
      heldX[i] = gx[i]
      heldY[i] = gy[i]
      evalMass[i] = mass[i]
      evalKind[i] = kind[i]
      touched[i] = 0
    }
    this.saveKickVelocities()
    if (profiler !== null) {
      profiler.end('integrate')
    }
  }

  private noteVelocityEdits(): void {
    const b = this.bodies
    const { vx, vy, kickVx, kickVy, touched } = b
    for (let i = 0; i < b.count; i++) {
      if (vx[i] !== kickVx[i] || vy[i] !== kickVy[i]) {
        touched[i] = 1
      }
    }
  }

  private saveKickVelocities(): void {
    const b = this.bodies
    const { vx, vy, kickVx, kickVy } = b
    for (let i = 0; i < b.count; i++) {
      kickVx[i] = vx[i]
      kickVy[i] = vy[i]
    }
  }

  private dueGravity(mask: Uint8Array, ax: Float64Array, ay: Float64Array): void {
    const solver = this.solver
    if (solver.computeDue === undefined) {
      throw new Error('block steps need a gravity solver with computeDue')
    }
    solver.computeDue(this.bodies, this.config.G, this.config.softening, mask, ax, ay)
  }

  private applyForces(profiler: StepProfiler | null): void {
    if (profiler !== null) {
      profiler.begin('forces')
    }
    for (const force of this.forces) {
      force.apply(this)
    }
    if (profiler !== null) {
      profiler.end('forces')
    }
  }

  private ensureScratch(count: number): void {
    if (this.maskScratch.length >= count) {
      return
    }
    const capacity = Math.max(count, this.bodies.capacity)
    this.maskScratch = new Uint8Array(capacity)
    this.rungScratch = new Uint8Array(capacity)
    this.gxScratch = new Float64Array(capacity)
    this.gyScratch = new Float64Array(capacity)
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

  restore(s: Snapshot): void {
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
    for (const key of Object.keys(this.featureState)) {
      delete this.featureState[key]
    }
    Object.assign(this.featureState, copy.featureState)
    this.commandLog.length = 0
    this.commandLog.push(...copy.commandLog)
    this.pending = copy.pending
    this.events.clear()
  }

  private applyDueCommands(): void {
    const due: StampedCommand[] = []
    const rest: StampedCommand[] = []
    for (const entry of this.pending) {
      if (entry.step <= this.steps) {
        due.push(entry)
      } else {
        rest.push(entry)
      }
    }
    this.pending = rest
    for (const entry of due) {
      const handler = this.commandHandlers.get(entry.command.type)
      if (!handler) {
        throw new Error(`Unknown command type ${entry.command.type}`)
      }
      this.commandLog.push(entry)
      handler(this, entry.command)
    }
  }
}
