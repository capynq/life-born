import type { Screen } from '../../base/screen'
import { Plate, type Frame } from '../look/plate'
import { LIT } from '../look/yard/house.constants'
import { layAbout, layDoor, layHouse, laySteps } from '../look/yard/house'
import { layShip, type ShipLook } from '../look/yard/ship'
import { layFarSide, layFeet, layNearSide, layPile } from '../look/yard/slip'
import type { Plan, Spot } from '../plans/plan'
import { SHIP_BOX } from '../plans/yard.constants'
import type { Laid } from '../view/sheets'
import { layCells, meet, painted, tilesOf } from './piece'

/* The living yard as it is painted: once tile by tile, and again wherever the ship has grown. */
export class YardSheets implements Laid {
  readonly hull: Plate
  /* No way in yet: it has no rooms. */
  readonly rooms = new Plate({ left: 0, top: 0, w: 1, h: 1 })
  readonly seen = new Uint8Array(1)
  readonly closed: Uint32Array
  ready = false
  private readonly tiles: Frame[]
  private readonly stale = new Set<number>()
  private sun: Spot = { x: 0.4, y: -0.7 }
  private work: { box: Frame; steps: Generator<void> } | null = null

  constructor(readonly plan: Plan, private readonly look: () => ShipLook) {
    this.hull = new Plate(plan.box)
    this.closed = new Uint32Array(plan.box.w * plan.box.h)
    this.tiles = tilesOf(plan.box)
  }

  *make(sun: Spot): Generator<void> {
    this.sun = sun
    for (const tile of this.tiles) {
      yield* this.tile(tile)
    }
    this.ready = true
  }

  /* All of it as another one has it. */
  become({ hull, closed, sun }: YardSheets): void {
    this.hull.like(hull)
    this.closed.set(closed)
    this.sun = sun
    this.stale.clear()
    this.work = null
    this.ready = true
  }

  /* What lies in there has changed. */
  renew(where: Frame): void {
    this.tiles.forEach((tile, k) => {
      if (meet(tile, where)) {
        this.stale.add(k)
      }
    })
  }

  get due(): boolean {
    return this.stale.size > 0 || this.work !== null
  }

  /* Goes on painting what has changed for so many milliseconds, and tells which tile is done. */
  mend(ms: number, done: (tile: Frame) => void): void {
    const from = performance.now()
    while (this.due && performance.now() - from < ms) {
      if (this.work === null) {
        const [k] = this.stale
        this.stale.delete(k)
        this.work = { box: this.tiles[k], steps: this.tile(this.tiles[k]) }
      }
      if (this.work.steps.next().done === true) {
        done(this.work.box)
        this.work = null
      }
    }
  }

  private *tile(box: Frame): Generator<void> {
    const { p, cells } = yield* painted(box, this.sun, LIT, (plate) => this.parts(plate))
    this.hull.take(p)
    for (let j = 0; j < box.h; j++) {
      this.closed.set(cells.subarray(j * box.w, (j + 1) * box.w), this.hull.at(box.left, box.top + j))
    }
    yield
  }

  private *parts(p: Plate): Generator<void> {
    const look = this.look()
    layFarSide(p)
    yield* layAbout(p, look.dyes)
    yield
    if (look.hull.bays > 0 && meet(p.box, SHIP_BOX)) {
      yield* layShip(p, look)
    }
    layFeet(p)
    layNearSide(p)
    yield
    laySteps(p)
    layDoor(p, look.dyes)
    yield* layHouse(p, look.dyes, look.sign)
    layPile(p)
  }

  lay(s: Screen, X: number, Y: number): void {
    layCells(s, this.closed, this.plan.box, X, Y)
  }
}
