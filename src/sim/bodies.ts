import { RADIUS_FACTOR } from '../config'

export const Kind = {
  Dust: 0,
  Planet: 1,
  Star: 2,
  BlackHole: 3,
  Comet: 4,
  DarkMatter: 5,
  Probe: 6,
  WhiteDwarf: 7,
  NeutronStar: 8,
  Halo: 9,
} as const
export type Kind = (typeof Kind)[keyof typeof Kind]

export const Flag = { Icy: 1, Giant: 2, Rogue: 4 } as const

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

export type ColumnArray = Float64Array | Uint32Array | Uint8Array

export interface BodiesState {
  count: number
  nextId: number
  arrays: Record<string, ColumnArray>
}

const SLOT_EMPTY = 0
const MIN_SLOT_TABLE = 16
const SLOT_MUL = 0x9e3779b1

function slotHash(id: number): number {
  const h = Math.imul(id, SLOT_MUL)
  return h ^ (h >>> 16)
}

function slotCapacityFor(count: number): number {
  let capacity = MIN_SLOT_TABLE
  while (capacity < count * 2) {
    capacity *= 2
  }
  return capacity
}

export function radiusFor(kind: Kind, mass: number): number {
  return RADIUS_FACTOR[kind] * Math.cbrt(mass)
}

function fitColumn<T extends ColumnArray>(source: T, capacity: number, count: number): T {
  const next = new (source.constructor as new (length: number) => T)(capacity)
  next.set(source.subarray(0, count))
  return next
}

export class Bodies {
  count = 0
  removals = 0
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
  rung: Uint8Array
  lastStep: Float64Array
  nextStep: Float64Array
  heldX: Float64Array
  heldY: Float64Array
  evalMass: Float64Array
  evalKind: Uint8Array
  kickVx: Float64Array
  kickVy: Float64Array
  touched: Uint8Array
  metal: Float64Array
  /* Rotation at a reference: signed rad per real second at body age rotAge; systems/spin.ts derives the rotation now. Unhashed, unlike the unused spin column. */
  rot: Float64Array
  rotAge: Float64Array
  /* A white dwarf's or neutron star's progenitor: the dying star's game mass, 0 when unknown (a body that is not a remnant, or a save from before the column). Unhashed. */
  progenitor: Float64Array

  private nextId = 1
  private slotKeys = new Uint32Array(MIN_SLOT_TABLE)
  private slotVals = new Int32Array(MIN_SLOT_TABLE)
  private slotCount = 0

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
    this.rung = new Uint8Array(this.capacity)
    this.lastStep = new Float64Array(this.capacity)
    this.nextStep = new Float64Array(this.capacity)
    this.heldX = new Float64Array(this.capacity)
    this.heldY = new Float64Array(this.capacity)
    this.evalMass = new Float64Array(this.capacity)
    this.evalKind = new Uint8Array(this.capacity)
    this.kickVx = new Float64Array(this.capacity)
    this.kickVy = new Float64Array(this.capacity)
    this.touched = new Uint8Array(this.capacity)
    this.metal = new Float64Array(this.capacity)
    this.rot = new Float64Array(this.capacity)
    this.rotAge = new Float64Array(this.capacity)
    this.progenitor = new Float64Array(this.capacity)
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
    this.rung[i] = 0
    this.lastStep[i] = 0
    this.nextStep[i] = 0
    this.heldX[i] = 0
    this.heldY[i] = 0
    this.evalMass[i] = init.mass
    this.evalKind[i] = init.kind
    this.kickVx[i] = this.vx[i]
    this.kickVy[i] = this.vy[i]
    this.touched[i] = 0
    this.metal[i] = 0
    this.rot[i] = 0
    this.rotAge[i] = 0
    this.progenitor[i] = 0
    this.setSlot(id, i)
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
      this.setSlot(this.id[index], index)
    }
    this.deleteSlot(removedId)
    this.count = last
    this.removals++
  }

  indexOf(id: number): number {
    if (id === SLOT_EMPTY) {
      return -1
    }
    const at = this.findSlot(id)
    return at < 0 ? -1 : this.slotVals[at]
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

  exportState(): BodiesState {
    const arrays: Record<string, ColumnArray> = {}
    for (const [name, column] of this.namedColumns()) {
      arrays[name] = column.slice(0, this.count)
    }
    return { count: this.count, nextId: this.nextId, arrays }
  }

  importState(s: BodiesState): void {
    const capacity = Math.max(1, s.count)
    const fit = <T extends ColumnArray>(name: string): T => {
      const source = s.arrays[name]
      if (!source) {
        throw new Error(`Bodies.importState: missing column ${name}`)
      }
      return fitColumn(source as T, capacity, s.count)
    }
    this.id = fit<Uint32Array>('id')
    this.kind = fit<Uint8Array>('kind')
    this.flags = fit<Uint8Array>('flags')
    this.seed = fit<Uint32Array>('seed')
    this.x = fit<Float64Array>('x')
    this.y = fit<Float64Array>('y')
    this.vx = fit<Float64Array>('vx')
    this.vy = fit<Float64Array>('vy')
    this.ax = fit<Float64Array>('ax')
    this.ay = fit<Float64Array>('ay')
    this.mass = fit<Float64Array>('mass')
    this.radius = fit<Float64Array>('radius')
    this.age = fit<Float64Array>('age')
    this.water = fit<Float64Array>('water')
    this.tilt = fit<Float64Array>('tilt')
    this.spin = fit<Float64Array>('spin')
    this.rung = s.arrays.rung ? fit<Uint8Array>('rung') : new Uint8Array(capacity)
    this.lastStep = s.arrays.lastStep ? fit<Float64Array>('lastStep') : new Float64Array(capacity)
    this.nextStep = s.arrays.nextStep ? fit<Float64Array>('nextStep') : new Float64Array(capacity)
    this.heldX = s.arrays.heldX ? fit<Float64Array>('heldX') : new Float64Array(capacity)
    this.heldY = s.arrays.heldY ? fit<Float64Array>('heldY') : new Float64Array(capacity)
    this.evalMass = s.arrays.evalMass ? fit<Float64Array>('evalMass') : fitColumn(this.mass, capacity, s.count)
    this.evalKind = s.arrays.evalKind ? fit<Uint8Array>('evalKind') : fitColumn(this.kind, capacity, s.count)
    this.kickVx = s.arrays.kickVx ? fit<Float64Array>('kickVx') : fitColumn(this.vx, capacity, s.count)
    this.kickVy = s.arrays.kickVy ? fit<Float64Array>('kickVy') : fitColumn(this.vy, capacity, s.count)
    this.touched = s.arrays.touched ? fit<Uint8Array>('touched') : new Uint8Array(capacity)
    this.metal = s.arrays.metal ? fit<Float64Array>('metal') : new Float64Array(capacity)
    this.rot = s.arrays.rot ? fit<Float64Array>('rot') : new Float64Array(capacity)
    this.rotAge = s.arrays.rotAge ? fit<Float64Array>('rotAge') : new Float64Array(capacity)
    this.progenitor = s.arrays.progenitor ? fit<Float64Array>('progenitor') : new Float64Array(capacity)
    this.capacity = capacity
    this.count = s.count
    this.nextId = s.nextId
    this.slotKeys = new Uint32Array(slotCapacityFor(this.count))
    this.slotVals = new Int32Array(this.slotKeys.length)
    this.slotCount = 0
    for (let i = 0; i < this.count; i++) {
      this.setSlot(this.id[i], i)
    }
  }

  private findSlot(id: number): number {
    const keys = this.slotKeys
    const mask = keys.length - 1
    let at = slotHash(id) & mask
    while (keys[at] !== SLOT_EMPTY) {
      if (keys[at] === id) {
        return at
      }
      at = (at + 1) & mask
    }
    return -1
  }

  private setSlot(id: number, index: number): void {
    const existing = this.findSlot(id)
    if (existing >= 0) {
      this.slotVals[existing] = index
      return
    }
    if ((this.slotCount + 1) * 2 > this.slotKeys.length) {
      this.rehashSlots(this.slotKeys.length * 2)
    }
    this.placeSlot(id, index)
    this.slotCount++
  }

  private placeSlot(id: number, index: number): void {
    const keys = this.slotKeys
    const mask = keys.length - 1
    let at = slotHash(id) & mask
    while (keys[at] !== SLOT_EMPTY) {
      at = (at + 1) & mask
    }
    keys[at] = id
    this.slotVals[at] = index
  }

  private rehashSlots(capacity: number): void {
    const oldKeys = this.slotKeys
    const oldVals = this.slotVals
    this.slotKeys = new Uint32Array(capacity)
    this.slotVals = new Int32Array(capacity)
    for (let at = 0; at < oldKeys.length; at++) {
      if (oldKeys[at] !== SLOT_EMPTY) {
        this.placeSlot(oldKeys[at], oldVals[at])
      }
    }
  }

  private deleteSlot(id: number): void {
    let hole = this.findSlot(id)
    if (hole < 0) {
      return
    }
    const keys = this.slotKeys
    const vals = this.slotVals
    const mask = keys.length - 1
    let at = (hole + 1) & mask
    while (keys[at] !== SLOT_EMPTY) {
      const home = slotHash(keys[at]) & mask
      const stays = hole <= at ? home > hole && home <= at : home > hole || home <= at
      if (!stays) {
        keys[hole] = keys[at]
        vals[hole] = vals[at]
        hole = at
      }
      at = (at + 1) & mask
    }
    keys[hole] = SLOT_EMPTY
    this.slotCount--
  }

  private namedColumns(): [string, ColumnArray][] {
    return [
      ['id', this.id],
      ['kind', this.kind],
      ['flags', this.flags],
      ['seed', this.seed],
      ['x', this.x],
      ['y', this.y],
      ['vx', this.vx],
      ['vy', this.vy],
      ['ax', this.ax],
      ['ay', this.ay],
      ['mass', this.mass],
      ['radius', this.radius],
      ['age', this.age],
      ['water', this.water],
      ['tilt', this.tilt],
      ['spin', this.spin],
      ['rung', this.rung],
      ['lastStep', this.lastStep],
      ['nextStep', this.nextStep],
      ['heldX', this.heldX],
      ['heldY', this.heldY],
      ['evalMass', this.evalMass],
      ['evalKind', this.evalKind],
      ['kickVx', this.kickVx],
      ['kickVy', this.kickVy],
      ['touched', this.touched],
      ['metal', this.metal],
      ['rot', this.rot],
      ['rotAge', this.rotAge],
      ['progenitor', this.progenitor],
    ]
  }

  private columns(): ColumnArray[] {
    return this.namedColumns().map(([, column]) => column)
  }

  private grow(newCapacity: number): void {
    const resize = <T extends ColumnArray>(source: T): T => fitColumn(source, newCapacity, this.count)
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
    this.kickVx = resize(this.kickVx)
    this.kickVy = resize(this.kickVy)
    this.touched = resize(this.touched)
    this.rung = resize(this.rung)
    this.lastStep = resize(this.lastStep)
    this.nextStep = resize(this.nextStep)
    this.heldX = resize(this.heldX)
    this.heldY = resize(this.heldY)
    this.evalMass = resize(this.evalMass)
    this.evalKind = resize(this.evalKind)
    this.metal = resize(this.metal)
    this.rot = resize(this.rot)
    this.rotAge = resize(this.rotAge)
    this.progenitor = resize(this.progenitor)
    this.capacity = newCapacity
  }
}
