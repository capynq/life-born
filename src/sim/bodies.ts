import { RADIUS_FACTOR } from '../config'

export const Kind = { Dust: 0, Planet: 1, Star: 2, BlackHole: 3, Comet: 4 } as const
export type Kind = (typeof Kind)[keyof typeof Kind]

export const Flag = { Icy: 1 } as const

export interface BodyInit {
  kind: Kind
  x: number
  y: number
  vx?: number
  vy?: number
  mass: number
  radius?: number
  seed?: number
  water?: number
  tilt?: number
  spin?: number
  flags?: number
}

export function radiusFor(kind: Kind, mass: number): number {
  return RADIUS_FACTOR[kind] * Math.cbrt(mass)
}

export class Bodies {
  count = 0
  capacity: number
  id: Uint32Array
  kind: Uint8Array
  flags: Uint8Array
  seed: Uint32Array
  x: Float64Array
  y: Float64Array
  vx: Float64Array
  vy: Float64Array
  ax: Float64Array
  ay: Float64Array
  mass: Float64Array
  radius: Float64Array
  age: Float64Array
  water: Float64Array
  tilt: Float64Array
  spin: Float64Array

  private nextId = 1
  private indexById = new Map<number, number>()

  constructor(initialCapacity = 1024) {
    this.capacity = Math.max(1, initialCapacity)
    this.id = new Uint32Array(this.capacity)
    this.kind = new Uint8Array(this.capacity)
    this.flags = new Uint8Array(this.capacity)
    this.seed = new Uint32Array(this.capacity)
    this.x = new Float64Array(this.capacity)
    this.y = new Float64Array(this.capacity)
    this.vx = new Float64Array(this.capacity)
    this.vy = new Float64Array(this.capacity)
    this.ax = new Float64Array(this.capacity)
    this.ay = new Float64Array(this.capacity)
    this.mass = new Float64Array(this.capacity)
    this.radius = new Float64Array(this.capacity)
    this.age = new Float64Array(this.capacity)
    this.water = new Float64Array(this.capacity)
    this.tilt = new Float64Array(this.capacity)
    this.spin = new Float64Array(this.capacity)
  }

  add(init: BodyInit): number {
    if (this.count === this.capacity) {
      this.grow(this.capacity * 2)
    }
    const i = this.count
    const id = this.nextId++
    this.id[i] = id
    this.kind[i] = init.kind
    this.flags[i] = init.flags ?? 0
    this.seed[i] = (init.seed ?? 0) >>> 0
    this.x[i] = init.x
    this.y[i] = init.y
    this.vx[i] = init.vx ?? 0
    this.vy[i] = init.vy ?? 0
    this.ax[i] = 0
    this.ay[i] = 0
    this.mass[i] = init.mass
    this.radius[i] = init.radius ?? radiusFor(init.kind, init.mass)
    this.age[i] = 0
    this.water[i] = init.water ?? 0
    this.tilt[i] = init.tilt ?? 0
    this.spin[i] = init.spin ?? 0
    this.indexById.set(id, i)
    this.count = i + 1
    return id
  }

  remove(index: number): void {
    if (index < 0 || index >= this.count) {
      throw new RangeError(`Bodies.remove: index ${index} is out of range`)
    }
    const removedId = this.id[index]
    const last = this.count - 1
    if (index !== last) {
      for (const column of this.columns()) {
        column[index] = column[last]
      }
      this.indexById.set(this.id[index], index)
    }
    this.indexById.delete(removedId)
    this.count = last
  }

  indexOf(id: number): number {
    return this.indexById.get(id) ?? -1
  }

  totalMass(): number {
    let total = 0
    for (let i = 0; i < this.count; i++) {
      total += this.mass[i]
    }
    return total
  }

  momentum(): { px: number; py: number } {
    let px = 0
    let py = 0
    for (let i = 0; i < this.count; i++) {
      px += this.mass[i] * this.vx[i]
      py += this.mass[i] * this.vy[i]
    }
    return { px, py }
  }

  centerOfMass(): { x: number; y: number } {
    const total = this.totalMass()
    if (total === 0) {
      return { x: 0, y: 0 }
    }
    let x = 0
    let y = 0
    for (let i = 0; i < this.count; i++) {
      x += this.mass[i] * this.x[i]
      y += this.mass[i] * this.y[i]
    }
    return { x: x / total, y: y / total }
  }

  angularMomentum(): number {
    const total = this.totalMass()
    if (total === 0) {
      return 0
    }
    const { x: cx, y: cy } = this.centerOfMass()
    const { px, py } = this.momentum()
    const vcx = px / total
    const vcy = py / total
    let lz = 0
    for (let i = 0; i < this.count; i++) {
      const dx = this.x[i] - cx
      const dy = this.y[i] - cy
      const rvx = this.vx[i] - vcx
      const rvy = this.vy[i] - vcy
      lz += this.mass[i] * (dx * rvy - dy * rvx)
    }
    return lz
  }

  kineticEnergy(): number {
    let ke = 0
    for (let i = 0; i < this.count; i++) {
      const v2 = this.vx[i] * this.vx[i] + this.vy[i] * this.vy[i]
      ke += 0.5 * this.mass[i] * v2
    }
    return ke
  }

  private columns(): (Uint32Array | Uint8Array | Float64Array)[] {
    return [
      this.id,
      this.kind,
      this.flags,
      this.seed,
      this.x,
      this.y,
      this.vx,
      this.vy,
      this.ax,
      this.ay,
      this.mass,
      this.radius,
      this.age,
      this.water,
      this.tilt,
      this.spin,
    ]
  }

  private grow(newCapacity: number): void {
    const resize = <T extends Uint32Array | Uint8Array | Float64Array>(source: T): T => {
      const next = new (source.constructor as new (length: number) => T)(newCapacity)
      next.set(source.subarray(0, this.count))
      return next
    }
    this.id = resize(this.id)
    this.kind = resize(this.kind)
    this.flags = resize(this.flags)
    this.seed = resize(this.seed)
    this.x = resize(this.x)
    this.y = resize(this.y)
    this.vx = resize(this.vx)
    this.vy = resize(this.vy)
    this.ax = resize(this.ax)
    this.ay = resize(this.ay)
    this.mass = resize(this.mass)
    this.radius = resize(this.radius)
    this.age = resize(this.age)
    this.water = resize(this.water)
    this.tilt = resize(this.tilt)
    this.spin = resize(this.spin)
    this.capacity = newCapacity
  }
}
