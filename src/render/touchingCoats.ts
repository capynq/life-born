import { SKINS_KEPT } from './touching.constants'
import { TouchCoats } from './touchingSkin'

/* The coats of the pairs seen last, by their body's id. */
export class CoatBook {
  private readonly kept = new Map<number, TouchCoats>()

  of(id: number): TouchCoats {
    const coats = this.kept.get(id) ?? new TouchCoats()
    this.kept.delete(id)
    this.kept.set(id, coats)
    if (this.kept.size > SKINS_KEPT) {
      this.kept.delete(this.kept.keys().next().value ?? id)
    }
    return coats
  }
}
