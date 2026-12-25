import type { Part } from '../flight/needs'

/* Where one seam was closed, on which part of her, and on which plate. */
export interface Knob {
  part: Part
  shape: number
  /* Along the seam, 0 to 1. */
  at: number
}

/* So many stay on one part: a third plate covers the first. */
const PER_PART = 2

/* Every seam ends in a knob, and that stays on her hull. They are kept with the pilot: she looks the same under every star. */
export class Knobs {
  private all: Knob[] = []

  get list(): readonly Knob[] {
    return this.all
  }

  add(k: Knob): void {
    const older = this.all.filter((q) => q.part === k.part)
    const covered = older.length >= PER_PART ? older[0] : null
    this.all = [...this.all.filter((q) => q !== covered), { ...k }]
  }

  restore(all: readonly Knob[]): void {
    this.all = all.map((k) => ({ ...k }))
  }
}
