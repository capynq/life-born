/* Which corners of a cell are cut, and by how much: a step of one cell to one, or of two cells along or down to one. */
const SHAPES = [[0.5, 0.5], [1, 0.5], [0.5, 1]] as const

/* For a fineness, corner and shape by shape, the points of a cell that belong to its neighbours. */
const cuts = new Map<number, Uint8Array[]>()

function cutsOf(fine: number): Uint8Array[] {
  const had = cuts.get(fine)
  if (had !== undefined) {
    return had
  }
  const all = Array.from({ length: 12 }, (_, n) => {
    const [long, tall] = SHAPES[n % 3]
    const corner = Math.floor(n / 3)
    return Uint8Array.from({ length: fine * fine }, (_, o) => {
      const x = o % fine
      const y = Math.floor(o / fine)
      const u = ((corner & 1) === 0 ? x + 0.5 : fine - x - 0.5) / fine
      const v = (corner < 2 ? y + 0.5 : fine - y - 0.5) / fine
      return u / long + v / tall < 0.99 ? 1 : 0
    })
  })
  cuts.set(fine, all)
  return all
}

/* Lays one cell's points on the sheet. */
type Put = (i: number, j: number, w: number, h: number, ink: number, a: number) => void

/* What is painted in whole cells, kept until it is done, and then laid on a finer sheet without its stairs: where two neighbours of a cell are one ink, they round off its corner. No ink is mixed. */
export class Layer {
  private w = 0
  private h = 0
  private cells = new Uint32Array(0)
  private left = Infinity
  private right = -Infinity
  private top = Infinity
  private low = -Infinity
  /* Of the cell at hand, corner by corner: the ink that rounds it off, and how. */
  private readonly mask = new Uint32Array(4)
  private readonly shape = new Int32Array(4)

  size(w: number, h: number): void {
    if (w === this.w && h === this.h) {
      return
    }
    this.w = w
    this.h = h
    const all = (w + 4) * (h + 4)
    if (this.cells.length < all) {
      this.cells = new Uint32Array(Math.ceil(all * 1.3))
    }
  }

  get isEmpty(): boolean {
    return this.right < this.left
  }

  put(x: number, y: number, r: number, g: number, b: number, a: number): void {
    if (x < -1 || y < -1 || x > this.w || y > this.h || a <= 0) {
      return
    }
    const o = (y + 2) * (this.w + 4) + x + 2
    const was = this.cells[o]
    const had = (was >>> 24) / 255
    if (a >= 1 || had === 0) {
      this.cells[o] = ((Math.round(Math.min(1, a) * 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0
    } else {
      const all = a + had * (1 - a)
      const k = a / all
      const over = (from: number, to: number): number => Math.round(from + (to - from) * k)
      this.cells[o] = ((Math.round(all * 255) << 24) | (over((was >>> 16) & 255, b & 255) << 16) | (over((was >>> 8) & 255, g & 255) << 8) | over(was & 255, r & 255)) >>> 0
    }
    this.left = Math.min(this.left, x)
    this.right = Math.max(this.right, x)
    this.top = Math.min(this.top, y)
    this.low = Math.max(this.low, y)
  }

  /* All of it onto the sheet, `fine` points a cell, and it is empty again. */
  lay(fine: number, dx: number, dy: number, put: Put): void {
    const { cells, left, right, top, low } = this
    const wide = this.w + 4
    for (let y = top - 1; y <= low + 1; y++) {
      for (let x = left - 1; x <= right + 1; x++) {
        const o = (y + 2) * wide + x + 2
        if (this.cut(o, wide)) {
          this.inParts(fine, x * fine + dx, y * fine + dy, cells[o] ?? 0, put)
        } else {
          ink(put, x * fine + dx, y * fine + dy, fine, fine, cells[o] ?? 0)
        }
      }
    }
    for (let y = top; y <= low; y++) {
      cells.fill(0, (y + 2) * wide + left + 2, (y + 2) * wide + right + 3)
    }
    this.left = this.top = Infinity
    this.right = this.low = -Infinity
  }

  /* Finds which corners of a cell its neighbours round off, and with what; false if none. */
  private cut(o: number, wide: number): boolean {
    const { cells, mask, shape } = this
    const c = cells[o] ?? 0
    const u = cells[o - wide] ?? 0
    const d = cells[o + wide] ?? 0
    const l = cells[o - 1] ?? 0
    const r = cells[o + 1] ?? 0
    if (u === d && l === r) {
      return false
    }
    let any = false
    for (let k = 0; k < 4; k++) {
      const across = (k & 1) === 0 ? l : r
      const beyond = (k & 1) === 0 ? r : l
      const up = k < 2 ? u : d
      const under = k < 2 ? d : u
      const on = up === across && up !== c && up !== beyond && across !== under
      shape[k] = on ? cornerOf(cells, o, wide, k, up) : -1
      mask[k] = up
      any ||= on
    }
    return any
  }

  /* A cell with cut corners, in runs of one ink. */
  private inParts(fine: number, i: number, j: number, c: number, put: Put): void {
    const all = cutsOf(fine)
    for (let t = 0; t < fine; t++) {
      let from = 0
      let last = this.inkAt(all, t * fine, c)
      for (let s = 1; s < fine; s++) {
        const v = this.inkAt(all, t * fine + s, c)
        if (v !== last) {
          ink(put, i + from, j + t, s - from, 1, last)
          from = s
          last = v
        }
      }
      ink(put, i + from, j + t, fine - from, 1, last)
    }
  }

  private inkAt(all: readonly Uint8Array[], n: number, c: number): number {
    const { mask, shape } = this
    let v = c
    for (let k = 0; k < 4; k++) {
      if (shape[k] >= 0 && all[k * 3 + shape[k]][n] === 1) {
        v = mask[k]
      }
    }
    return v
  }
}

/* How the corner `k` goes on: along if the cell beyond in its row is the same, down if the one in its column is. */
function cornerOf(cells: Uint32Array, o: number, wide: number, k: number, ink: number): number {
  const x = (k & 1) === 0 ? -1 : 1
  const y = k < 2 ? -wide : wide
  const along = cells[o + y - x] === ink
  const down = cells[o - y + x] === ink
  return along === down ? 0 : along ? 1 : 2
}

function ink(put: Put, i: number, j: number, w: number, h: number, c: number): void {
  if (c !== 0) {
    put(i, j, w, h, (c | 0xff000000) >>> 0, (c >>> 24) / 255)
  }
}
