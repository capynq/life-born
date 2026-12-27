import { SHORE } from '../../../render/closer/land/landform.constants'
import { M } from '../../../render/closer/mats.constants'
import { FAMILY } from '../../../render/closer/types'
import { FORE, FRAME } from '../ground/ground.constants'
import type { GroundWorld } from '../ground/groundWorld'
import { siteAt } from '../ground/site'
import { layShelves, shoreDistances } from '../ground/tide'
import { WideLand } from '../ground/wideLand'
import { BEYOND } from './edge.constants'
import { placeFor } from './place'
import { Sheet } from './sheet'
import { cornerOf, shiftOf } from './spots'

const CELLS = BEYOND.size ** 2

/* The land about a spot of the world, made only where someone asks: what lies over the end of a ground is known without making the ground beside. Where water stands is soon told, how deep it is there is not. */
class Outland {
  readonly water = new Sheet((i, j) => Uint8Array.from({ length: CELLS }, (_, o) => (this.isWater(i * BEYOND.size + (o % BEYOND.size), j * BEYOND.size + Math.floor(o / BEYOND.size)) ? 1 : 0)))
  readonly top = new Sheet((i, j) => this.heights(i, j))
  readonly wet = new Sheet((i, j) => (this.water.of(i, j).includes(1) ? this.depths(i, j) : new Uint8Array(CELLS)))

  constructor(private readonly land: WideLand, private readonly ox: number, private readonly oy: number, private readonly molten: boolean) {}

  private isWater(col: number, row: number): boolean {
    const x = col - this.ox
    const y = (row - this.oy) / FORE
    return this.land.water(x, y) > SHORE || this.land.river(x, y) < 0
  }

  private heights(i: number, j: number): Int16Array {
    const { size } = BEYOND
    const water = this.water.of(i, j)
    return Int16Array.from({ length: CELLS }, (_, o) => (water[o] > 0 ? 0 : Math.max(1, Math.round(this.land.height(i * size + (o % size) - this.ox, (j * size + Math.floor(o / size) - this.oy) / FORE)))))
  }

  /* How deep it is goes by the way to the shore: the land about the square is asked too, as far as that counts. */
  private depths(i: number, j: number): Uint8Array {
    const { size, shore } = BEYOND
    const w = size + shore * 2
    const [left, back] = [i * size - shore, j * size - shore]
    const matTop = Uint8Array.from({ length: w * w }, (_, o) => (this.water.at(left + (o % w), back + Math.floor(o / w)) > 0 ? M.sea : M.sand))
    const f = { w, matTop, frame: { ox: this.ox - left, oy: this.oy - back } }
    const wet = layShelves(f, this.land, shoreDistances(matTop, w), this.molten)
    return Uint8Array.from({ length: CELLS }, (_, o) => wet[(Math.floor(o / size) + shore) * w + shore + (o % size)])
  }
}

/* What the land there is made with, the same on every ground of a world. */
export interface Kept {
  isle: number | null
  worked: readonly number[]
  molten: boolean
}

/* Those asked for last: from one ground to the next the same places are asked for again. */
const made = new Map<string, Outland>()

function outlandAt(world: GroundWorld, spot: number, { isle, worked, molten }: Kept): Outland {
  const site = siteAt(world, spot)
  const place = placeFor(world, spot, isle, worked)
  const key = JSON.stringify([spot, molten, site, place])
  const at = cornerOf(spot)
  const out = made.get(key) ?? new Outland(new WideLand(site, FAMILY.riverstone, place), FRAME.ox - at.col, FRAME.oy - at.row, molten)
  made.delete(key)
  made.set(key, out)
  if (made.size > BEYOND.kept) {
    made.delete(made.keys().next().value ?? '')
  }
  return out
}

/* The land over the end of a ground, by the ground's own columns and rows. */
export interface Beyond {
  top(col: number, row: number): number
  /* How deep one stands there. */
  wet(col: number, row: number): number
  isWater(col: number, row: number): boolean
}

/* The land about `about`, as it is called on the ground about `spot`; nothing is made before it is asked. */
export function beyondOf(world: GroundWorld, spot: number, about: number, kept: Kept): Beyond {
  const by = shiftOf(spot, about)
  let out: Outland | null = null
  const read = (part: 'top' | 'wet' | 'water', col: number, row: number): number => {
    out ??= outlandAt(world, about, kept)
    return out[part].at(Math.round(col) - by.col, Math.round(row) - by.row)
  }
  return { top: (col, row) => read('top', col, row), wet: (col, row) => read('wet', col, row), isWater: (col, row) => read('water', col, row) > 0 }
}
