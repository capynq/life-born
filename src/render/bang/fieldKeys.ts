import { KEYS } from './bang.constants'
import { BangField, type FillRows } from './bangField'
import type { MatterMap } from './bangMatter'
import type { BangRoll } from './bangRoll'
import type { BangTiles } from './bangTiles'
import { momentAt } from './bangTime'
import type { BangView } from './bangView'
import { DEEP } from './plasmaDeep.constants'

interface Key {
  /* Which moment, in steps from the burst; -1 for none. */
  at: number
  calm: boolean
  rows: number
  field: BangField
  fill: FillRows | null
}

const NONE = -1

function moved(a: BangView | null, b: BangView): boolean {
  return a === null || a.w !== b.w || a.h !== b.h || Math.abs(a.ox - b.ox) > KEYS.still || Math.abs(a.oy - b.oy) > KEYS.still || Math.abs(a.box - b.box) > KEYS.still
}

/* Spreads the coarse field's work over the frames: the moments ahead are made a few rows at a time, and each frame is a blend of the two round it. The burst and a moving view are worked out whole. */
export class FieldKeys {
  private readonly keys: Key[] = Array.from({ length: 3 }, () => ({ at: NONE, calm: false, rows: 0, field: new BangField(), fill: null }))
  private view: BangView | null = null
  private age = Number.NaN

  constructor(private readonly roll: BangRoll) {}

  fill(out: BangField, view: BangView, age: number, calm: boolean, tiles: BangTiles, map: MatterMap): void {
    const passed = age - this.age
    const steady = !moved(this.view, view) && passed >= 0 && passed < KEYS.stepS * 2
    this.view = view
    this.age = age
    if (!steady) {
      this.drop()
    }
    const now = momentAt(age, this.roll, calm)
    const at = Math.floor(age / KEYS.stepS)
    if (steady && passed > 0) {
      this.work(at, passed, view, calm, tiles, map)
    }
    const a = this.done(at, calm)
    const b = this.done(at + 1, calm)
    if (a === null || b === null) {
      out.fill(view, now, this.roll, tiles, map)
      return
    }
    out.blend(a, b, age / KEYS.stepS - at, now.deep >= DEEP.swap)
    out.place(view, now, this.roll)
  }

  private drop(): void {
    for (const key of this.keys) {
      key.at = NONE
    }
  }

  private done(at: number, calm: boolean): BangField | null {
    const key = this.keys[at % this.keys.length]
    return key.at === at && key.calm === calm && key.rows >= key.field.ny ? key.field : null
  }

  private work(at: number, passed: number, view: BangView, calm: boolean, tiles: BangTiles, map: MatterMap): void {
    let share = Math.min(KEYS.most, Math.max(KEYS.least, (passed / KEYS.stepS) * KEYS.ahead))
    for (let k = at; k <= at + 2 && share > 0; k++) {
      const key = this.keys[k % this.keys.length]
      if (key.at !== k || key.calm !== calm) {
        const m = momentAt(k * KEYS.stepS, this.roll, calm)
        /* A key that would be passed before it is ready is not begun. */
        if ((m.deep <= 0 && m.t < DEEP.from - KEYS.lead * KEYS.stepS) || (k === at && passed < KEYS.stepS)) {
          continue
        }
        const fill = key.field.plan(view, m, this.roll, tiles, map)
        if (key.field.lit) {
          continue
        }
        key.at = k
        key.calm = calm
        key.rows = 0
        key.fill = fill
      }
      const left = key.field.ny - key.rows
      if (left > 0 && key.fill !== null) {
        const rows = Math.min(left, Math.ceil(share * key.field.ny))
        key.fill(key.rows, key.rows + rows)
        key.rows += rows
        share -= rows / key.field.ny
      }
    }
  }
}
