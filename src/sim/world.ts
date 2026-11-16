import { SIM } from '../config'
import { Bodies, type BodyInit } from './bodies'
import { DirectGravity, potentialEnergy, type GravitySolver } from './gravity'
import { drift, kick } from './integrator'
import { Rng } from './rng'

export interface SimConfig {
  G: number
  dt: number
  softening: number
}

export class World {
  bodies: Bodies = new Bodies()
  rng: Rng
  config: SimConfig
  solver: GravitySolver
  time = 0
  steps = 0
  private accelDirty = true

  constructor(seed: number, config: SimConfig = SIM, solver: GravitySolver = new DirectGravity()) {
    this.rng = new Rng(seed)
    this.config = config
    this.solver = solver
  }

  addBody(init: BodyInit): number {
    const id = this.bodies.add(init)
    this.accelDirty = true
    return id
  }

  removeBody(index: number): void {
    this.bodies.remove(index)
    this.accelDirty = true
  }

  computeAccelerations(): void {
    this.solver.compute(this.bodies, this.config.G, this.config.softening)
    this.accelDirty = false
  }

  step(): void {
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

  totalEnergy(): number {
    const { G, softening } = this.config
    return this.bodies.kineticEnergy() + potentialEnergy(this.bodies, G, softening)
  }
}
