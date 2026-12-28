import { clamp, mix, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { PICTURES } from '../../dash/answer/answer.constants'
import { SIGNS } from '../../hints/hints.constants'
import { rowsAt } from '../../hints/keycap'
import { paintBack } from '../../hints/paintHints'
import { BOUNDS, FINDS, REACH, RING_INK } from '../map.constants'
import type { HeartRing } from './heartRing'
import type { Light } from './reach'
import type { Spot } from './room'

/* The nearest open stars farther off than the ring, by their places. */
export const beyondOf = (all: readonly Pick<Light, 'open' | 'units'>[]): number[] => all.flatMap((k, n) => (k.open && k.units > REACH.units ? [n] : [])).slice(0, REACH.nearest)

const { rows: STARS, c: STAR_INK } = SIGNS.stars
const ARROW = PICTURES.from.rows.map((r) => [...r].reverse().join(''))
const HEART = FINDS.reach * 2 + 1

/* How far she can go, as a dotted ring about her star; and once he tried a star while she cannot leap at all, beside her what bars it. */
export class Bounds {
  private readonly asked = new Soft(0, BOUNDS.eager)
  private left = 0

  /* `heart`: what bars the leap; null once she can. */
  constructor(private readonly heart: HeartRing | null) {}

  /* One clicked a star she cannot go to. */
  ask(): void {
    this.left = BOUNDS.stays
  }

  /* `open`: the map is before him, and is read. */
  step(dt: number, open: boolean): void {
    if (open && this.left > 0) {
      this.heart?.step(dt)
    }
    this.left -= dt
    this.asked.step(this.left > 0 ? 1 : 0, dt)
  }

  /* `box`: the cells the whole universe takes, `period` its own units. `her`: where she lies beside her star; `beyond`: the stars outside the ring she can go to all the same. */
  paint(s: Screen, at: Spot, her: Spot, { box, period }: { box: number; period: number }, beyond: readonly Spot[], a: number): void {
    const { heart } = this
    const jumps = heart === null
    const asked = clamp(this.asked.x)
    const r = (REACH.units / period) * box
    const much = a * mix(jumps ? BOUNDS.bright : BOUNDS.dull, BOUNDS.asked, asked)
    this.ring(s, at, r, jumps ? RING_INK : BOUNDS.shut, much)
    for (const to of beyond) {
      this.out(s, at, to, r, much)
    }
    if (heart !== null && asked > 0.03) {
      this.lacks(s, heart, at, her, a * asked)
    }
  }

  private ring(s: Screen, { x, y }: Spot, r: number, c: RGB, a: number): void {
    const dots = Math.max(BOUNDS.least, Math.round((TAU * r) / BOUNDS.gap))
    for (let k = 0; k < dots; k++) {
      const b = (k / dots) * TAU
      this.dot(s, x + Math.cos(b) * r, y + Math.sin(b) * r, c, a)
    }
  }

  private dot(s: Screen, x: number, y: number, c: RGB, a: number): void {
    const [i, j] = [Math.round(x), Math.round(y)]
    if (i > 0 && j > 0 && i < s.w && j < s.h) {
      s.ink(i, j, c, a)
      s.glow(i, j, BOUNDS.soft, c, a * BOUNDS.halo, 2)
    }
  }

  /* From the rim of the ring on to a star beyond it. */
  private out(s: Screen, { x, y }: Spot, to: Spot, r: number, a: number): void {
    const far = Math.hypot(to.x - x, to.y - y)
    for (let d = r + BOUNDS.gap; d < far - BOUNDS.clear; d += BOUNDS.gap) {
      this.dot(s, mix(x, to.x, d / far), mix(y, to.y, d / far), RING_INK, a * BOUNDS.spur)
    }
  }

  /* The place of her heart with its finds, and that these lead to the stars. */
  private lacks(s: Screen, heart: HeartRing, at: Spot, her: Spot, a: number): void {
    const { between } = BOUNDS
    const wide = HEART + between + ARROW[0].length + between + STARS[0].length
    const low = her.y < at.y ? -BOUNDS.off : BOUNDS.off
    let x = Math.round(clamp(her.x - wide / 2, BOUNDS.edge, s.w - wide - BOUNDS.edge))
    const y = Math.round(her.y + low)
    paintBack(s, x + wide / 2, y, wide / 2 + BOUNDS.back, BOUNDS.back + FINDS.reach, a)
    heart.paint(s, x + FINDS.reach, y, a)
    x += HEART + between
    rowsAt(s, ARROW, x, y - Math.floor(ARROW.length / 2), PICTURES.from.c, a * BOUNDS.arrow)
    x += ARROW[0].length + between
    rowsAt(s, STARS, x, y - Math.floor(STARS.length / 2), STAR_INK, a)
  }
}
