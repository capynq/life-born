import { Screen } from './screen'

const RED_BLUE = 0xff00ff
const GREEN = 0x00ff00

/* One picture goes over into the next in its place, where nothing may move. */
export class Dissolve {
  private readonly was = new Screen()

  take(s: Screen): void {
    this.was.size(s.w, s.h, false)
    this.was.px32.set(s.px32)
  }

  /* Lays the old picture over the new one, `a` 1 to 0. One of another size is let go. */
  over(s: Screen, a: number): void {
    const f = Math.round(a * 256)
    if (f <= 0 || this.was.w !== s.w || this.was.h !== s.h) {
      return
    }
    const from = this.was.px32
    const to = s.px32
    for (let k = 0; k < to.length; k++) {
      const p = to[k]
      const q = from[k]
      const redBlue = (((p & RED_BLUE) * (256 - f) + (q & RED_BLUE) * f) >>> 8) & RED_BLUE
      const green = (((p & GREEN) * (256 - f) + (q & GREEN) * f) >>> 8) & GREEN
      to[k] = 0xff000000 | redBlue | green
    }
  }
}
