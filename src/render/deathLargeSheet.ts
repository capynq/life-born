import { LAMP_STEP, PackedCells, PLACE_BIAS, SheetCells, type Clearing, type SheetWindow } from './deathCells'
import { WIDE_FROM_PX } from './deathDetail.constants'
import { bakeLarge } from './deathLarge'
import { COVER, HUES, SHEET_REACH, TONE_DROP } from './deathPaint.constants'
import type { PaintingLevel } from './deathPaintings'
import { aligned, covers, isEmpty, shared, stepRegion } from './deathRegion'
import type { DeathPose } from './deathShape'
import type { SheetLook } from './deathSheet'
import type { Strands } from './deathStrands'
import { bakeWide } from './deathWide'
import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { C, PALETTE_RGB } from './palette'

const UNSEEN = 255

/* All that decides a large cloud's pixels but where the view is. */
export interface LargeMake {
  level: PaintingLevel
  pose: DeathPose
  radius: number
  seed: number
  clearing: Clearing
  strands: Strands
  bars: Int32Array
}

/* The part of a large cloud near the view. While the zoom holds, a pan only adds a strip to it on the side the view moves to. */
export class LargeSheet {
  private readonly cells = new PackedCells()
  /* Its light, one lamp for sixteen pixels. */
  private readonly lamps = new SheetCells()
  private region: SheetWindow | null = null
  private shades = new Uint8Array(0)
  private shaded = ''

  get size(): number {
    return this.cells.count
  }

  get room(): number {
    return this.cells.room + this.lamps.room
  }

  clear(): void {
    this.cells.count = 0
    this.lamps.count = 0
    this.region = null
  }

  trim(): void {
    this.cells.trim()
    this.lamps.trim()
  }

  /* Sees to it that all of the cloud in `view` is made; true if anything had to be. */
  show(view: SheetWindow, make: LargeMake): boolean {
    const reach = Math.ceil(make.radius * SHEET_REACH)
    const whole = aligned({ x0: -reach, y0: -reach, x1: reach, y1: reach })
    const wanted = shared(aligned(view), whole)
    if (isEmpty(wanted) || covers(this.region, wanted)) {
      return false
    }
    const far = Math.max(Math.abs(wanted.x0 - this.cells.x0), Math.abs(wanted.y0 - this.cells.y0)) > PLACE_BIAS / 2
    const step = stepRegion(far ? null : this.region, wanted, whole)
    if (step.keep === null) {
      this.clear()
      this.cells.open(step.region.x0, step.region.y0)
    } else if (step.keep !== this.region) {
      this.cells.cut(step.keep)
      this.lamps.cut(step.keep)
    }
    for (const strip of step.strips) {
      const { level, pose, radius, seed, clearing, strands, bars } = make
      if (radius < WIDE_FROM_PX) {
        bakeLarge(this.cells, this.lamps, level, pose, radius, strip, clearing, strands, bars)
      } else {
        bakeWide(this.cells, this.lamps, level, pose, radius, seed, strip, clearing, bars)
      }
    }
    this.region = step.region
    return true
  }

  /* The same rules as a small sheet's for many thousand cells, worked out once for every colour, strength and place of the dither. */
  lay(fb: Framebuffer, cx: number, cy: number, look: SheetLook, strength: number, tone: number, glows: number): void {
    const shades = this.shadesOf(look, strength, tone)
    const { pixels, width, height } = fb
    const { at, key, count } = this.cells
    const { under } = look
    const left = cx + this.cells.x0 - PLACE_BIAS
    const top = cy + this.cells.y0 - PLACE_BIAS
    for (let i = 0; i < count; i++) {
      const place = at[i]
      const x = (place & 0xffff) + left
      const y = (place >>> 16) + top
      const colour = shades[key[i]]
      if (x >>> 0 >= width || y >>> 0 >= height || colour === UNSEEN) {
        continue
      }
      const to = y * width + x
      if (pixels[to] === C.void || under <= BAYER4[key[i] & 15]) {
        pixels[to] = colour
      }
    }
    this.light(fb, cx, cy, look, strength, tone, glows)
  }

  private shadesOf({ worn, colours }: SheetLook, strength: number, tone: number): Uint8Array {
    const key = `${colours.id},${worn},${strength},${tone}`
    if (key === this.shaded) {
      return this.shades
    }
    this.shaded = key
    if (this.shades.length === 0) {
      this.shades = new Uint8Array(HUES << 12)
    }
    for (let hue = 0; hue < HUES; hue++) {
      const ramp = colours.ramps[hue]
      for (let value = 0; value < 256; value++) {
        const t = Math.min(ramp.length - 1.001, Math.max(0, value * tone - TONE_DROP))
        const step = Math.floor(t)
        const cover = (value * strength - worn) * COVER
        for (let place = 0; place < BAYER4.length; place++) {
          const grid = BAYER4[place]
          this.shades[(hue << 12) | (value << 4) | place] = cover < grid ? UNSEEN : ramp[t - step > grid ? step + 1 : step]
        }
      }
    }
    return this.shades
  }

  /* What its pixels would have given off, sixteen at a time: the bloom only ever reads the mean of such a block. */
  private light(fb: Framebuffer, cx: number, cy: number, look: SheetLook, strength: number, tone: number, glows: number): void {
    const { dx, dy, value: values, hue, count } = this.lamps
    for (let i = 0; i < count; i++) {
      const value = values[i]
      const covered = Math.min(1, (value * strength - look.worn) * COVER)
      const x = cx + dx[i]
      const y = cy + dy[i]
      if (covered <= 0 || x < 0 || y < 0 || x >= fb.width || y >= fb.height) {
        continue
      }
      const ramp = look.colours.ramps[hue[i]]
      const colour = ramp[Math.round(Math.min(ramp.length - 1, Math.max(0, value * tone - TONE_DROP)))]
      const at = (y * fb.width + x) * 3
      const glow = LAMP_STEP * LAMP_STEP * covered * glows * value
      fb.emissive[at] += glow * PALETTE_RGB[colour * 3]
      fb.emissive[at + 1] += glow * PALETTE_RGB[colour * 3 + 1]
      fb.emissive[at + 2] += glow * PALETTE_RGB[colour * 3 + 2]
    }
  }
}
