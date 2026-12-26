import type { Screen } from '../../base/screen'
import { hash, TAU } from '../../base/math'
import type { Blow, By, Force } from '../../force/force'
import type { Puffs } from '../../land/craft/puffs'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import type { Rolled } from '../keep/course'
import { paintStone } from '../paint/paintStone'
import { PLUG, SHIVER, SPRAY, STEAM } from '../river.constants'

/* The stone that holds a lake back, or the ice that does where it is cold: a push moves the one and heat the other. It trembles and lets water by, gives a little, and goes. */
export class Stone {
  readonly at: Cell
  readonly home: Cell
  /* How far it has given, 0 to 1. */
  given = 0
  open = false
  /* Who moved it last. */
  by: By = 'pilot'
  private pushed = 0
  /* How much of an ice one that floats off is gone. */
  private melted = 0
  private rolled = 0
  private leaked = 0
  private shiver = 0
  private n = 0

  constructor(mouth: Cell, readonly ice: boolean, private readonly puffs: Puffs, private readonly high = 0) {
    this.at = { ...mouth }
    this.home = { ...mouth }
  }

  heeds(force: Force): boolean {
    return !this.open && (this.ice ? force === 'heat' || force === 'cut' : force === 'push' || force === 'shock')
  }

  /* Running water takes along what lies loose, and a stone that still holds a lake does not. */
  hit({ force, strength, by, flows }: Blow, dt: number): void {
    if (!this.heeds(force) || flows === true) {
      return
    }
    this.by = by
    this.pushed = Math.min(1, strength)
    this.given = Math.min(1, this.given + (strength * dt) / (PLUG.heaves * (this.ice ? PLUG.melts : 1)))
    this.leak(dt * (8 + this.given * 70))
    if (this.ice) {
      this.smoke()
    }
    if (this.given >= 1) {
      this.open = true
      this.burst()
    }
  }

  /* `guest`: he is about, and it is felt what is behind it. */
  step(dt: number, guest: Cell | null): void {
    const held = this.open || this.pushed > 0
    this.given = held || this.ice ? this.given : Math.max(0, this.given - dt * PLUG.slips)
    this.melted = this.ice && this.open ? Math.min(1, this.melted + dt / PLUG.floats) : 0
    this.pushed = this.open ? 0 : Math.max(0, this.pushed - dt * 8)
    const near = !held && guest !== null && Math.hypot(guest.col - this.at.col, (guest.row - this.at.row) / FORE) < SHIVER.near
    this.shiver = near ? (this.shiver + dt) % SHIVER.every : 0
    if (this.shivers) {
      this.leak(dt * SHIVER.drops)
    }
  }

  get shivers(): boolean {
    return this.shiver > SHIVER.every - SHIVER.lasts
  }

  /* The water takes it along, as far as it can. */
  ride(way: readonly Cell[]): void {
    const at = Math.min(way.length - 1, PLUG.rides)
    if (this.open && at > this.rolled) {
      this.rolled = at
      this.at.col = way[at].col
      this.at.row = way[at].row
    }
  }

  /* Where it lies, as it is written down. */
  get rests(): Rolled {
    return { col: Math.round(this.at.col), row: Math.round(this.at.row), turn: Math.round((this.rolled / PLUG.r) * 10) / 10 }
  }

  paint(p: Screen, here: Here, t: number): void {
    const gone = this.ice ? this.given * 0.5 + this.melted * 0.5 : 0
    if (gone >= 1) {
      return
    }
    paintStone(p, here, this.at, { turn: this.rolled / PLUG.r, shake: this.pushed > 0 ? 0.4 + this.given : this.shivers ? 0.45 : 0, r: PLUG.r * (1 - gone), ice: this.ice }, t)
  }

  private leak(drops: number): void {
    for (this.leaked += drops; this.leaked >= 1; this.leaked--) {
      this.drop(PLUG.r, 26, 20 + 26 * hash(this.n, 62), 0.7)
    }
  }

  private burst(): void {
    for (let k = 0; k < 46; k++) {
      this.drop(2, 20 + 50 * hash(this.n, 64), 30 + 50 * hash(this.n, 65), 1.2)
    }
  }

  private smoke(): void {
    if (hash(this.n++, 68) < 0.4) {
      this.puffs.add({ x: this.at.col + (hash(this.n, 69) - 0.5) * 10, y: this.at.row, z: 6, vx: 4, vy: 0, vz: 18, life: 1.2, r: 1.4, grow: 6, c: STEAM, a: 0.36, on: this.high })
    }
  }

  private drop(r: number, v: number, up: number, life: number): void {
    const a = hash(this.n++, 61) * TAU
    this.puffs.add({ x: this.at.col + Math.cos(a) * r, y: this.at.row + 2 + Math.sin(a) * r * 0.5, z: 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * FORE, vz: up, life, r: 0.9, grow: 1, c: SPRAY, a: 0.88, fall: 80, on: this.high })
  }
}
