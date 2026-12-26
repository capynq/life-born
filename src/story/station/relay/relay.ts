import { clamp, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { shine } from '../look/lights'
import type { Calls } from '../plans/plan'
import type { StationKept } from '../kept'
import { laySprite, spriteOf } from '../view/sprites'
import type { Laid } from '../view/sheets'
import { GLASS, GLINT, RINGS, ROOM_LAMP, ROW, WAKES } from './relay.constants'

/* A star near this one, as the glass shows it: the way to it in shares of the farthest one. */
export interface Nearby { x: number; y: number; ink: RGB; lived: boolean }

interface Eyes { t: number; calm: boolean }

/* A relay that is mute until the tip of its rod is back: then it calls, its room is lit, and the stars round about stand in its glass. */
export class Relay {
  /* Seconds since it woke; one that spoke already when she came has long been awake. */
  private awakeS: number
  private stars: readonly Nearby[] | null = null

  constructor(private readonly calls: Calls, private readonly kept: StationKept, private readonly around: () => readonly Nearby[]) {
    this.awakeS = this.awake ? 1e3 : 0
  }

  get awake(): boolean {
    return this.kept.got.includes('tip')
  }

  step(dt: number): void {
    this.awakeS += this.awake ? dt : 0
  }

  /* The place on the rod is empty. */
  get wants(): Calls['socket'] | null {
    return this.awake ? null : this.calls.socket
  }

  /* All of it that shines outside; X, Y is where its middle stands, `g` how large it is, `a` how much of it one sees. */
  paint(s: Screen, X: number, Y: number, g: number, a: number, by: Eyes): void {
    const { x, y } = this.calls.socket
    const [px, py] = [X + x * g, Y + y * g]
    if (!this.awake) {
      return
    }
    if (g >= 1) {
      laySprite(s, spriteOf('tip', 0), Math.floor(px), Math.floor(py))
      this.row(s, X, Y)
    }
    const f = clamp(this.awakeS / WAKES.overS)
    s.glow(px + 6 * g, py, 5 + 16 * g, GLINT.c, a * f * 0.75, 5)
    s.ink(px + 6 * g, py, GLASS.home, a * f)
    this.rings(s, px + 6 * g, py, g, a, by)
  }

  /* Before it is set on, its place shines as the tip does. */
  glint(s: Screen, x: number, y: number, { t, calm }: Eyes): void {
    const f = calm ? 0.6 : 0.5 - 0.5 * Math.cos((t / GLINT.lastsS) * TAU)
    s.glow(x, y, GLINT.r, GLINT.c, GLINT.least + (GLINT.most - GLINT.least) * f, 5)
  }

  private row(s: Screen, X: number, Y: number): void {
    const { x0, y0, x1, y1 } = this.calls.rod
    ROW.forEach((k, n) => {
      const f = clamp(this.awakeS / WAKES.overS * 2 - n * 0.2)
      const [x, y] = [X + x0 + (x1 - x0) * k, Y + y0 + (y1 - y0) * k - 2]
      s.ink(x, y, GLINT.c, f)
      s.glow(x, y, 8, GLINT.c, 0.4 * f, 4)
    })
  }

  private rings(s: Screen, x: number, y: number, g: number, a: number, { calm }: Eyes): void {
    if (calm) {
      RINGS.still.forEach((f) => ring(s, x, y, f, g, a))
      return
    }
    for (let from = this.awakeS % RINGS.everyS; from < Math.min(RINGS.lastsS, this.awakeS); from += RINGS.everyS) {
      ring(s, x, y, from / RINGS.lastsS, g, a)
    }
  }

  /* What it lights within. */
  within(s: Screen, X: number, Y: number, open: number, sheets: Laid, { t, calm }: Eyes): void {
    const { glass, lamp } = this.calls
    const f = smooth(0, WAKES.overS, this.awakeS)
    if (f > 0) {
      shine(s, sheets.rooms, X, Y, { ...lamp, ...ROOM_LAMP, a: ROOM_LAMP.a * f * open }, null, sheets.seen)
      s.ink(X + lamp.x, Y + lamp.y, GLASS.home, f * open)
      s.glow(X + lamp.x, Y + lamp.y, 9, ROOM_LAMP.c, 0.8 * f * open, 5)
    }
    this.globe(s, X + glass.x, Y + glass.y, glass.r, f, open, calm ? 0 : t)
  }

  /* The glass, and in it the stars about this one, the nearest first. */
  private globe(s: Screen, X: number, Y: number, r: number, f: number, open: number, t: number): void {
    const { rim, ground, glow, home, lived } = GLASS
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        const d = Math.hypot(i, j) / (r + 0.3)
        if (d <= 1) {
          s.ink(X + i, Y + j, ground, open * 0.86)
          s.ink(X + i, Y + j, rim, open * (0.05 + 0.2 * f + 0.5 * smooth(0.78, 1, d)) * (i + j < 0 ? 0.8 : 0.4))
        }
      }
    }
    s.ink(X - 5, Y - 8, home, open * 0.5)
    s.ink(X - 6, Y - 7, home, open * 0.35)
    if (f === 0) {
      return
    }
    s.glow(X, Y, glow, rim, 0.3 * f * open, 6)
    this.stars ??= this.around()
    const shown = clamp((this.awakeS - 1) / WAKES.starsS) * this.stars.length
    this.stars.slice(0, Math.ceil(shown)).forEach((k, n) => {
      const a = open * clamp(shown - n) * (0.82 + 0.18 * Math.sin(t * 0.8 + n * 2.1))
      const [x, y] = [X + Math.round(k.x * (r - 2)), Y + Math.round(k.y * (r - 2))]
      s.ink(x, y, k.lived ? lived : k.ink, a)
      if (k.lived) {
        s.glow(x, y, 4, lived, 0.8 * a, 4)
      }
    })
    s.ink(X, Y, home, open * f)
    s.glow(X, Y, 4, home, 0.6 * open * f, 4)
  }
}

/* One round of the call, `f` of its way out: single cells, fewer and paler the wider it is. */
function ring(s: Screen, x: number, y: number, f: number, g: number, a: number): void {
  const r = RINGS.r * f * g
  if (r < RINGS.least) {
    return
  }
  const dim = RINGS.a * a * (1 - f) ** 1.5
  const n = Math.ceil(r * 3.2)
  for (let k = 0; k < n; k++) {
    s.ink(x + Math.cos((k / n) * TAU) * r, y + Math.sin((k / n) * TAU) * r, RINGS.c, dim)
  }
}
