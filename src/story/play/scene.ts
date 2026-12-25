import type { Screen } from '../base/screen'
import type { Tells } from '../hints/cue'

/* One thing the page shows and lets one play: the opening, the flight, a landing. The loop runs one at a time, and only the one that runs reads the keys. */
export interface Scene extends Tells {
  /* `dt` seconds have passed; `nowS` is the page's clock. */
  step(dt: number, nowS: number): void
  paint(s: Screen, nowS: number): void
  /* The picture has another size now. */
  fit?(s: Screen): void
}
