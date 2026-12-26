import { clamp } from '../../base/math'
import type { Needs } from '../../flight/needs'
import { ring, ship, space } from '../../hints/film/cast'
import { hero } from '../../hints/film/figures'
import type { Stage } from '../../hints/film/stage'
import { newWear, readWear } from '../../paint/shipWear'
import type { Answer } from '../answer/answers'
import { ON_HULL } from '../answer/answer.constants'
import { clockFace } from '../clockFace'
import { SILL } from '../dash.constants'
import { rim } from '../well'
import { BREATH_INK } from './card.constants'

const wear = newWear()
const UP = -Math.PI / 2
/* The little ship of a gauge is ten cells from her middle to her nose. */
const TALL = 10
const LONG = 27

/* What it is there for: he breathes, she flies, a part of her is hurt, the hours go. */
export function paintWhat(k: Stage, needs: Needs, { of, part }: Answer): void {
  const { s, t } = k
  const x = s.w / 2
  const y = s.h / 2
  space(k, of === 'fuel' ? t * 14 : 0)
  if (of === 'air') {
    hero(k, x - 5, s.h - 4)
    const much = clamp(needs.shown.air.x + 0.15)
    for (let i = 0; i < 4; i++) {
      const f = (t * 0.35 + i / 4) % 1
      s.disc(x + 3 + f * 9, y - 3 - f * 8 + Math.sin(f * 6 + i), 1 + f, BREATH_INK, Math.min(1, (1 - f) * (0.6 + much)))
    }
  } else if (of === 'fuel') {
    ship(k, { x: x + 3, y, heading: 0, len: LONG - 5, fire: clamp(needs.shown.fuel.x * 2 + 0.2) * (0.8 + 0.2 * Math.sin(t * 9)) })
  } else if (of === 'hull') {
    ship(k, { x, y, heading: UP, len: LONG, wear: readWear(wear, needs) })
    if (part !== undefined) {
      const [i, j] = ON_HULL[part]
      const scale = LONG / 2 / TALL
      ring(k, x + i * scale * (part === 'fins' ? needs.side : 1), y + Math.min(j, 8) * scale, 6)
    }
  } else {
    clockFace(s, x, y - 2, needs.clock, needs.pace)
    rim(s, x, y - 2, SILL.r - 2, 0, 0)
  }
}
