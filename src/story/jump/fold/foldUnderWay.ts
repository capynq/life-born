import { hash, mix, smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import { newBent } from '../look/bent'
import type { JumpStage, UnderWay } from '../look/jumpLook'
import { paintBow, paintRay, shine } from '../look/lights'
import { STANDS, STRANDS, WORN } from './fold.constants'
import { lens } from './foldLens'

const bent = newBent()
const whole = (t: number): number => smooth(WORN.fromS, WORN.wholeS, t)

/* Light that slips off her fold and is left behind, each grain on its own thread. */
function strands(s: Screen, { x, y, way, len, clock, pace, ink, seed }: UnderWay): void {
  const { many, wide, parts, from, trail, least, long, often, oftener } = STRANDS
  const c = Math.cos(way)
  const n = Math.sin(way)
  for (let k = 0; k < many; k++) {
    const f = (clock * (often + oftener * hash(seed + k, 51)) + hash(seed + k, 52)) % 1
    const side = (hash(seed + k, 53) - 0.5) * 2 * len * (wide + parts * f)
    const back = len * (from + trail * f * f * pace)
    for (let q = 0; q < least + long * pace; q++) {
      const d = back + q
      shine(s, x - c * d - n * side, y - n * d + c * side, ink, pace * (1 - f) * (1 - q / (least + long + 1)))
    }
  }
}

export const underWay: JumpStage<UnderWay> = {
  her(pose, { t, pace }) {
    const come = whole(t)
    pose.alpha = t < WORN.fromS ? 0 : 1
    pose.from = come < 1 ? 1 - 2 * come : pose.from
    pose.lit = Math.max(1 - smooth(WORN.wholeS * 0.7, WORN.wholeS * 2.2, t), WORN.lit * pace)
  },

  under(s, { x, y, len, pace }) {
    bent.reach = len * WORN.reach
    bent.ring = len * WORN.ring * pace
    bent.dims = WORN.dims * pace
    lens.bend(s, x, y, bent)
  },

  over(s, m) {
    const { x, y, way, len, t, pace, ink, clock } = m
    const come = whole(t)
    if (come < 1 && t > WORN.fromS) {
      const at = len * (0.5 - come)
      paintRay(s, x + Math.cos(way) * at, y + Math.sin(way) * at, { dir: way + Math.PI, long: len * (1 + WORN.line * (1 - come)), root: WORN.root }, ink, WORN.bright * mix(1, 0.5, come))
    }
    const b = pace * come
    const { inner, outer } = STANDS
    paintBow(s, x, y, { dir: way, r: len * inner.r, open: inner.open, thick: 1 + inner.thick * pace }, ink, inner.bright * b)
    paintBow(s, x, y, { dir: way + outer.sways * Math.sin(clock * outer.beats), r: len * outer.r, open: outer.open, thick: 1 }, ink, outer.bright * b)
    strands(s, m)
  },
}
