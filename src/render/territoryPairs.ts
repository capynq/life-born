/* The stripes' memory (map6): which two teams each cell of shared ground showed at the last settle, kept on the world-fixed lattice, so the next settle can favour them (Territory weighs a remembered team's field by PAIR_HOLD) and a cell's stripes do not flip between near-equal civs as the camera pans or a share moves by one star. A change of cell size or zoom forgets it all. */
export const PAIR_HOLD = 1.3

export class StripePairs {
  private a = new Int32Array(0)
  private b = new Int32Array(0)
  private lastA = new Int32Array(0)
  private lastB = new Int32Array(0)
  private cell = 0
  private zoom = Number.NaN
  private kx = 0
  private ky = 0
  private cw = 0
  private ch = 0
  /* The teams remembered for each cell of this settle's lattice (-1 for none). */
  heldA = new Int32Array(0)
  heldB = new Int32Array(0)

  /* A new settle on a lattice of cw x ch cells whose cell (0, 0) is world cell (-kx, -ky): last settle's pairs move to the cells they now fall on. */
  begin(cell: number, zoom: number, kx: number, ky: number, cw: number, ch: number, on: boolean): void {
    const size = cw * ch
    if (this.heldA.length < size) {
      this.heldA = new Int32Array(size)
      this.heldB = new Int32Array(size)
    }
    const keep = on && cell === this.cell && zoom === this.zoom
    ;[this.lastA, this.a] = [this.a, this.lastA]
    ;[this.lastB, this.b] = [this.b, this.lastB]
    const dx = this.kx - kx
    const dy = this.ky - ky
    const { heldA, heldB, lastA, lastB } = this
    for (let cy = 0; cy < ch; cy++) {
      const py = cy + dy
      for (let cx = 0; cx < cw; cx++) {
        const px = cx + dx
        const c = cy * cw + cx
        if (keep && px >= 0 && py >= 0 && px < this.cw && py < this.ch) {
          heldA[c] = lastA[py * this.cw + px]
          heldB[c] = lastB[py * this.cw + px]
        } else {
          heldA[c] = -1
          heldB[c] = -1
        }
      }
    }
    if (this.a.length < size) {
      this.a = new Int32Array(size)
      this.b = new Int32Array(size)
    }
    this.a.fill(-1, 0, size)
    this.b.fill(-1, 0, size)
    this.cell = cell
    this.zoom = zoom
    this.kx = kx
    this.ky = ky
    this.cw = cw
    this.ch = ch
  }

  holds(c: number, team: number): boolean {
    return this.heldA[c] === team || this.heldB[c] === team
  }

  keep(c: number, low: number, high: number): void {
    this.a[c] = low
    this.b[c] = high
  }
}
