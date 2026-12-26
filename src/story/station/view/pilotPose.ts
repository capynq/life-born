import { clamp, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { BODY, GLASS_LIGHT, LEGS } from '../../land/pilot/pilot.constants'
import { shaken } from '../../land/pilot/nay'
import { paintFigure } from '../look/figure'
import { FLOAT } from '../look/figures.constants'
import type { Walker } from '../walk/walker'

const FEET = 24
const SUIT: RGB = [232, 236, 244]
const TROUSERS: RGB = [150, 158, 180]
const VISOR: RGB = [255, 190, 96]

/* His rows on his feet, the knees bent by `bent` rows of his legs. */
const STANDING = LEGS.side.map((legs) => [0, 1, 2, 3].map((bent) => [...BODY.side.slice(0, 14 - Math.max(0, bent - 2)), ...legs.slice(Math.min(2, bent))]))

function rowsOf(w: Walker): readonly string[] {
  const { mode, x, y, vy } = w.body
  if (mode === 'stand') {
    const frame = Math.abs(w.body.vx) > 3 ? Math.floor(w.gait * 4) % 4 : 0
    return shaken(STANDING[frame][Math.round(clamp(w.crouch) * 3)], w.nay)
  }
  if (mode === 'hold' || mode === 'mast') {
    return FLOAT.land
  }
  const under = w.on.floorUnder(x, y, FEET)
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

/* The same from afar, `g` how large all of it is; X, Y where its middle stands there. */
export function paintSmallPilot(s: Screen, { body: { x, y }, left }: Walker, X: number, Y: number, g: number): void {
  const [w, h] = [Math.max(2, Math.round(7 * g)), Math.max(4, Math.round(16 * g))]
  const [cx, cy] = [Math.round(X + x * g - w / 2), Math.round(Y + y * g) - h]
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      s.ink(cx + i, cy + j, j < h * 0.6 ? SUIT : TROUSERS)
    }
  }
  s.ink(cx + (left ? 0 : w - 1), cy + Math.round(h * 0.2), VISOR)
  s.glow(cx + w / 2, cy + 1, 4 + 4 * g, VISOR, 0.4, 4)
}
