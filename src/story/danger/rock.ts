import type { By, Dir } from '../force/force'
import { FORE } from '../land/ground/ground.constants'
import { moved } from '../land/edge/moved'
import type { Cell } from '../land/here'
import { COMES, FLASH, FLUNG, TURNED } from './danger.constants'

interface Flight {
  from: Cell
  z: number
  t: number
  s: number
}

interface Spot {
  x: number
  y: number
}

/* Seconds until what is flung up from a height is down again. */
const fliesFor = (z: number): number => (FLUNG.up + Math.sqrt(FLUNG.up ** 2 + 2 * FLUNG.pull * z)) / FLUNG.pull

/* The share of its way it has made after a share of its time: slowly at first, and nearly all of it at the end. */
export const wayOf = (f: number): number => COMES.even * f + (1 - COMES.even) * f ** COMES.sudden

/* One burning rock: it comes slantwise out of the sky, and goes up again in a high arc if it is struck at the right moment. */
export class Rock implements Cell {
  col = 0
  row = 0
  z = 0
  age = 0
  /* How often it was pushed, and by whom it goes where it goes. */
  pushed = 0
  by: By = 'world'
  /* How high the ground under its way is, smoothed over hills. */
  base: number
  /* 1 as a push strikes it, then less, for its flash. */
  struck = 0
  /* How it goes in the ground's picture, cells a second. */
  readonly v = { x: 0, y: 1 }
  readonly high: number
  /* Where it would come down if it turned at once: it takes a moment. */
  private aim: Cell
  private held = 0
  private flight: Flight | null = null

  /* `side`: from which it comes. */
  constructor(public to: Cell, private readonly side: number, base = 0) {
    this.base = base
    this.aim = { ...to }
    this.high = Math.max(COMES.least, Math.min(COMES.high, to.row - base - COMES.top))
    this.fall()
    this.v = { x: -side * COMES.slant, y: 1 }
  }

  /* Its place in the ground's picture. */
  get seen(): Spot {
    return { x: this.col, y: this.row - this.z - this.base }
  }

  /* Where it first shone, and where it will come down. */
  get first(): Spot {
    return { x: this.to.col + this.side * COMES.slant * this.high, y: this.to.row - this.base - this.high }
  }

  get spot(): Spot {
    return { x: this.to.col, y: this.to.row - this.base }
  }

  /* Struck at the right moment, and on its way out. */
  get flung(): boolean {
    return this.flight !== null
  }

  /* 0 as it first shines to 1 as it comes down unpushed. */
  get near(): number {
    return this.flight === null ? Math.min(1, this.age / COMES.s) : 1
  }

  get r(): number {
    return COMES.small + (COMES.large - COMES.small) * this.near ** COMES.grows
  }

  /* Seconds until it is down. */
  get left(): number {
    return this.flight === null ? COMES.s - this.age : this.flight.s - this.flight.t
  }

  /* Whether a push that strikes it so many seconds from now flings it off. */
  ripe(ahead = 0): boolean {
    const left = this.left - ahead
    return left < FLUNG.from && left > FLUNG.to
  }

  /* Where a push sends it: far off in a high arc, or only aside. */
  bent({ x, y }: Dir, ripe: boolean, share: number): Cell {
    const far = ripe ? FLUNG.far * (0.7 + 0.3 * share) : TURNED.far * share
    return { col: this.to.col + x * far, row: this.to.row + y * far * FORE }
  }

  push(to: Cell, ripe: boolean, by: By): void {
    this.to = to
    this.by = by
    this.pushed++
    this.struck = 1
    if (ripe) {
      this.flight = { from: { col: this.col, row: this.row }, z: this.z, t: 0, s: fliesFor(this.z) }
    } else if (this.flight !== null) {
      this.flight.from = { col: this.col, row: this.row }
      this.flight.z = this.z
      this.flight.s = fliesFor(this.z)
      this.flight.t = 0
    } else {
      this.held = TURNED.holds
    }
  }

  /* The same fall on a ground that lies `by` from this one. */
  carry(by: Cell): void {
    this.col -= by.col
    this.row -= by.row
    this.to = moved(this.to, by)
    this.aim = moved(this.aim, by)
    if (this.flight !== null) {
      this.flight.from = moved(this.flight.from, by)
    }
  }

  private fall(): void {
    const off = 1 - wayOf(this.near)
    this.z = this.high * off
    this.col = this.aim.col + this.side * COMES.slant * this.z
    this.row = this.aim.row
  }

  /* The light of a hit runs on while time holds its breath. */
  pales(dt: number): void {
    this.struck = Math.max(0, this.struck - dt / FLASH.s)
  }

  /* True once it is as low as `ground`. */
  step(dt: number, ground = 0, base = 0): boolean {
    const was = this.seen
    this.base += (base - this.base) * (1 - Math.exp(-dt * 4))
    const down = this.flight === null ? this.falls(dt, ground) : this.flies(dt, this.flight, ground)
    const at = this.seen
    if (dt > 0) {
      this.v.x = (at.x - was.x) / dt
      this.v.y = (at.y - was.y) / dt
    }
    return down
  }

  private falls(dt: number, ground: number): boolean {
    this.held = Math.max(0, this.held - dt)
    this.age += dt * (this.held > 0 ? TURNED.pace : 1)
    const k = 1 - Math.exp(-dt * TURNED.eager)
    this.aim = { col: this.aim.col + (this.to.col - this.aim.col) * k, row: this.aim.row + (this.to.row - this.aim.row) * k }
    this.fall()
    return this.age >= COMES.s || (this.z <= ground && this.near > 0.9)
  }

  private flies(dt: number, flight: Flight, ground: number): boolean {
    flight.t += dt
    this.age += dt
    const f = Math.min(1, flight.t / flight.s)
    this.z = Math.max(0, flight.z + FLUNG.up * flight.t - (FLUNG.pull / 2) * flight.t ** 2)
    this.col = flight.from.col + (this.to.col - flight.from.col) * f
    this.row = flight.from.row + (this.to.row - flight.from.row) * f
    return f >= 1 || (this.z <= ground && f > 0.5)
  }
}
