import type { Screen } from '../base/screen'
import type { Scene } from '../play/scene'

const BLACK = 0xff000000

/* A kept universe wakes: the menu's last picture stands before this one until the first frame is there. */
export class Waking implements Scene {
  /* The page may ask for more steps than one before a picture: it goes on once in each. */
  private shown = true

  constructor(private readonly go: () => void) {}

  step(): void {
    if (this.shown) {
      this.shown = false
      this.go()
    }
  }

  paint(s: Screen): void {
    this.shown = true
    s.px32.fill(BLACK)
  }
}
