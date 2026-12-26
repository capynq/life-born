import { clamp, type RGB } from '../../../base/math'
import { SHIP_BOX } from '../../plans/yard.constants'
import type { Tiling } from './dress'

const { left: LEFT, w: WIDE } = SHIP_BOX
const HALF = Math.PI / 2
/* How high a plate on her back is, one bay and the next. */
const BACK = [50, 42] as const

/* Angles looked up: a skin asks for one at each of its cells. */
const STEPS = 2048
const ANGLES = Float32Array.from({ length: STEPS + 2 }, (_, k) => Math.asin(Math.min(1, (k / STEPS) * 2 - 1)))
export function angleOf(v: number): number {
  const at = (v + 1) * 0.5 * STEPS
  const k = Math.floor(at)
  return ANGLES[k] + (ANGLES[k + 1] - ANGLES[k]) * (at - k)
}

/* From where to where something of her lies. */
export interface Bounds { x0: number; y0: number; x1: number; y1: number }

/* A cell of a skin: how far down its body, -1 to 1, which plate it is, and how far along and down that plate. */
export interface Cell { x: number; y: number; v: number; bay: number; row: number; along: number; down: number; seat: number }

/* A round body that is clad in plates over ribs: a hull, a drum, a tube. */
export interface BodyPlan {
  /* Where its ribs stand; the first is its nose, the last its tail. */
  ribs: readonly number[]
  top(x: number): number
  foot(x: number): number
  tiling: Tiling
  /* About how high a plate is. */
  plate: number
  /* The pilot stands on it: its first row is her back. */
  back?: boolean
  /* Flat sides instead of a round one. */
  facets?: number
  /* Plates that are left out for good. */
  open?(bay: number, row: number): boolean
  ink(cell: Cell): RGB
  /* What rises and sinks in its skin: how far a cell is turned along her, and down; or, with a third number, where it faces. */
  relief?(cell: Cell): readonly [number, number, number?]
  /* What the ribs are like: how far they bulge toward us, and the lengths between them, as angles. */
  ribbed?: { bulge: number; long: readonly number[]; twin?: boolean } | null
}

/* Its measures looked up column by column; `z` is how far it lies before the first depth of its kind. */
export class Body {
  readonly x0: number
  readonly x1: number
  readonly top = new Float32Array(WIDE)
  readonly foot = new Float32Array(WIDE)
  private readonly bays = new Uint8Array(WIDE)
  /* How many rows of plates each bay has. */
  readonly rows: readonly number[]
  private readonly brick: boolean

  constructor(readonly plan: BodyPlan, readonly id: number, readonly z: number) {
    const { ribs } = plan
    this.x0 = ribs[0]
    this.brick = !['plank', 'slab', 'shell'].includes(plan.tiling)
    this.x1 = ribs[ribs.length - 1]
    let bay = 0
    for (let x = this.x0; x < this.x1; x++) {
      while (x >= ribs[bay + 1]) {
        bay++
      }
      this.top[x - LEFT] = plan.top(x)
      this.foot[x - LEFT] = Math.max(plan.top(x), plan.foot(x))
      this.bays[x - LEFT] = bay
    }
    this.rows = ribs.slice(1).map((to, n) => this.count((ribs[n] + to) / 2, n))
  }

  private count(x: number, bay: number): number {
    const r = this.half(x)
    const rest = ((HALF - this.under(r, bay)) * r) / this.plan.plate
    return Math.min(12, Math.max(1, Math.round(rest))) + (this.plan.back === true ? 1 : 0) + (this.staggers(bay) ? 1 : 0)
  }

  private staggers(bay: number): boolean {
    return this.brick && bay % 2 === 1
  }

  has(x: number): boolean {
    return x >= this.x0 && x < this.x1
  }

  half(x: number): number {
    const k = Math.floor(clamp(x, this.x0, this.x1 - 1)) - LEFT
    return (this.foot[k] - this.top[k]) / 2
  }

  middle(x: number): number {
    const k = Math.floor(clamp(x, this.x0, this.x1 - 1)) - LEFT
    return (this.foot[k] + this.top[k]) / 2
  }

  topAt(x: number): number {
    return this.top[Math.floor(clamp(x, this.x0, this.x1 - 1)) - LEFT]
  }

  footAt(x: number): number {
    return this.foot[Math.floor(clamp(x, this.x0, this.x1 - 1)) - LEFT]
  }

  bayAt(x: number): number {
    return this.bays[Math.floor(clamp(x, this.x0, this.x1 - 1)) - LEFT]
  }

  /* How high her back's plates are in a bay. */
  back(bay: number): number {
    return this.plan.back === true ? BACK[bay % 2] : 0
  }

  /* The angle under her back's plates, where the other rows begin. */
  private under(r: number, bay: number): number {
    return Math.asin(clamp(this.back(bay) / Math.max(1, r) - 1, -1, 1))
  }

  seat(bay: number, row: number): number {
    return this.id * 1024 + bay * 16 + row
  }

  /* Which plate a place is on: tells `cell`. A scale or a six-sided plate reaches into the next bay. */
  find(x: number, y: number, cell: Cell): void {
    const { ribs, tiling } = this.plan
    const k = x - LEFT
    const [top, foot] = [this.top[k], this.foot[k]]
    const r = Math.max(0.5, (foot - top) / 2)
    const v = clamp((y + 0.5 - top) / r - 1, -1, 1)
    let bay = this.bays[k]
    this.row(cell, y - top, v, r, bay)
    let along = x - ribs[bay]
    if (cell.row > 0 || this.plan.back !== true) {
      const bend = tiling === 'scale' ? 13 * (1 - (2 * cell.down - 1) ** 2) : tiling === 'hex' ? 12 * (1 - Math.abs(2 * cell.down - 1)) : 0
      if (bay > 0 && along < bend) {
        const [row, down] = [cell.row, cell.down]
        this.row(cell, y - top, v, r, bay - 1)
        if (cell.row === 0 && this.plan.back === true) {
          cell.row = row
          cell.down = down
        } else {
          bay--
          along = x - ribs[bay]
        }
      }
    }
    cell.x = x
    cell.y = y
    cell.v = v
    cell.bay = bay
    cell.along = along
    cell.seat = this.seat(bay, cell.row)
  }

  private row(cell: Cell, off: number, v: number, r: number, bay: number): void {
    const { back } = this.plan
    const first = back === true ? 1 : 0
    if (first === 1 && off < this.back(bay)) {
      cell.row = 0
      cell.down = off / this.back(bay)
      return
    }
    const from = this.under(r, bay)
    const n = this.rows[bay] - first
    const half = this.staggers(bay) ? 0.5 : 0
    const f = clamp((angleOf(v) - from) / Math.max(0.01, HALF - from), 0, 0.9999) * (n - half) + half
    cell.row = first + Math.floor(f)
    cell.down = f % 1
  }
}

export const newCell = (): Cell => ({ x: 0, y: 0, v: 0, bay: 0, row: 0, along: 0, down: 0, seat: 0 })
