import type { Screen } from '../base/screen'
import type { Scene } from '../play/scene'

const BLACK = 0xff000000

/* A kept universe wakes: the menu's last picture stands before this one until the first frame is there. */
export class Waking implements Scene {
  constructor(private readonly go: () => void) {}

  step(): void {
    this.go()
  }

  paint(s: Screen): void {
    s.px32.fill(BLACK)
  }
}
