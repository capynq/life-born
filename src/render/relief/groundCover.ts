import { FIELD_ROWS, WOOD_FROM } from './groundCover.constants'
import { COVER_STEPS, FEATURE, FIELD_KINDS, unit } from './groundGrid'

/* The feature of open ground: how thick what lives on it grows there, by the ground's own fine noise, and which kind of field it is. What of it shows is up to the map (matTable.ts): a wood shows the first, farmland the second, bare ground neither. */
export function coverAt(noise: number, field: number): number {
  const step = noise < WOOD_FROM[0] ? 0 : noise < WOOD_FROM[1] ? 1 : noise < WOOD_FROM[2] ? 2 : 3
  return FEATURE.cover + step * FIELD_KINDS + field
}

/* The features a cover of this thickness, or a field of this kind, can stand as. */
export function coverFeatures(step: number): number[] {
  return Array.from({ length: FIELD_KINDS }, (_, field) => FEATURE.cover + step * FIELD_KINDS + field)
}

export function fieldFeatures(field: number): number[] {
  return Array.from({ length: COVER_STEPS }, (_, step) => FEATURE.cover + step * FIELD_KINDS + field)
}

/* One row of the patchwork of fields: strips along the parallels, each cut into plots of about the same width at every latitude, begun at a place of its own so the edges do not line up. */
export class FieldRow {
  private strip = -1
  private plots = 1
  private from = 0
  private width = 1

  constructor(private readonly seed: number) {}

  enter(share: number, lat: number, width: number): void {
    const strip = Math.floor(share * FIELD_ROWS)
    this.width = width
    if (strip !== this.strip) {
      this.strip = strip
      this.plots = Math.max(1, Math.round(FIELD_ROWS * (0.8 + 0.6 * unit(this.seed, strip)) * Math.cos(lat)))
      this.from = unit(this.seed ^ 0x5f1d, strip)
    }
  }

  kindAt(col: number): number {
    const plot = Math.floor((col / this.width + this.from) * this.plots) % this.plots
    const h = Math.imul((this.strip * 8191 + plot + 1) ^ this.seed, 0x9e3779b1)
    return ((h ^ (h >>> 15)) >>> 0) % FIELD_KINDS
  }
}
