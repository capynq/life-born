import type { Painting } from '../../src/render/deathPaintings'
import { DeathPaintings } from '../../src/render/deathPaintings'
import type { DeathShape } from '../../src/render/deathShape'

/* Paintings that are there as soon as they are asked for. */
export class ReadyPaintings extends DeathPaintings {
  override of(shape: DeathShape, painting: number): Painting | null {
    let made = super.of(shape, painting)
    for (let k = 0; made === null && k < 200; k++) {
      super.pump(Infinity)
      made = super.of(shape, painting)
    }
    return made
  }
}
