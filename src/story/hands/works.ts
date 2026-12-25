import type { RigPrep } from '../../render/closeBodyRig'
import type { Screen } from '../base/screen'
import type { Input } from '../flight/input'
import type { Ground } from '../land/ground/ground'
import type { Cell, Standing } from '../land/here'
import type { Bench } from './bench'
import type { GroundKey } from './finds'
import { Hands } from './hands'
import { lying, paintBorne, paintOver } from './paintHands'
import type { Reach } from './weld/seam'
import { Hulk } from './yard/hulk'
import { HULK } from './yard/wreck.constants'
import { furnish, inWreck, noYard } from './yard/yard'

/* She sets down this far from the old ship and from what lies about, beyond her own feet. */
const CLEAR = { wreck: 36, thing: 32 } as const

/* Where the old ship stands among the rows. */
const FRONT = 12

/* All there is to do on a ground with one's hands, and what lies on it. */
export class Works {
  readonly hands: Hands
  readonly hulk = new Hulk()

  constructor(readonly bench: Bench) {
    this.hands = new Hands(bench)
  }

  leave(): void {
    this.hands.clear()
    this.bench.yard = noYard()
  }

  arrive(g: Ground, prep: RigPrep, key: GroundKey): void {
    this.bench.yard = furnish(g, prep, key, this.bench.finds, this.bench.needs.grown)
    const { wreck } = this.bench.yard
    if (wreck !== null) {
      this.hulk.prepare(wreck, g)
    }
  }

  /* One does not walk through the old ship. */
  readonly blocked = (col: number, row: number): boolean => inWreck(this.bench.yard.wreck, col, row)

  /* Nor does the new one come down on her, or on anything that lies there. */
  readonly full = (col: number, row: number): boolean => {
    const { wreck, things } = this.bench.yard
    return inWreck(wreck, col, row, CLEAR.wreck) || things.some((k) => Math.hypot(k.col - col, k.row - row) < CLEAR.thing)
  }

  get round(): { at: Cell; r: number } | null {
    const { wreck } = this.bench.yard
    return wreck === null ? null : { at: wreck, r: HULK.round + 3 }
  }

  reach(input: Input, wx: number, wy: number): Reach {
    const { view } = this.bench.here
    return { x: input.mx - view.sx + view.cx, y: input.my - view.sy + view.cy, held: input.held, key: input.down('KeyE') === 1, pressed: input.took('KeyE'), wx, wy }
  }

  standing(p: Screen, g: Ground): Standing[] {
    const { bench, hulk } = this
    const { wreck } = bench.yard
    const old = wreck === null ? [] : [{ row: wreck.row + FRONT, paint: () => hulk.paint(p, wreck, g, bench.here.x(wreck.col), bench.here.y(wreck.row, wreck.col)) }]
    return [...old, ...lying(p, this.hands, bench, g)]
  }

  borne(p: Screen): void {
    paintBorne(p, this.hands, this.bench)
  }

  over(p: Screen, afoot: boolean): void {
    paintOver(p, this.hands, this.bench, afoot)
  }
}
