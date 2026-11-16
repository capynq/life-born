import { BANG, SIM } from '../config'
import { planBigBang } from './bang'
import { Bodies, type BodyInit, Kind } from './bodies'
import { EventQueue } from './events'
import { DirectGravity, potentialEnergy, type GravitySolver } from './gravity'
import { drift, kick } from './integrator'
import { Rng } from './rng'

export interface SimConfig {
  G: number
  dt: number
  softening: number
  halo?: { velocity: number; coreRadius: number }
}

export type Epoch = 'singularity' | 'inflation' | 'cosmos'

interface Inflation {
  ids: Uint32Array
  tx: Float64Array
  ty: Float64Array
  fvx: Float64Array
  fvy: Float64Array
  elapsed: number
  duration: number
}

const BANG_SPAWN_RADIUS = 0.5
const POSITION_EPSILON = 1e-6

function easeOutCubic(t: number): number {
  const inv = 1 - t
  return 1 - inv * inv * inv
}

function addHaloAcceleration(b: Bodies, halo: { velocity: number; coreRadius: number }): void {
  const n = b.count
  const x = b.x
  const y = b.y
  const ax = b.ax
  const ay = b.ay
  const v2 = halo.velocity * halo.velocity
  const rc2 = halo.coreRadius * halo.coreRadius
  for (let i = 0; i < n; i++) {
    const f = -v2 / (x[i] * x[i] + y[i] * y[i] + rc2)
    ax[i] += f * x[i]
    ay[i] += f * y[i]
  }
}

function haloPotentialEnergy(b: Bodies, halo: { velocity: number; coreRadius: number }): number {
  const rc2 = halo.coreRadius * halo.coreRadius
  const halfV2 = 0.5 * halo.velocity * halo.velocity
  let u = 0
  for (let i = 0; i < b.count; i++) {
    u += b.mass[i] * halfV2 * Math.log(b.x[i] * b.x[i] + b.y[i] * b.y[i] + rc2)
  }
  return u
}

export class World {
  bodies: Bodies = new Bodies()
  rng: Rng
  config: SimConfig
  solver: GravitySolver
  time = 0
  steps = 0
  epoch: Epoch = 'singularity'
  readonly events = new EventQueue()
  private accelDirty = true
  private inflation: Inflation | null = null

  constructor(seed: number, config: SimConfig = SIM, solver: GravitySolver = new DirectGravity()) {
    this.rng = new Rng(seed)
    this.config = config
    this.solver = solver
  }

  addBody(init: BodyInit): number {
    if (this.epoch === 'singularity') {
      this.epoch = 'cosmos'
    }
    const id = this.bodies.add(init)
    this.accelDirty = true
    return id
  }

  removeBody(index: number): void {
    this.bodies.remove(index)
    this.accelDirty = true
  }

  bang(count: number = BANG.initialDust): boolean {
    if (this.epoch !== 'singularity' || this.bodies.count !== 0) {
      return false
    }
    const { G, halo } = this.config
    const plan = planBigBang(this.rng, count, G, halo)
    const ids = new Uint32Array(count)
    for (let i = 0; i < count; i++) {
      const tx = plan.tx[i]
      const ty = plan.ty[i]
      const r = Math.hypot(tx, ty)
      const scale = r > POSITION_EPSILON ? BANG_SPAWN_RADIUS / r : 0
      ids[i] = this.bodies.add({ kind: Kind.Dust, x: tx * scale, y: ty * scale, mass: 1 })
    }
    this.inflation = {
      ids,
      tx: plan.tx,
      ty: plan.ty,
      fvx: plan.vx,
      fvy: plan.vy,
      elapsed: 0,
      duration: BANG.inflationDuration,
    }
    this.events.push({ type: 'bang', time: this.time, count })
    this.epoch = 'inflation'
    this.accelDirty = true
    return true
  }

  computeAccelerations(): void {
    this.solver.compute(this.bodies, this.config.G, this.config.softening)
    if (this.config.halo) {
      addHaloAcceleration(this.bodies, this.config.halo)
    }
    this.accelDirty = false
  }

  step(): void {
    if (this.epoch === 'cosmos') {
      this.stepCosmos()
      return
    }
    if (this.epoch === 'inflation' && this.inflation) {
      this.stepInflation(this.inflation)
      return
    }
    this.time += this.config.dt
    this.steps++
  }

  totalEnergy(): number {
    const { G, softening, halo } = this.config
    let energy = this.bodies.kineticEnergy() + potentialEnergy(this.bodies, G, softening)
    if (halo) {
      energy += haloPotentialEnergy(this.bodies, halo)
    }
    return energy
  }

  private stepInflation(inflation: Inflation): void {
    const { dt } = this.config
    const { bodies } = this
    inflation.elapsed += dt
    const e = easeOutCubic(Math.min(1, inflation.elapsed / inflation.duration))
    for (let k = 0; k < inflation.ids.length; k++) {
      const index = bodies.indexOf(inflation.ids[k])
      if (index < 0) continue
      bodies.x[index] = inflation.tx[k] * e
      bodies.y[index] = inflation.ty[k] * e
      bodies.vx[index] = 0
      bodies.vy[index] = 0
    }
    const n = bodies.count
    const age = bodies.age
    for (let i = 0; i < n; i++) {
      age[i] += dt
    }
    this.time += dt
    this.steps++
    if (inflation.elapsed >= inflation.duration) {
      this.finishInflation(inflation)
    }
  }

  private finishInflation(inflation: Inflation): void {
    const { bodies } = this
    for (let k = 0; k < inflation.ids.length; k++) {
      const index = bodies.indexOf(inflation.ids[k])
      if (index < 0) continue
      bodies.x[index] = inflation.tx[k]
      bodies.y[index] = inflation.ty[k]
      bodies.vx[index] = inflation.fvx[k]
      bodies.vy[index] = inflation.fvy[k]
    }
    this.inflation = null
    this.epoch = 'cosmos'
    this.accelDirty = true
    this.events.push({ type: 'inflationEnd', time: this.time })
  }

  private stepCosmos(): void {
    const { dt } = this.config
    if (this.accelDirty) {
      this.computeAccelerations()
    }
    kick(this.bodies, dt / 2)
    drift(this.bodies, dt)
    this.computeAccelerations()
    kick(this.bodies, dt / 2)
    const n = this.bodies.count
    const age = this.bodies.age
    for (let i = 0; i < n; i++) {
      age[i] += dt
    }
    this.time += dt
    this.steps++
  }
}
