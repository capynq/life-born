import { hash } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import type { Answerer, Blow, Force, Target } from '../../../force/force'
import { FIRE, ORE } from '../../belt.constants'
import type { Great, Lode } from '../../family'
import type { Walker } from '../../../station/walk/walker'
import { standOn } from '../ground'
import type { Spot } from '../../look/lodeLine'
import { rimAt, widest } from '../../look/rim'
import { Cut } from './cut'
import { DARK, FLAME, SEAM } from '../rock.constants'
import type { Torchlight } from './torchlight'

/* The ore in a rock, and how it answers heat: led along its seam, a flame loosens a lump. */
export class Seam implements Answerer {
  private readonly cuts = new Map<Lode, Cut>()
  private t = 0

  /* `freed`: a lump is out, and whether it is whole. */
  constructor(private readonly rock: Great, private readonly walker: Walker, private readonly torch: Torchlight, private readonly freed: (lode: Lode, whole: boolean) => void) {}

  /* Where he stands to work at one: beside it, on his own side. */
  private stand({ x, form }: Lode): Spot {
    return standOn(this.rock, x + (this.walker.body.x < x ? -1 : 1) * (widest(form) + 5))
  }

  aim(force: Force, x: number, y: number): Target | null {
    if (force !== 'heat') {
      return null
    }
    let [best, least]: [Lode | null, number] = [null, SEAM.takes]
    for (const l of this.rock.lodes) {
      const off = Math.hypot(l.x - x, l.y - y) - rimAt(l.form, Math.atan2(y - l.y, x - l.x))
      if (l.there && !l.buried && off < least) {
        least = off
        best = l
      }
    }
    return best === null ? null : this.answer(best, Math.max(0, least))
  }

  /* One lump as something a flame can be put to. */
  answer(lode: Lode, off = 0): Target {
    const { x, y } = this.stand(lode)
    return {
      at: { col: lode.x, row: lode.y }, off, stand: { col: x, row: y },
      near: ({ col, row }) => Math.hypot(col - lode.x, row - lode.y) < SEAM.near || Math.abs(col - x) < SEAM.beside,
      begin: ({ lead }) => this.cutOf(lode).begin(lead?.mouse === true ? lead : { x: x, y: y - 8 }),
      hit: (blow, dt) => this.burn(lode, blow, dt),
      either: true,
      over: () => !lode.there,
    }
  }

  cutOf(lode: Lode): Cut {
    let c = this.cuts.get(lode)
    if (c === undefined) {
      c = new Cut(lode)
      this.cuts.set(lode, c)
    }
    return c
  }

  private burn(lode: Lode, { lead, strength }: Blow, dt: number): void {
    if (lead === undefined) {
      return
    }
    const cut = this.cutOf(lode)
    cut.burn(lead, dt, strength)
    this.torch.burn(cut.at, cut.on)
    if (cut.done) {
      lode.there = false
      this.cuts.delete(lode)
      this.freed(lode, cut.ragged < FLAME.torn)
    }
  }

  rest(dt: number): void {
    this.t += dt
    for (const c of this.cuts.values()) {
      c.cool(dt)
    }
  }

  /* The seam shines by itself where he is near, most just ahead of the flame. */
  paint(s: Screen, X: number, Y: number, him: Spot): void {
    for (const lode of this.rock.lodes) {
      const near = 1 - Math.hypot(lode.x - him.x, lode.y - him.y) / SEAM.shows
      const cut = this.cuts.get(lode)
      if (!lode.there || lode.buried || (near <= 0 && cut === undefined)) {
        continue
      }
      this.shine(s, X, Y, lode, cut, Math.min(1, Math.max(0, near) * 2.4))
      if (cut !== undefined) {
        this.tears(s, X, Y, cut)
      }
    }
  }

  private shine(s: Screen, X: number, Y: number, { line }: Lode, cut: Cut | undefined, near: number): void {
    const { flame } = this.torch
    const head = cut !== undefined && flame !== null ? cut.nearest(flame) : -1
    line.forEach((p, k) => {
      const [x, y] = [X + p.x, Y + p.y]
      const open = cut?.open[k] ?? 0
      if (open < 1) {
        const ahead = head < 0 ? 0 : Math.max(0, 1 - Math.abs(k - head) / 9)
        const runs = 0.5 + 0.5 * Math.sin(this.t * 2.4 - k * 0.55)
        const a = near * (0.42 + 0.3 * runs) + ahead * 0.5
        s.ink(x, y, ORE.light, a)
        s.ink(x + 1, y, ORE.glow, a * 0.7)
        s.glow(x, y, 6, ORE.glow, 0.24 * near + 0.4 * ahead, 3)
      }
      if (cut !== undefined && open > 0) {
        const h = cut.heat[k]
        const c = h > 0.7 ? FIRE.hot : h > 0.35 ? FIRE.warm : h > 0.05 ? FIRE.cool : DARK.seam
        s.ink(x, y, c, open)
        s.ink(x + 1, y, c, open)
        s.ink(x, y + 1, c, open * 0.7)
        s.glow(x, y, 7, FIRE.light, 0.4 * h * open, 4)
      }
    })
  }

  /* Where the flame ran too fast the lump is cracked from its rim inward: enough of that, and it will not come out whole. */
  private tears(s: Screen, X: number, Y: number, { lode, torn, heat }: Cut): void {
    const deep = widest(lode.form)
    lode.line.forEach((p, k) => {
      if (torn[k] === 0 || k % 2 === 1) {
        return
      }
      const long = 0.45 + 0.5 * hash(k, lode.x + 90)
      let [x, y] = [p.x, p.y]
      const way = Math.atan2(lode.y - p.y, lode.x - p.x)
      for (let d = 0; d < deep * long; d++) {
        const a = way + (hash(Math.floor(d / 4) + k * 9, 91) - 0.5) * 1.9
        x += Math.cos(a)
        y += Math.sin(a)
        s.ink(X + x, Y + y, heat[k] > 0.3 ? FIRE.warm : DARK.seam, 0.85)
      }
    })
  }
}
