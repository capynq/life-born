import type { Screen } from '../../../base/screen'
import type { Walker } from '../../../station/walk/walker'
import { bare, type Great } from '../../family'
import type { Patch } from '../../look/slab'
import { Grit } from './grit'
import { Passer } from './passer'
import { PASSER, SLAB } from '../rock.constants'
import { Shake } from './shake'
import { Shelf } from './shelf'
import { Tethers } from './tethers'
import type { Torchlight } from '../flame/torchlight'

interface Ports {
  rock: Great
  walker: Walker
  torch: Torchlight
  /* Another of the family, to come by. */
  other: Great
  /* Her hooks were set for good before. */
  set: boolean
  bared(): Patch | null
  /* A hook is set for good. */
  fast(): void
  /* The rock got a blow, which sends all loose things that way. */
  nudged(way: number): void
}

/* What can go wrong on a rock. Each has a cause and is seen before it happens: a knock wakes the hook that sits badly, the next one the slab; the other rock comes from afar. */
export class Perils {
  readonly grit = new Grit()
  readonly shake = new Shake()
  readonly tethers: Tethers
  readonly shelf: Shelf | null
  readonly passer: Passer
  /* How much faster the rock turns since it was touched, in parts of a round a second. */
  turns = 0
  /* He holds on to the ground with his hands. */
  clings = false

  /* The rock that comes by. */
  get other(): Great {
    return this.ports.other
  }

  constructor(private readonly ports: Ports) {
    const { rock, walker, torch, set } = ports
    const { slab, line: { shape: { seed } } } = rock
    this.tethers = new Tethers(walker.ground, seed, set, torch, this.grit, () => ports.fast())
    this.shelf = slab === null ? null : new Shelf(slab, this.grit, () => this.leaves())
    this.passer = new Passer(rock, ports.other, seed % 2 === 0 ? 1 : -1, this.grit, (side) => this.touched(side))
  }

  /* A lump that breaks free, or a rock that touches this one. */
  knock(): void {
    this.shake.by(0.6)
    if (!this.tethers.knock()) {
      this.shelf?.knock()
    }
  }

  private leaves(): Patch | null {
    const { ports: { rock, walker, bared }, shelf } = this
    const { body, ground } = walker
    this.shake.by(1)
    const on = body.mode === 'stand' && shelf?.under(body.x) === true
    ground.redo(...bare(rock))
    const patch = bared()
    if (on) {
      Object.assign(body, { mode: 'air', vx: body.vx * 0.4, vy: -SLAB.toss })
      walker.stop()
    }
    return patch
  }

  private touched(side: number): void {
    const { ports: { walker, nudged } } = this
    const { body } = walker
    this.shake.by(1.6)
    this.turns = side * PASSER.turns
    this.knock()
    nudged(-side)
    if (body.mode === 'stand' && !this.clings) {
      Object.assign(body, { mode: 'air', vx: -side * PASSER.aside, vy: -PASSER.up })
      walker.stop()
    }
  }

  /* `out`: he is out there; the other rock waits for him. */
  step(dt: number, out: boolean): void {
    this.shelf?.step(dt)
    if (this.shelf?.jerks(dt) === true) {
      this.shake.by(0.5)
    }
    if (out || this.passer.due <= PASSER.comesS) {
      this.passer.step(dt)
    }
    this.turns *= Math.exp(-dt / PASSER.turnsS)
    this.shake.step(dt)
    this.grit.step(dt)
  }

  /* It touches soon, and nothing holds him yet. */
  get warns(): boolean {
    const { due } = this.passer
    return due > 0 && due < PASSER.warnsS && !this.clings
  }

  paint(s: Screen, X: number, Y: number, light: number): void {
    this.grit.paint(s, X, Y, light)
  }
}
