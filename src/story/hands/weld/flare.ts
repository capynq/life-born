import { hash, TAU } from '../../base/math'
import type { Blow, Target } from '../../force/force'
import type { Use } from '../../force/use'
import type { Gear } from '../../gear/gear'
import type { Cell } from '../../land/here'
import { seenAt, type Bench } from '../bench'
import { FLARE } from '../hands.constants'
import { SPARKS } from '../things/inks.constants'
import type { Spot } from './seam'

/* The torch held up in the dark, with nothing to weld: for light, and against what keeps out of it. He stands and turns with it, toward the pointer while that leads, for as long as F is held. */
export class Flare implements Target {
  readonly off = 0
  /* Whether it is dark enough here: whoever keeps the hours says so. */
  dark: () => boolean = () => false
  private due = 0
  private n = 0

  constructor(private readonly bench: Bench, private readonly use: Use, private readonly gear: Gear, private readonly pointer: () => Spot | null = () => null) {}

  /* F would light it now. */
  get may(): boolean {
    return this.gear.chosen === 'torch' && this.dark()
  }

  get at(): Cell {
    return this.bench.pilot
  }

  get stand(): Cell {
    return this.bench.pilot
  }

  near(): boolean {
    return true
  }

  over(): boolean {
    return !this.may
  }

  light(): void {
    const { reach, strength } = this.gear.table.torch
    this.use.begin(this, { force: 'heat', reach, strength, by: 'pilot' }, this.bench.pilot, null)
  }

  /* Where it burns in the ground's picture. */
  get flame(): (Spot & { readonly hot: true }) | null {
    const { bench: { pilot, here }, use } = this
    return use.target === this
      ? { x: pilot.col + Math.cos(pilot.look) * FLARE.out, y: seenAt(here, pilot) - pilot.climb - FLARE.up + Math.sin(pilot.look) * FLARE.out * FLARE.flat, hot: true }
      : null
  }

  hit({ lead }: Blow, dt: number): void {
    const { pilot, here } = this.bench
    const to = this.pointer()
    if (to !== null) {
      pilot.turn(to.x - pilot.col, to.y - seenAt(here, pilot) + FLARE.up)
    } else if (lead !== undefined && (lead.wx !== 0 || lead.wy !== 0)) {
      pilot.turn(lead.wx, lead.wy)
    }
    this.sparks(dt)
  }

  private sparks(dt: number): void {
    const { flame, bench: { pilot, puffs } } = this
    if (flame === null) {
      return
    }
    for (this.due += dt * FLARE.sparks; this.due >= 1; this.due--) {
      const q = this.n++
      const a = hash(q, 91) * TAU
      const v = 6 + 12 * hash(q, 92)
      puffs.add({ x: flame.x, y: pilot.row, z: pilot.row - flame.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, vz: 8 + 14 * hash(q, 93), life: 0.3 + 0.4 * hash(q, 94), r: 0.6, grow: 0, c: SPARKS[hash(q, 95) < 0.4 ? 0 : 1], a: 1, fall: 40 })
    }
  }
}
