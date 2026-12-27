import type { Blocked } from '../land/footing'
import type { Ground } from '../land/ground/ground'
import { FORE, WET } from '../land/ground/ground.constants'
import type { Cell, Here } from '../land/here'
import { EDGE, STEP_UP } from '../land/pilot/pilot.constants'

/* Cells of the ground to one of this map. */
const GRAIN = 2

/* All that can be walked to from her door. It is found once for a ground and a place of hers, and only where there is deep sea to come back from. */
export class Mainland {
  private of: Ground | null = null
  private door = -1
  private sea = false
  private w = 0
  private h = 0
  private mine = new Uint8Array(0)
  /* The cells still to go on from: `from` up to `n` of them. */
  private due = new Int32Array(0)
  private from = 0
  private n = 0

  /* Go on looking, at most so many cells of the map now: it goes on while he is out and is done before he leaps far. */
  seek({ ground: g }: Here, door: Cell, most: number): void {
    if (g === null) {
      return
    }
    this.begin(g, door)
    if (!this.sea) {
      return
    }
    const { w, due } = this
    const end = this.from + most
    for (; this.from < this.n && this.from < end; this.from++) {
      const from = due[this.from]
      const col = from % w
      const row = (from - col) / w
      const top = g.top[row * GRAIN * g.w + col * GRAIN]
      this.go(g, col - 1, row, top)
      this.go(g, col + 1, row, top)
      this.go(g, col, row - 1, top)
      this.go(g, col, row + 1, top)
    }
  }

  /* On to a cell beside one that is `top` high, if a foot gets there. */
  private go(g: Ground, col: number, row: number, top: number): void {
    const x = col * GRAIN
    const y = row * GRAIN
    if (x < EDGE.x || y < EDGE.top || x > g.w - EDGE.x || y > g.h - EDGE.foot) {
      return
    }
    const to = row * this.w + col
    const at = y * g.w + x
    if (this.mine[to] === 1 || g.wet[at] >= WET.deep || Math.abs(g.top[at] - top) > STEP_UP) {
      return
    }
    this.mine[to] = 1
    this.due[this.n++] = to
  }

  private begin(g: Ground, door: Cell): void {
    this.w = Math.floor(g.w / GRAIN)
    this.h = Math.floor(g.h / GRAIN)
    const { w, h } = this
    const start = Math.min(h - 1, Math.round(door.row / GRAIN)) * w + Math.min(w - 1, Math.round(door.col / GRAIN))
    if (g === this.of && start === this.door) {
      return
    }
    this.sea = g === this.of ? this.sea : g.wet.includes(WET.deep)
    this.of = g
    this.door = start
    this.from = 0
    this.n = 1
    if (this.sea) {
      this.mine = new Uint8Array(w * h)
      this.due = new Int32Array(w * h)
      this.mine[start] = 1
      this.due[0] = start
    }
  }

  /* Whether a foot gets there from her door, as far as it is known yet. */
  has({ col, row }: Cell): boolean {
    return !this.sea || this.from < this.n || this.mine[Math.round(row / GRAIN) * this.w + Math.round(col / GRAIN)] === 1
  }

  /* The place of it nearest to another: ring after ring about that, until none farther out can be nearer. */
  nearest(here: Here, door: Cell, to: Cell, blocked: Blocked): Cell {
    this.seek(here, door, Infinity)
    const { w, h, mine } = this
    if (!this.sea) {
      return door
    }
    const midCol = Math.round(to.col / GRAIN)
    const midRow = Math.round(to.row / GRAIN)
    let best = Infinity
    let out = -1
    const look = (col: number, row: number): void => {
      const k = row * w + col
      if (col < 0 || col >= w || mine[k] !== 1) {
        return
      }
      const d = (col * GRAIN - to.col) ** 2 + ((row * GRAIN - to.row) / FORE) ** 2
      if ((d < best || (d === best && k < out)) && !blocked(col * GRAIN, row * GRAIN)) {
        best = d
        out = k
      }
    }
    for (let r = 0; r <= Math.max(w, h) && (r === 0 || ((r - 0.5) * GRAIN) ** 2 <= best); r++) {
      for (let row = Math.max(0, midRow - r); row <= Math.min(h - 1, midRow + r); row++) {
        const step = r === 0 || Math.abs(row - midRow) === r ? 1 : 2 * r
        for (let col = midCol - r; col <= midCol + r; col += step) {
          look(col, row)
        }
      }
    }
    return out < 0 ? door : { col: (out % w) * GRAIN, row: Math.floor(out / w) * GRAIN }
  }
}
