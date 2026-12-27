import { clamp, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { BODY, GLASS_LIGHT, LEGS } from '../../land/pilot/pilot.constants'
import { markedOnce } from '../../hurt/look'
import { paintMoment, paintSign } from '../../hurt/paint/moment'
import { SPENT } from '../../land/pilot/winded.constants'
import { shaken } from '../../land/pilot/nay'
import { paintFigure } from '../look/figure'
import { FLOAT, SMALL, type SmallFigure } from '../look/figures.constants'
import { BODY as SOLES } from '../walk/walk.constants'
import type { Walker } from '../walk/walker'
import { lightStep, paintJets, paintSoles } from '../weight/boots'

const FEET = 24
const PLAIN = 0.7
const BODY_MIDDLE = SOLES.middle
const SUIT: RGB = [232, 236, 244]
const TROUSERS: RGB = [150, 158, 180]

/* His rows on his feet, the knees bent by `bent` rows of his legs. */
const STANDING = LEGS.side.map((legs) => [0, 1, 2, 3].map((bent) => [...BODY.side.slice(0, 14 - Math.max(0, bent - 2)), ...legs.slice(Math.min(2, bent))]))

const rowsOf = (w: Walker): readonly string[] => markedOnce(wholeRows(w), 'side', w.hurts?.seen ?? null)

function wholeRows(w: Walker): readonly string[] {
  const { mode, x, y, vy } = w.body
  if (w.roped !== null) {
    return FLOAT.hang
  }
  if (w.limp) {
    return mode === 'stand' ? SPENT.side : FLOAT.hang
  }
  if (mode === 'stand') {
    const frame = Math.abs(w.body.vx) > 3 ? Math.floor(w.gait * 4) % 4 : 0
    return shaken(STANDING[frame][Math.round(clamp(Math.max(w.crouch, w.hurts?.flinch ?? 0)) * 3)], w.nay)
  }
  if (mode === 'hold' || mode === 'mast') {
    return FLOAT.land
  }
  const under = w.on.floorUnder(x, y, FEET)
  return mode === 'air' && vy > 0 && under !== null ? FLOAT.land : FLOAT.leap
}

/* The pilot as he stands, floats or holds on; X, Y the cell of the station's own middle. */
export function paintPilot(s: Screen, w: Walker, X: number, Y: number): void {
  const rows = rowsOf(w)
  const { x, y, mode } = w.body
  /* His arms on the line make him longer, and his middle stays where it is. */
  const longer = w.roped === null ? 0 : rows.length / 2 - BODY_MIDDLE
  paintJets(s, w, X, Y)
  const cy = Y + Math.floor(y - lightStep(w)) - (longer === 0 ? rows.length / 2 : BODY_MIDDLE + longer * Math.cos(w.turn))
  const cx = X + Math.floor(x) + longer * Math.sin(w.turn)
  paintFigure(s, rows, cx, mode === 'stand' ? Math.ceil(cy) : cy, w.turn, w.left)
  const [hx, hy] = [w.left ? -4 : 4, longer - 5]
  const [c, n] = [Math.cos(w.turn), Math.sin(w.turn)]
  s.glow(cx + hx * c - hy * n, cy + hx * n + hy * c, 8, GLASS_LIGHT, 0.38, 4)
  paintSoles(s, w, X, Y)
  if (w.hurts !== null) {
    const at = { x: Math.round(cx), y: Math.round(cy + rows.length / 2), out: w.left ? 1 : -1 }
    paintMoment(s, w.hurts, at)
    paintSign(s, w.hurts, at)
  }
}

/* Which way he is drawn from afar: on his feet, in his stride, or afloat. */
function smallOf({ body: { mode, vx }, gait }: Walker, of: SmallFigure): readonly string[] {
  return mode !== 'stand' ? of.float : Math.abs(vx) > 3 && Math.floor(gait * 4) % 2 === 1 ? of.stride : of.stand
}

/* The same from afar, `g` how large all of it is; X, Y where its middle stands there. Under `PLAIN` he has figures of his own, drawn for that size, and from very far he is two patches of cloth, like the folk. */
export function paintSmallPilot(s: Screen, him: Walker, X: number, Y: number, g: number): void {
  const { body: { x, y }, left } = him
  const [cx, feet] = [X + x * g, Y + y * g]
  if (g >= PLAIN) {
    const rows = rowsOf(him)
    paintFigure(s, rows, cx, feet - (rows.length / 2) * g, him.turn, left, g)
    return
  }
  if (g >= SMALL.third.from) {
    const rows = smallOf(him, g >= SMALL.half.from ? SMALL.half : SMALL.third)
    const high = Math.round(feet) - Math.ceil(rows.length / 2)
    paintFigure(s, rows, cx, high, him.turn, left)
    s.glow(cx + (left ? -2 : 2), high - rows.length * 0.25, 4 + 4 * g, GLASS_LIGHT, 0.24, 4)
    return
  }
  const [w, h] = [Math.max(2, Math.round(7 * g)), Math.max(4, Math.round(16 * g))]
  const [px, py] = [Math.round(cx - w / 2), Math.round(feet) - h]
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      s.ink(px + i, py + j, j < h * 0.6 ? SUIT : TROUSERS)
    }
  }
  s.ink(px + (left ? 0 : w - 1), py + Math.round(h * 0.2), GLASS_LIGHT)
}
