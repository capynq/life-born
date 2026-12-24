import { cellHash } from '../../surface/lifePaint'
import { CELL_SALT, RAGGED } from './way.constants'

export interface CellGrid {
  cols: number
  rows: number
}

const NEVER = Infinity
const OUTSIDE = -1
const WAITING = -2

function beside(c: number, k: number, { cols, rows }: CellGrid): number {
  const col = c % cols
  if (k < 2) {
    return c - col + ((col + (k === 0 ? 1 : cols - 1)) % cols)
  }
  const n = k === 2 ? c - cols : c + cols
  return n >= 0 && n < cols * rows ? n : -1
}

/* One value for each cell of a world (its owner, whether a war's stripes run there), on its way from what is shown to what is known. A new value spreads cell by cell from where it already is: over land from the border, inland from one cell on a land it did not hold, as many cells in every moment, so a province and a whole world both flow. A cell only ever changes from what it shows to what is known, and none waits longer than the time given for its change. */
export class CellFlow {
  shown = new Uint8Array(0)
  private known = new Uint8Array(0)
  private due = new Float64Array(0)
  private dist = new Int32Array(0)
  private waiting: number[] = []

  get moving(): boolean {
    return this.waiting.length > 0
  }

  /* When a cell shows what is known of it; Infinity when it already does. */
  dueAt(cell: number): number {
    return this.due[cell] ?? NEVER
  }

  settle(known: Uint8Array): void {
    if (this.shown.length !== known.length) {
      this.shown = new Uint8Array(known.length)
      this.known = new Uint8Array(known.length)
      this.due = new Float64Array(known.length)
      this.dist = new Int32Array(known.length).fill(OUTSIDE)
    }
    this.shown.set(known)
    this.known.set(known)
    this.due.fill(NEVER)
    this.waiting = []
  }

  /* `seedOf`: the cell a value starts from where it holds no land yet. */
  feed(known: Uint8Array, grid: CellGrid, now: number, span: number, seedOf: (value: number) => number): void {
    const changed = new Map<number, number[]>()
    let any = false
    for (let c = 0; c < known.length; c++) {
      const v = known[c]
      if (v === this.known[c]) {
        continue
      }
      any = true
      this.known[c] = v
      if (v === this.shown[c]) {
        this.due[c] = NEVER
      } else {
        const list = changed.get(v)
        if (list === undefined) {
          changed.set(v, [c])
        } else {
          list.push(c)
        }
      }
    }
    if (!any) {
      return
    }
    for (const [value, cells] of changed) {
      this.order(cells, value, grid, seedOf(value)).forEach((c, i) => {
        this.due[c] = Math.min(this.due[c], now + (span * (i + 1)) / cells.length)
      })
      this.waiting.push(...cells)
    }
    this.waiting = [...new Set(this.waiting)].filter((c) => this.due[c] < NEVER)
  }

  step(now: number): void {
    this.waiting = this.waiting.filter((c) => {
      if (this.due[c] > now) {
        return true
      }
      this.shown[c] = this.known[c]
      this.due[c] = NEVER
      return false
    })
  }

  private order(cells: number[], value: number, grid: CellGrid, seed: number): number[] {
    const { dist, shown } = this
    for (const c of cells) {
      dist[c] = WAITING
    }
    const queue: number[] = []
    let read = 0
    let far = 0
    const run = (): void => {
      for (; read < queue.length; read++) {
        const c = queue[read]
        far = Math.max(far, dist[c])
        for (let k = 0; k < 4; k++) {
          const n = beside(c, k, grid)
          if (n >= 0 && dist[n] === WAITING) {
            dist[n] = dist[c] + 1
            queue.push(n)
          }
        }
      }
    }
    for (const c of cells) {
      for (let k = 0; k < 4 && dist[c] === WAITING; k++) {
        const n = beside(c, k, grid)
        if (n >= 0 && shown[n] === value) {
          dist[c] = 0
          queue.push(c)
        }
      }
    }
    run()
    const overseas = far >> 1
    for (const c of dist[seed] === WAITING ? [seed, ...cells] : cells) {
      if (dist[c] === WAITING) {
        dist[c] = overseas
        queue.push(c)
        run()
      }
    }
    const turn = new Map(cells.map((c) => [c, dist[c] + RAGGED * cellHash(CELL_SALT, c)]))
    for (const c of cells) {
      dist[c] = OUTSIDE
    }
    return [...cells].sort((a, b) => (turn.get(a) as number) - (turn.get(b) as number) || a - b)
  }
}
