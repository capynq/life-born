import { Screen } from '../base/screen'
import type { Place } from '../hints/cue'
import type { Scene } from '../play/scene'

/* Her worlds are made anew while she stays where she is: her last picture stands until the first new one is there. */
export class Moving implements Scene {
  private readonly still = new Screen()
  private taken = false
  /* The page may ask for more steps than one before a picture: it goes on once in each. */
  private shown = false

  /* `last`: the scene whose picture stands; without one it is what the page shows already. */
  constructor(private readonly last: Scene | null, private readonly go: () => void) {}

  get place(): Place {
    return this.last?.place ?? 'none'
  }

  get gear(): Scene['gear'] {
    return this.last?.gear
  }

  /* The page is another size: she is painted once more. */
  fit(s: Screen): void {
    if (this.taken && (this.still.w !== s.w || this.still.h !== s.h)) {
      this.last?.fit?.(s)
      this.taken = false
    }
  }

  step(): void {
    if (this.shown) {
      this.shown = false
      this.go()
    }
  }

  paint(s: Screen, nowS: number): void {
    this.shown = true
    if (this.taken) {
      s.px32.set(this.still.px32)
      return
    }
    this.last?.paint(s, nowS)
    this.still.size(s.w, s.h, false)
    this.still.px32.set(s.px32)
    this.taken = true
  }
}
