import { PAINTING_SPAN } from './death.constants'
import { LAMP_STEP, PLACE_BIAS, type PackedCells, type Clearing, type SheetCells, type SheetWindow } from './deathCells'
import { FINE_GAIN, PRESS_FROM } from './deathDetail.constants'
import { SHEET_REACH } from './deathPaint.constants'
import type { PaintingLevel } from './deathPaintings'
import type { DeathPose } from './deathShape'
import { openedTable, pressed, strandRow, type Strands } from './deathStrands'

const FIXED = 65536
const LEVELS = 256
const HUE_MASK = 0xf00
let gains = new Int32Array(0)

/* What a strength of up to twice the most comes to, by how far the threads show. */
const press = new Uint8Array(LEVELS * 8)
let pressShare = -1

function pressTable(share: number): Uint8Array {
  if (share !== pressShare) {
    pressShare = share
    for (let v = 0; v < press.length; v++) {
      press[v] = Math.min(255, Math.round(v > PRESS_FROM ? v + (pressed(v) - v) * share : v))
    }
  }
  return press
}

/* A cloud as large on the screen as the large copy of its painting, or up to twice as small: every pixel takes the texel under it, thickened or thinned by the threads. The colour's edges are the painting's own. A pixel is written first and counted only if it shows, which spares the processor a guess at every one. The part of the cloud in `window` is added to what the cells hold. */
export function bakeLarge(cells: PackedCells, lamps: SheetCells, level: PaintingLevel, pose: DeathPose, radius: number, window: SheetWindow, clearing: Clearing, strands: Strands, bars: Int32Array): void {
  const { size, texels } = level
  const { x0, y0, x1, y1 } = window
  const across = x1 - x0 + 1
  const down = y1 - y0 + 1
  cells.reserve(across * down + 1)
  lamps.reserve((Math.ceil(across / LAMP_STEP) + 1) * (Math.ceil(down / LAMP_STEP) + 1))
  if (gains.length < across) {
    gains = new Int32Array(across)
  }
  const { at, key } = cells
  const scale = size / (PAINTING_SPAN * radius)
  const stepX = Math.round(pose.mirror * pose.cos * scale * FIXED)
  const stepY = Math.round(-pose.mirror * pose.sin * scale * FIXED)
  const round = pressTable(strands.share)
  const reach = radius * SHEET_REACH
  const least = Math.ceil(bars[0] / (1 - strands.share + strands.share * FINE_GAIN.most))
  const clears = clearing.share > 0 ? clearing.to * clearing.to : 0
  const open = clears > 0 ? openedTable(clearing) : null
  let n = cells.count
  for (let dy = y0; dy <= y1; dy++) {
    const half = Math.floor(Math.sqrt(Math.max(0, reach * reach - dy * dy)))
    const from = Math.max(-half, x0)
    const to = Math.min(half, x1)
    if (from > to) {
      continue
    }
    let u = Math.floor((dy * pose.sin * scale + size / 2) * FIXED) + from * stepX
    let v = Math.floor((dy * pose.cos * scale + size / 2) * FIXED) + from * stepY
    const place = (dy & 3) * 4
    const line = (dy - cells.y0 + PLACE_BIAS) * FIXED + PLACE_BIAS - cells.x0
    const lit = (dy & (LAMP_STEP - 1)) === 0
    strandRow(gains, strands.octaves, strands.share, from, dy, to - from + 1)
    for (let dx = from; dx <= to; dx++, u += stepX, v += stepY) {
      const texel = texels[(v >> 16) * size + (u >> 16)]
      let value = texel & 255
      if (value < least) {
        continue
      }
      const far = dx * dx + dy * dy
      if (open !== null && far < clears) {
        value = (value * open.table[(far * open.scale) | 0]) >> 8
      }
      if (lit && (dx & (LAMP_STEP - 1)) === 0) {
        const k = lamps.count++
        lamps.dx[k] = dx
        lamps.dy[k] = dy
        lamps.value[k] = value
        lamps.hue[k] = texel >> 8
      }
      value = round[(value * (gains[dx - from] >> 8)) >> 8]
      const spot = place + (dx & 3)
      at[n] = line + dx
      key[n] = ((texel & HUE_MASK) << 4) | (value << 4) | spot
      n += (bars[spot] - 1 - value) >>> 31
    }
  }
  cells.count = n
}
