import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import { BODY, GLASS_LIGHT, LEGS } from '../../land/pilot/pilot.constants'
import { paintFigure } from '../look/figure'
import { FLOAT } from '../look/figures.constants'
import { floorUnder } from '../walk/solid'
import type { Walker } from '../walk/walker'

const FEET = 24

/* His rows on his feet, the knees bent by `bent` rows of his legs. */
const STANDING = LEGS.side.map((legs) => [0, 1, 2, 3].map((bent) => [...BODY.side.slice(0, 14 - Math.max(0, bent - 2)), ...legs.slice(Math.min(2, bent))]))

function rowsOf(w: Walker): readonly string[] {
  const { mode, x, y, vy } = w.body
  if (mode === 'stand') {
    const frame = Math.abs(w.body.vx) > 3 ? Math.floor(w.gait * 4) % 4 : 0
    return STANDING[frame][Math.round(clamp(w.crouch) * 3)]
  }
  if (mode === 'hold' || mode === 'mast') {
    return FLOAT.land
  }
  const under = floorUnder(x, y, FEET)
  return mode === 'air' && vy > 0 && under !== null ? FLOAT.land : FLOAT.leap
}

/* The pilot as he stands, floats or holds on; X, Y the cell of the station's own middle. */
export function paintPilot(s: Screen, w: Walker, X: number, Y: number, shade: number): void {
  const rows = rowsOf(w)
  const { x, y, mode } = w.body
  const cy = Y + Math.floor(y) - rows.length / 2
  const cx = X + Math.floor(x)
  paintFigure(s, rows, cx, mode === 'stand' ? Math.ceil(cy) : cy, w.turn, w.left, shade)
  const [hx, hy] = [w.left ? -4 : 4, -5]
  const [c, n] = [Math.cos(w.turn), Math.sin(w.turn)]
  s.glow(cx + hx * c - hy * n, cy + hx * n + hy * c, 8, GLASS_LIGHT, 0.38, 4)
}
