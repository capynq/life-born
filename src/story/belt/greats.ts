import type { RGB } from '../base/math'
import type { Screen } from '../base/screen'
import type { Lens } from '../view/lens'
import { HUES, MASTERS, ORE, OWN } from './belt.constants'
import type { Great, Lode } from './family'
import { coverOf, layLode, lie, scoopLode } from './look/lode'
import { takeSlab, type Patch } from './look/slab'
import { gleam, inksOf, paintRelief } from './look/paintRelief'
import { Relief } from './look/relief'

/* The great rocks as they are seen: each held small, and the one she is near in every cell of its own ground. */
export class Greats {
  private readonly smalls: Map<Great, Relief>
  private readonly inksBy: Uint32Array[]
  private fine: { g: Great; m: Relief } | null = null
  private making: Generator<void>
  /* What was there before a lump left its bowl. */
  private readonly covers = new WeakMap<Relief, Map<Lode, Int8Array>>()

  constructor(private readonly family: readonly Great[], star: RGB) {
    this.inksBy = HUES.map((hue) => inksOf(hue, star))
    this.smalls = new Map(family.map((g) => [g, this.master(g, MASTERS.far)]))
    this.making = this.all()
  }

  private master(g: Great, scale: number): Relief {
    return new Relief(g.line, scale, g.lodes.map((l) => l.vein))
  }

  private *made(g: Great, m: Relief): Generator<void> {
    yield* m.making()
    if (g.slab?.gone === true) {
      takeSlab(m, g.slab)
    }
    for (const l of g.lodes) {
      this.lay(g, m, l)
    }
  }

  private *all(): Generator<void> {
    for (const [g, m] of this.smalls) {
      yield* this.made(g, m)
    }
  }

  private lay(g: Great, m: Relief, l: Lode): void {
    if (l.buried) {
      return
    }
    const covers = this.covers.get(m) ?? new Map<Lode, Int8Array>()
    this.covers.set(m, covers)
    if (l.there) {
      lie(m, l, covers.get(l) ?? new Int8Array())
      layLode(m, l)
    } else {
      covers.set(l, coverOf(m, l))
      scoopLode(m, l, (x) => g.line.top(x))
    }
  }

  hue(g: Great): RGB {
    return HUES[g.hue % HUES.length]
  }

  inks(g: Great): Uint32Array {
    return this.inksBy[g.hue % HUES.length]
  }

  /* So much of it is made as there is time for; the one she is near first, once all are there from afar. */
  make(by: Great, near: boolean, ms: number): void {
    const from = performance.now()
    while (performance.now() - from < ms) {
      if (this.making.next().done !== true) {
        continue
      }
      if (!near || this.fine?.g === by) {
        return
      }
      this.fine = { g: by, m: this.master(by, 1) }
      this.making = this.made(by, this.fine.m)
    }
  }

  small(g: Great): Relief {
    return this.smalls.get(g) as Relief
  }

  relief(g: Great): Relief {
    const { fine } = this
    return fine !== null && fine.g === g && fine.m.ready ? fine.m : this.small(g)
  }

  /* Its slab has left the ground, and here it is. */
  bared(g: Great): Patch | null {
    const { slab } = g
    let out: Patch | null = null
    for (const m of [this.smalls.get(g), this.fine?.g === g ? this.fine.m : undefined]) {
      if (m?.ready === true && slab !== null) {
        out = takeSlab(m, slab)
        for (const l of g.lodes.filter((k) => k.x >= slab.x0 && k.x <= slab.x1)) {
          this.lay(g, m, l)
        }
      }
    }
    return out
  }

  /* A lump has left the ground, or is in it again. */
  turned(g: Great, l: Lode): void {
    for (const m of [this.smalls.get(g), this.fine?.g === g ? this.fine.m : undefined]) {
      if (m?.ready === true) {
        this.lay(g, m, l)
      }
    }
  }

  paint(s: Screen, lens: Lens): void {
    const size = lens.z / OWN
    for (const g of this.family) {
      const x = lens.x(g.x)
      const y = lens.y(g.y)
      const r = g.wide * lens.z * 1.1
      if (x + r < 0 || y + r < 0 || x - r > s.w || y - r > s.h) {
        continue
      }
      const m = size > MASTERS.fine ? this.relief(g) : this.small(g)
      if (!m.ready) {
        continue
      }
      const star = Math.atan2(-g.y, -g.x)
      paintRelief(s, m, { x, y, turn: g.turn, size, star }, this.inks(g))
      this.glints(s, g, x, y, size, star)
    }
  }

  private glints(s: Screen, g: Great, x: number, y: number, size: number, star: number): void {
    const [c, n] = [Math.cos(g.turn), Math.sin(g.turn)]
    for (const l of g.lodes) {
      const a = l.there && !l.buried ? gleam(star, g.turn - Math.PI / 2 + l.x / 400) : 0
      if (a > 0.02) {
        const [gx, gy] = [x + (l.x * c - l.y * n) * size, y + (l.x * n + l.y * c) * size]
        s.glow(gx, gy, 5 + 20 * size, ORE.glow, 0.9 * a, 5)
        s.ink(gx, gy, ORE.light, a)
      }
    }
  }
}
