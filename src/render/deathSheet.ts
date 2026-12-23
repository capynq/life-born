import { FINE_FROM_PX, LARGE_FROM_PX, PAINTING_SPAN } from './death.constants'
import type { DeathColours } from './deathColours'
import { SheetCells, type Clearing, type SheetWindow } from './deathCells'
import { FINE_GAIN, PRESS_FROM } from './deathDetail.constants'
import { LargeSheet } from './deathLargeSheet'
import { openedAt, pressed, strandRow, strandsAt, type Strands } from './deathStrands'
import { COOLING, COVER, EMIT, FAINTEST, SHEET_REACH, SPARE, TIDY_S, TONES, TONE_DROP, WEAR, WEAR_POWER } from './deathPaint.constants'
import type { Painting, PaintingLevel } from './deathPaintings'
import type { DeathPose } from './deathShape'
import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { C, PALETTE_RGB } from './palette'

const BYTE = 1 / 255
const THREAD_UNIT = 1 / 65536

/* The threads along one row of a small sheet. */
const row = new Int32Array(Math.ceil(2 * SHEET_REACH * LARGE_FROM_PX) + 4)

/* How a sheet is laid down: `tone` its brightness, `body` how much thicker its gas lies than painted, `worn` the strength below which it is gone, `glow` its share of light, and `under` how far it keeps off every pixel something else has drawn. */
export interface SheetLook {
  tone: number
  body: number
  worn: number
  cool: number
  glow: number
  under: number
  colours: DeathColours
}

/* Bilinear strength, 0 to 255, of one level at a point in its own texels. */
function sample(texels: Uint16Array, size: number, x: number, y: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  if (i < 0 || j < 0 || i >= size - 1 || j >= size - 1) {
    return 0
  }
  const at = j * size + i
  const a = texels[at] & 255
  const b = texels[at + 1] & 255
  const c = texels[at + size] & 255
  const d = texels[at + size + 1] & 255
  const fx = x - i
  const top = a + (b - a) * fx
  return top + (c + (d - c) * fx - top) * (y - j)
}

function hueAt(texels: Uint16Array, size: number, x: number, y: number): number {
  return texels[Math.min(size - 1, Math.max(0, Math.round(y))) * size + Math.min(size - 1, Math.max(0, Math.round(x)))] >> 8
}

/* Which copies of a painting a cloud of this radius shows, and how far it is from the coarser to the finer: a growing shell gains its threads by degrees. */
function levelsFor(painting: Painting, fine: PaintingLevel | null, radius: number): { coarse: PaintingLevel; sharp: PaintingLevel; mix: number } {
  const across = PAINTING_SPAN * radius
  const largest = painting[0]
  if (across >= largest.size) {
    return fine !== null && radius >= FINE_FROM_PX ? { coarse: fine, sharp: fine, mix: 1 } : { coarse: largest, sharp: largest, mix: 1 }
  }
  for (let k = 1; k < painting.length; k++) {
    const level = painting[k]
    if (across >= level.size) {
      const mix = Math.min(1, 2 * (across / level.size - 1))
      return { coarse: level, sharp: painting[k - 1], mix }
    }
  }
  const last = painting[painting.length - 1]
  return { coarse: last, sharp: last, mix: 1 }
}

/* How worn a cloud is at a brightness, for the lively shell whose fade is its light's. */
export function wornAt(lift: number): number {
  return FAINTEST + WEAR * Math.pow(1 - Math.min(1, Math.max(0, lift)), WEAR_POWER)
}

/* What a sheet is made for: the view, in pixels from the cloud's centre, and the look that is coming. */
export interface SheetFrame extends SheetWindow {
  clearing: Clearing
  /* How worn the coming look is and how much body it has: gas that would show nothing under it is left out. */
  worn: number
  body: number
}

const WHOLE: SheetFrame = { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity, clearing: { share: 0, from: 0, to: 1, mist: 0 }, worn: FAINTEST, body: 1 }

/* One cloud's painting at one radius: its strength and hue on each art pixel round the centre. A settled cloud's sheet stays good for as long as the zoom holds, so standing costs only the laying. The dither is fixed to the cloud, not the screen, so it moves whole with its star. */
export class DeathSheet {
  private readonly cells = new SheetCells()
  private readonly large = new LargeSheet()
  private isLarge = false
  private radius = 0
  private sharp: PaintingLevel | null = null
  private made = ''
  private worn = 0
  private body = 1
  /* The least strength that shows at each place of the dither. */
  private readonly bars = new Int32Array(BAYER4.length)
  private tidiedAt = Number.NEGATIVE_INFINITY
  private laid = false
  bakes = 0

  get size(): number {
    return this.isLarge ? this.large.size : this.cells.count
  }

  /* How many cells it keeps room for. */
  get room(): number {
    return this.cells.room + this.large.room
  }

  fit(painting: Painting, fine: PaintingLevel | null, pose: DeathPose, radius: number, seed = 0, frame: SheetFrame = WHOLE): void {
    const levels = levelsFor(painting, fine, radius)
    const { clearing, worn, body } = frame
    const strands = strandsAt(radius, seed)
    const made = `${clearing.share},${clearing.from},${clearing.mist},${strands.share}`
    const stands = radius === this.radius && levels.sharp === this.sharp && made === this.made && worn >= this.worn && worn < this.worn + SPARE && body <= this.body && body > this.body - SPARE
    if (!stands) {
      this.radius = radius
      this.sharp = levels.sharp
      this.made = made
      this.worn = worn
      this.body = body
      this.bars.forEach((_, i) => {
        this.bars[i] = Math.ceil((255 * (worn + BAYER4[i] / COVER)) / body)
      })
      this.isLarge = radius >= LARGE_FROM_PX
      this.cells.count = 0
      this.large.clear()
    }
    if (this.isLarge) {
      this.bakes += this.large.show(frame, { level: levels.sharp, pose, radius, seed, clearing, strands, bars: this.bars }) ? 1 : 0
    } else if (!stands) {
      this.bakes++
      this.bake(levels.coarse, levels.sharp, levels.mix, pose, radius, clearing, strands)
    }
  }

  /* Called once a frame, drawn or not: now and then it gives back the room it has not needed since the last time, and all of it if it was not drawn. */
  tidy(time: number): void {
    if (time - this.tidiedAt < TIDY_S && time >= this.tidiedAt) {
      return
    }
    this.tidiedAt = time
    if (!this.laid) {
      this.cells.count = 0
      this.large.clear()
      this.radius = 0
    }
    this.laid = false
    this.cells.trim()
    this.large.trim()
  }

  private bake(coarse: PaintingLevel, sharp: PaintingLevel, mix: number, pose: DeathPose, radius: number, clearing: Clearing, strands: Strands): void {
    const reach = Math.ceil(radius * SHEET_REACH)
    const { cells, bars } = this
    cells.reserve((2 * reach + 1) ** 2)
    const { dx: xs, dy: ys, value: values, hue } = cells
    const scale = sharp.size / (PAINTING_SPAN * radius)
    const mid = sharp.size / 2 - 0.5
    const toCoarse = coarse.size / sharp.size
    const midCoarse = coarse.size / 2 - 0.5
    const stepX = pose.mirror * pose.cos * scale
    const stepY = -pose.mirror * pose.sin * scale
    const stranded = strands.share > 0
    const least = stranded ? bars[0] / FINE_GAIN.most : bars[0]
    const clears = clearing.share > 0 ? clearing.to * clearing.to : 0
    let n = 0
    for (let dy = -reach; dy <= reach; dy++) {
      const to = Math.floor(Math.sqrt(reach * reach - dy * dy))
      const from = -to
      let u = dy * pose.sin * scale + from * stepX
      let v = dy * pose.cos * scale + from * stepY
      if (stranded) {
        strandRow(row, strands.octaves, strands.share, from, dy, to - from + 1)
      }
      for (let dx = from; dx <= to; dx++, u += stepX, v += stepY) {
        let value = sample(sharp.texels, sharp.size, u + mid, v + mid)
        if (mix < 1) {
          value = sample(coarse.texels, coarse.size, u * toCoarse + midCoarse, v * toCoarse + midCoarse) * (1 - mix) + value * mix
        }
        if (value < least) {
          continue
        }
        const far = dx * dx + dy * dy
        if (far < clears) {
          value *= openedAt(clearing, Math.sqrt(far))
        }
        if (stranded) {
          value *= row[dx - from] * THREAD_UNIT
          value = value > PRESS_FROM ? value + (pressed(value) - value) * strands.share : value
        }
        value = Math.min(255, Math.round(value))
        if (value < bars[(dy & 3) * 4 + (dx & 3)]) {
          continue
        }
        xs[n] = dx
        ys[n] = dy
        values[n] = value
        hue[n] = hueAt(sharp.texels, sharp.size, u + mid, v + mid)
        n++
      }
    }
    cells.count = n
  }

  lay(fb: Framebuffer, cx: number, cy: number, look: SheetLook): void {
    this.laid = true
    const { worn, under } = look
    const strength = look.body * BYTE
    if (look.tone <= 0 || worn >= look.body) {
      return
    }
    const { pixels, emissive, width, height } = fb
    const { dx, dy, value: values, hue, count } = this.cells
    const tone = look.tone * TONES * (1 - COOLING * look.cool) * BYTE
    const glows = EMIT * look.glow * look.tone * BYTE * BYTE
    if (this.isLarge) {
      this.large.lay(fb, cx, cy, look, strength, tone, glows)
      return
    }
    const faintest = (worn + BAYER4[0] / COVER) / strength
    for (let i = 0; i < count; i++) {
      const value = values[i]
      if (value < faintest) {
        continue
      }
      const grid = BAYER4[(dy[i] & 3) * 4 + (dx[i] & 3)]
      if ((value * strength - worn) * COVER < grid) {
        continue
      }
      const x = cx + dx[i]
      const y = cy + dy[i]
      if (x < 0 || y < 0 || x >= width || y >= height) {
        continue
      }
      const at = y * width + x
      if (under > grid && pixels[at] !== C.void) {
        continue
      }
      const ramp = look.colours.ramps[hue[i]]
      const t = Math.min(ramp.length - 1.001, Math.max(0, value * tone - TONE_DROP))
      const step = Math.floor(t)
      const colour = ramp[t - step > grid ? step + 1 : step]
      pixels[at] = colour
      const glow = glows * value
      emissive[at * 3] += glow * PALETTE_RGB[colour * 3]
      emissive[at * 3 + 1] += glow * PALETTE_RGB[colour * 3 + 1]
      emissive[at * 3 + 2] += glow * PALETTE_RGB[colour * 3 + 2]
    }
  }
}
