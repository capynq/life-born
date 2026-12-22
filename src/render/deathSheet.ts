import { FINE_FROM_PX, PAINTING_SPAN } from './death.constants'
import { COOLING, COVER, EMIT, FAINTEST, FIRST_ROOM, RAMPS, SHEET_REACH, TONE_DROP, TONES, WEAR, WEAR_POWER } from './deathPaint.constants'
import type { Painting, PaintingLevel } from './deathPaintings'
import type { DeathPose } from './deathShape'
import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { C, PALETTE_RGB } from './palette'

const BYTE = 1 / 255

/* How a sheet is laid down: `tone` its brightness, `body` how much thicker its gas lies than painted, `worn` the strength below which it is gone, `glow` its share of light, and `under` how far it keeps off every pixel something else has drawn. */
export interface SheetLook {
  tone: number
  body: number
  worn: number
  cool: number
  glow: number
  under: number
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

/* One cloud's painting at one radius: its strength and hue on each art pixel round the centre. A settled cloud's sheet stays good for as long as the zoom holds, so standing costs only the laying. The dither is fixed to the cloud, not the screen, so it moves whole with its star. */
export class DeathSheet {
  private dx = new Int16Array(FIRST_ROOM)
  private dy = new Int16Array(FIRST_ROOM)
  private value = new Uint8Array(FIRST_ROOM)
  private hue = new Uint8Array(FIRST_ROOM)
  private count = 0
  private radius = 0
  private sharp: PaintingLevel | null = null
  bakes = 0

  get size(): number {
    return this.count
  }

  fit(painting: Painting, fine: PaintingLevel | null, pose: DeathPose, radius: number): void {
    const levels = levelsFor(painting, fine, radius)
    if (radius === this.radius && levels.sharp === this.sharp) {
      return
    }
    this.radius = radius
    this.sharp = levels.sharp
    this.bakes++
    this.bake(levels.coarse, levels.sharp, levels.mix, pose, radius)
  }

  private bake(coarse: PaintingLevel, sharp: PaintingLevel, mix: number, pose: DeathPose, radius: number): void {
    const reach = Math.ceil(radius * SHEET_REACH)
    this.room((2 * reach + 1) * (2 * reach + 1))
    const scale = sharp.size / (PAINTING_SPAN * radius)
    const mid = sharp.size / 2 - 0.5
    const toCoarse = coarse.size / sharp.size
    const midCoarse = coarse.size / 2 - 0.5
    const stepX = pose.mirror * pose.cos * scale
    const stepY = -pose.mirror * pose.sin * scale
    const faintest = 255 * (FAINTEST + BAYER4[0] / COVER)
    let n = 0
    for (let dy = -reach; dy <= reach; dy++) {
      const half = Math.floor(Math.sqrt(reach * reach - dy * dy))
      let u = dy * pose.sin * scale - half * stepX
      let v = dy * pose.cos * scale - half * stepY
      for (let dx = -half; dx <= half; dx++, u += stepX, v += stepY) {
        let value = sample(sharp.texels, sharp.size, u + mid, v + mid)
        if (mix < 1) {
          value = sample(coarse.texels, coarse.size, u * toCoarse + midCoarse, v * toCoarse + midCoarse) * (1 - mix) + value * mix
        }
        if (value < faintest) {
          continue
        }
        this.dx[n] = dx
        this.dy[n] = dy
        this.value[n] = Math.round(value)
        this.hue[n] = hueAt(sharp.texels, sharp.size, u + mid, v + mid)
        n++
      }
    }
    this.count = n
  }

  private room(n: number): void {
    if (this.dx.length >= n) {
      return
    }
    this.dx = new Int16Array(n)
    this.dy = new Int16Array(n)
    this.value = new Uint8Array(n)
    this.hue = new Uint8Array(n)
  }

  lay(fb: Framebuffer, cx: number, cy: number, look: SheetLook): void {
    const { worn, under } = look
    const strength = look.body * BYTE
    if (look.tone <= 0 || worn >= look.body) {
      return
    }
    const { pixels, emissive, width, height } = fb
    const { dx, dy, value: values, hue } = this
    const tone = look.tone * TONES * (1 - COOLING * look.cool) * BYTE
    const glows = EMIT * look.glow * look.tone * BYTE * BYTE
    const faintest = (worn + BAYER4[0] / COVER) / strength
    for (let i = 0; i < this.count; i++) {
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
      const ramp = RAMPS[hue[i]]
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
