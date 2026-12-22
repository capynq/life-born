import { CUT_ALL, CUT_COLS, CUT_ROWS, EDGE_FROM, LEAST_SIN, MARK_REACH, VEIL_BLOCKS, VEIL_ZERO } from './cloud.constants'
import type { GroundLevel } from './groundBake'
import { TAU } from './groundGrid'

/* One level of the clouds with what their ground takes away already taken (LB-134), so a pixel reads one map: its low byte is how thick the cloud stands over what it needs to show, from VEIL_ZERO, or nothing where the sky is clear and no cloud is near enough to throw a shadow there; the slopes stay as they were. Laid out as the clouds are, and made again when they have slid a step of the ground's own map. */
export class CloudVeil {
  width = 0
  texels = new Int32Array(0)
  private level: GroundLevel | null = null
  private cut: Uint8Array | null = null
  private shift = 0
  private readonly cloudy = new Uint8Array((VEIL_BLOCKS * VEIL_BLOCKS) / 2)
  private readonly near = new Uint8Array((VEIL_BLOCKS * VEIL_BLOCKS) / 2)

  over(level: GroundLevel, cut: Uint8Array, turns: number): this {
    const shift = Math.round(turns * CUT_COLS) & (CUT_COLS - 1)
    if (level !== this.level || cut !== this.cut || shift !== this.shift) {
      this.level = level
      this.cut = cut
      this.shift = shift
      this.make(level, cut, shift)
    }
    return this
  }

  private make({ width, texels: from }: GroundLevel, cut: Uint8Array, shift: number): void {
    const size = from.length
    if (this.texels.length !== size) {
      this.texels = new Int32Array(size)
    }
    this.width = width
    const { texels, cloudy, near } = this
    const height = width >> 1
    const cols = Math.min(VEIL_BLOCKS, width)
    const wide = Math.log2(width / cols)
    const perCol = CUT_COLS / width
    const perRow = CUT_ROWS / height
    cloudy.fill(0)
    for (let r = 0; r < height; r++) {
      const need = ((r * perRow) | 0) * CUT_COLS
      const blocks = (r >> wide) * cols
      for (let c = 0; c < width; c++) {
        const g = from[r * width + c]
        const least = cut[need + ((((c * perCol) | 0) - shift) & (CUT_COLS - 1))]
        const over = least === CUT_ALL ? -VEIL_ZERO : (g & 255) - least
        if (over > EDGE_FROM) {
          cloudy[blocks + (c >> wide)] = 1
        }
        const thick = over + VEIL_ZERO
        texels[r * width + c] = (g & 0xffff00) | (thick < 1 ? 1 : thick > 255 ? 255 : thick)
      }
    }
    this.spread(cols)
    for (let r = 0; r < height; r++) {
      const blocks = (r >> wide) * cols
      for (let c = 0; c < width; c++) {
        if (near[blocks + (c >> wide)] === 0) {
          texels[r * width + c] = 0
        }
      }
    }
  }

  /* Marks every block within a jump of where a shadow, or the broken edge of a cloud, can reach: along each row first, then down. */
  private spread(cols: number): void {
    const { cloudy, near } = this
    const rows = cols >> 1
    const down = Math.ceil((MARK_REACH * cols) / TAU)
    near.fill(0)
    for (let r = 0; r < rows; r++) {
      const at = r * cols
      const along = Math.min(cols >> 1, Math.ceil((MARK_REACH * cols) / (TAU * Math.max(LEAST_SIN, Math.sin((Math.max(0, Math.min(r, rows - 1 - r) - down) * Math.PI) / rows)))))
      const top = Math.max(0, r - down)
      const low = Math.min(rows - 1, r + down)
      let last = -cols
      for (let c = -along; c < cols + along; c++) {
        if (cloudy[at + (c & (cols - 1))] === 0) {
          continue
        }
        for (let d = Math.max(0, last + 1, c - along); d <= Math.min(cols - 1, c + along); d++) {
          for (let q = top; q <= low; q++) {
            near[q * cols + d] = 1
          }
          last = d
        }
      }
    }
  }
}
