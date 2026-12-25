import { MAP_H, MAP_W, TONE_UNITS, type StarKind } from './closeStar.constants'
import { StarField } from './starField'
import { paintSpot, spotsOfLook, type Spot } from './starSpots'
import { SMALL_SHIFT } from './touching.constants'

/* What a face is painted from: a map of tones and one of spots, `shift` halvings smaller than the close-up's. */
export interface SkinSheet {
  points: Int16Array
  marks: Uint8Array
  shift: number
}

const TAU = 2 * Math.PI
const WIDE = MAP_W >> SMALL_SHIFT
export const TALL = MAP_H >> SMALL_SHIFT

/* One star's skin, small: the same pattern and spots as its close-up, a few lines a frame. */
export class SmallSkin implements SkinSheet {
  readonly points = new Int16Array(WIDE * TALL)
  readonly marks = new Uint8Array(WIDE * TALL)
  readonly shift = SMALL_SHIFT
  private readonly field: StarField
  private readonly spots: Spot[]
  private line = 0

  constructor(kind: StarKind, seed: number, spots: number) {
    this.field = new StarField(kind, seed)
    this.spots = spotsOfLook({ kind, seed, spots })
  }

  get whole(): boolean {
    return this.line >= TALL && this.spots.length === 0
  }

  bake(lines: number): void {
    const { field, points } = this
    const spot = this.spots.pop()
    if (spot !== undefined) {
      paintSpot(this.marks, spot, WIDE, TALL)
    }
    for (const to = Math.min(TALL, this.line + lines); this.line < to; this.line++) {
      const lat = ((this.line + 0.5) / TALL - 0.5) * Math.PI
      const across = Math.cos(lat)
      for (let x = 0; x < WIDE; x++) {
        const lon = ((x + 0.5) / WIDE) * TAU
        field.at(across * Math.cos(lon), Math.sin(lat), across * Math.sin(lon))
        points[this.line * WIDE + x] = (Math.max(-127, Math.min(127, Math.round(field.tone * TONE_UNITS))) << 8) | field.phase
      }
    }
  }
}
