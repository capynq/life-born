import { M } from '../../../../render/closer/mats.constants'
import { MAT_AT } from '../../../../render/closer/light/lut'
import { NEAR, NEAREST } from '../near.constants'
import { detailOf } from './detail'
import { MADE_OF, STUFFS, type Stuff } from './detail.constants'

/* Which stuff a cell of the ground is, by its mat. */
export const STUFF_OF = new Uint8Array(1 << (16 - MAT_AT))
for (const [stuff, names] of Object.entries(MADE_OF)) {
  for (const name of names) {
    STUFF_OF[M[name]] = STUFFS.indexOf(stuff as Stuff)
  }
}

type Tile = Uint16Array<ArrayBufferLike>

/* The small things of every stuff for each fineness: the same for every ground, and kept for the page. They are made in small slices, those that are wanted first. */
class Tiles {
  private readonly made = new Map<number, (Tile | null)[]>()
  private job: { fine: number; k: number; run: Generator<void, Tile> } | null = null

  private all(fine: number): (Tile | null)[] {
    const all = this.made.get(fine) ?? STUFFS.map(() => null)
    this.made.set(fine, all)
    return all
  }

  has(fine: number): boolean {
    return !this.all(fine).includes(null)
  }

  /* All of one fineness, made at once where they are not there yet. */
  of(fine: number): readonly (Tile | null)[] {
    const all = this.all(fine)
    for (let k = all.indexOf(null); k >= 0; k = all.indexOf(null)) {
      all[k] = this.finish(fine, k)
    }
    return all
  }

  private finish(fine: number, k: number): Tile {
    const run = detailOf(STUFFS[k], fine)
    let next = run.next()
    while (next.done !== true) {
      next = run.next()
    }
    return next.value
  }

  /* Goes on making them until `until`, by the page's clock; false when there is nothing left to make. */
  make(wanted: number, until: number): boolean {
    do {
      this.job ??= this.next(wanted)
      if (this.job === null) {
        return false
      }
      const { fine, k, run } = this.job
      const next = run.next()
      if (next.done === true) {
        this.all(fine)[k] = next.value
        this.job = null
      }
    } while (performance.now() < until)
    return true
  }

  private next(wanted: number): Tiles['job'] {
    const fines = Array.from({ length: NEAREST.foot - NEAR.first + 1 }, (_, k) => NEAR.first + k)
    for (const fine of [...fines.filter((v) => v === wanted), ...fines]) {
      const k = this.all(fine).indexOf(null)
      if (k >= 0) {
        return { fine, k, run: detailOf(STUFFS[k], fine) }
      }
    }
    return null
  }
}

export const tiles = new Tiles()
