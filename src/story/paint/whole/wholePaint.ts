import { clamp, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Flight } from '../../flight/flight'
import { MARKS } from '../../grow/grow.constants'
import { rowsAt } from '../../hints/keycap'
import { Letters } from '../../scan/letters'
import type { World } from '../../system/storySystem'
import type { Lens } from '../../view/lens'
import { signAt } from '../../view/whole'
import { FAR_INK } from '../space'
import { Wake } from './wake'
import { HERS, HULL, LOOK, POST } from './whole.constants'

/* What she knows to be on a world. */
export interface Known {
  readonly ship: World | null
  readonly cleft: World | null
}

const DARK: RGB = [6, 8, 16]

function ring(s: Screen, x: number, y: number, r: number, c: RGB, a: number): void {
  const n = Math.max(8, Math.ceil(r * TAU))
  for (let k = 0; k < n; k++) {
    const i = Math.round(x + Math.cos((k / n) * TAU) * r)
    const j = Math.round(y + Math.sin((k / n) * TAU) * r)
    if (i >= 0 && j >= 0 && i < s.w && j < s.h) {
      s.ink(i, j, c, a)
    }
  }
}

/* What the view of the whole system has more than hers: the rounds of the worlds, signs of what she has found, the name of the world one points at, and herself so that she is seen at a glance. */
export class WholePaint {
  private readonly letters = new Letters()

  readonly wake: Wake

  constructor(private readonly flight: Flight) {
    this.wake = new Wake(flight)
  }

  /* How much of all this is there; the star map takes it away again. */
  private get share(): number {
    const { lens, camera } = this.flight
    return smooth(LOOK.from, 1, lens.all) * smooth(0.25, 0.9, camera.far)
  }

  /* Under the worlds: the way each planet goes round the sun, a little lighter behind it. */
  rounds(s: Screen): void {
    const { lens, system } = this.flight
    const a = this.share
    if (a <= 0) {
      return
    }
    const x = lens.x(0)
    const y = lens.y(0)
    for (const w of system.worlds) {
      if (w.parent === null) {
        this.round(s, w, x, y, w.orbit * lens.z, a)
      }
    }
  }

  private round(s: Screen, w: World, x: number, y: number, r: number, a: number): void {
    const from = Math.atan2(w.y, w.x)
    const way = Math.sign(w.x * w.vy - w.y * w.vx) || 1
    const n = Math.ceil(r * TAU)
    for (let k = 0; k < n; k++) {
      const t = from - (way * k * TAU) / n
      const i = Math.round(x + Math.cos(t) * r)
      const j = Math.round(y + Math.sin(t) * r)
      const off = Math.max(-i, -j, i - s.w + 1, j - s.h + 1)
      if (off > 0) {
        /* A step is no longer than a cell: from so far outside, the next ones cannot be in the picture either. */
        k += Math.max(0, off - 2)
      } else {
        s.ink(i, j, LOOK.round, a * (LOOK.faint + LOOK.behind * Math.max(0, 1 - k / n / LOOK.fades)))
      }
    }
  }

  /* Over the worlds: what she has found on them. */
  signs(s: Screen, { ship, cleft }: Known): void {
    const { lens, system } = this.flight
    const a = this.share
    if (a <= 0) {
      return
    }
    for (const k of system.anchors) {
      if (k.world !== null && k.known) {
        const { x, y } = signAt(k, lens)
        const [i, j] = [Math.round(x) - 4, Math.round(y) - 3]
        rowsAt(s, POST.rows, i + 1, j + 1, DARK, a * 0.8)
        rowsAt(s, POST.rows, i, j, POST.c, a)
        rowsAt(s, POST.lamp, i, j, POST.light, a)
      }
    }
    if (ship !== null) {
      const at = beside(lens, ship, 1)
      rowsAt(s, HULL.rows, at.x - 2, at.y - 3, DARK, a * 0.8)
      rowsAt(s, HULL.rows, at.x - 3, at.y - 4, HULL.c, a)
      rowsAt(s, HULL.rust, at.x - 3, at.y - 4, HULL.old, a)
    }
    if (cleft !== null) {
      const { rows, c } = MARKS.hoops
      const at = beside(lens, cleft, -1)
      rowsAt(s, rows, at.x - 2, at.y - 1, DARK, a * 0.8)
      rowsAt(s, rows, at.x - 3, at.y - 2, c, a)
    }
  }

  /* The ring about her, and before her nose which way she goes. */
  her(s: Screen, x: number, y: number, heading: number): void {
    const a = this.share
    if (a <= 0) {
      return
    }
    this.wake.paint(s, x, y, a)
    s.glow(x, y, HERS.glow, HERS.c, 0.3 * a, 6)
    ring(s, x, y, HERS.r, HERS.c, 0.8 * a)
    const c = Math.cos(heading)
    const n = Math.sin(heading)
    for (let k = 0; k <= HERS.tip; k++) {
      for (let side = -k; side <= k; side++) {
        const along = HERS.r + 2 + HERS.tip - k
        s.ink(Math.round(x + c * along - n * side * 0.8), Math.round(y + n * along + c * side * 0.8), HERS.c, a)
      }
    }
  }

  /* The world one points at has a ring and tells its name; the one she is on the way to has the ring. */
  pointed(s: Screen, on: World | null): void {
    const { lens, pilot, system } = this.flight
    const a = this.share
    const to = pilot.goal?.world ?? null
    if (a <= 0) {
      return
    }
    if (to !== null && to !== on) {
      ring(s, lens.wx(to), lens.wy(to), lens.wr(to) + LOOK.apart, HERS.c, 0.5 * a)
    }
    if (on === null) {
      return
    }
    const [x, y, r] = [lens.wx(on), lens.wy(on), lens.wr(on) + LOOK.apart]
    ring(s, x, y, r, to === on ? HERS.c : FAR_INK[on.cls], 0.95 * a)
    const { spec } = system.facts.planets[on.planet]
    const name = on.moon < 0 ? spec.name : (spec.moons[on.moon]?.name ?? '')
    const wide = this.letters.wide(name)
    const under = y + r + LOOK.name.high < s.h - LOOK.name.sill
    this.letters.paint(s, name, Math.round(clamp(x - wide / 2, 4, s.w - wide - 4)), Math.round(under ? y + r + 4 : y - r - LOOK.name.high), LOOK.name.c)
  }
}

/* To the upper right of a world's disc, or to its upper left. */
function beside(l: Lens, w: World, side: 1 | -1): { x: number; y: number } {
  const r = l.wr(w) + LOOK.sign
  return { x: Math.round(l.wx(w) + side * r * 0.8), y: Math.round(l.wy(w) - r * 0.7) }
}
