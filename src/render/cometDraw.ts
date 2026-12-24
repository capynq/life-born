import { barkerD, cometDrawnOffsetInto, type CometAim } from '../systems/comet'
import { AU_PER_X } from '../systems/constants'
import { R_IN } from '../systems/display'
import { DRAW_SCALE } from '../systems/drawn'
import type { Offset } from '../systems/types'
import { cometActivity, drawCometHead, dustSide, headTailPx } from './cometHead'
import { drawCometTails } from './cometTails'
import { GIANT_TIER } from './comet.constants'
import type { Framebuffer } from './framebuffer'
import type { ImpactItem } from './impactTypes'
import { C } from './palette'
import { put } from './planetPrimitives'
import { shownPlanetPx } from './worldWear/wornSize'
import type { SystemSpec } from '../systems'

const SAMPLES = 48
const DOT_STEP_PX = 3
const HEAD_GAP_PX = 3
const END_GAP_PX = 4
const PATH_SOLID = 0.5
const MARK_PX = 3
/* The corners stand MARK_CLEAR_PX outside a larger world's disc, whose edge lies MARK_CORNER of its radius across and down at a corner. */
const MARK_CORNER = Math.SQRT1_2
const MARK_CLEAR_PX = 1.5
const SHIELD_DIM = 0.5
const SHIELD_BEND_PX = 12
const SHIELD_MISS = 0.75
const FLASH_HOT = 0.7
const FLASH_WARM = 0.35
const FLASH_GLOW = 0.6
const xs = new Float64Array(SAMPLES)
const ys = new Float64Array(SAMPLES)
const at: Offset = { dx: 0, dy: 0 }

/* The drawn path from the head (`years` before the hit), or from where it crosses the system's reach if the head is further out, to the end, in screen px, sampled evenly in Barker's D (the true anomaly's half tangent), which spaces the points along the curve far better than even steps of time. The path is inbound, so D runs from more negative to dEnd. */
function pathInto(aim: CometAim, years: number, reach: number, cx: number, cy: number, ppw: number): void {
  const reachX = Math.max(0, reach / DRAW_SCALE - R_IN) ** 2
  const reachD = -Math.sqrt(Math.max(0, (reachX * AU_PER_X) / Math.max(aim.q, 1e-9) - 1))
  const d0 = Math.max(reachD, barkerD(aim.wEnd - years / aim.scaleYears))
  const d1 = aim.dEnd
  for (let i = 0; i < SAMPLES; i++) {
    const d = d0 + ((d1 - d0) * i) / (SAMPLES - 1)
    const y = i === SAMPLES - 1 ? 0 : Math.max(0, (aim.wEnd - (d + (d * d * d) / 3)) * aim.scaleYears)
    cometDrawnOffsetInto(at, aim, y)
    xs[i] = cx + at.dx * ppw
    ys[i] = cy + at.dy * ppw
  }
}

function arcLength(): number {
  let total = 0
  for (let i = 1; i < SAMPLES; i++) {
    total += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1])
  }
  return total
}

/* A shielded comet bends aside over its last SHIELD_BEND_PX and passes the world by SHIELD_MISS of that: the offset of a point `left` px of path before the end. */
const bendOf = (left: number): number => (left >= SHIELD_BEND_PX ? 0 : (SHIELD_BEND_PX - left) * SHIELD_MISS)

/* The path's colour: the comet's own teal (a giant's warm dust), never the belt's or the orbits' blue-grey, and a step under the head's white core. */
const pathIndexOf = (item: ImpactItem): number => (item.tier >= GIANT_TIER ? C.rockyDust : C.teal)

/* The dotted predicted path from the head to its world: one solid dot every DOT_STEP_PX of the curve in one colour, only inside the system's reach, so it reads as a line and not as belt dust; while the system fades in (alpha under PATH_SOLID) every other dot is dropped instead of dithering, which keeps the spacing even. A shielded path bends past the world and runs on beyond it. */
function drawPath(fb: Framebuffer, item: ImpactItem, cx: number, cy: number, ppw: number, alpha: number, side: number): void {
  const total = arcLength()
  const reach2 = (item.reach * ppw) ** 2
  const px = -item.inY * side
  const py = item.inX * side
  const index = pathIndexOf(item)
  let walked = 0
  let next = HEAD_GAP_PX
  let n = 0
  for (let i = 1; i < SAMPLES; i++) {
    const seg = Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1])
    while (next <= walked + seg) {
      const f = seg === 0 ? 0 : (next - walked) / seg
      const left = total - next
      if (!item.shielded && left < END_GAP_PX) {
        return
      }
      let x = xs[i - 1] + (xs[i] - xs[i - 1]) * f
      let y = ys[i - 1] + (ys[i] - ys[i - 1]) * f
      if (item.shielded) {
        x += px * bendOf(left)
        y += py * bendOf(left)
      }
      if ((x - cx) ** 2 + (y - cy) ** 2 <= reach2 && (alpha >= PATH_SOLID || (n & 1) === 0)) {
        fb.set(Math.round(x), Math.round(y), index)
      }
      n++
      next += DOT_STEP_PX
    }
    walked += seg
  }
  if (item.shielded) {
    const ex = xs[SAMPLES - 1]
    const ey = ys[SAMPLES - 1]
    for (let e = next - total; e < SHIELD_BEND_PX; e += DOT_STEP_PX) {
      const off = bendOf(-e) + e * SHIELD_MISS
      fb.set(Math.round(ex - item.inX * e + px * off), Math.round(ey - item.inY * e + py * off), index)
    }
  }
}

/* The mark on the world a comet will strike, drawn at radius `worldPx`: four corner dots round it in the path's colour, so the end of the line is unmistakable without a word. A shielded comet marks nothing: it will not land. */
function drawTargetMark(fb: Framebuffer, x: number, y: number, item: ImpactItem, worldPx: number): void {
  const reach = Math.max(MARK_PX, Math.round(worldPx * MARK_CORNER + MARK_CLEAR_PX))
  const index = item.tier >= GIANT_TIER ? C.sand : C.ice
  const mx = Math.round(x)
  const my = Math.round(y)
  fb.set(mx - reach, my - reach, index)
  fb.set(mx + reach, my - reach, index)
  fb.set(mx - reach, my + reach, index)
  fb.set(mx + reach, my + reach, index)
}

function drawFalling(fb: Framebuffer, cx: number, cy: number, ppw: number, item: ImpactItem, worldPx: number, alpha: number): void {
  pathInto(item.aim, item.years, item.reach, cx, cy, ppw)
  const side = (item.shape & 1) === 0 ? 1 : -1
  drawPath(fb, item, cx, cy, ppw, alpha, side)
  if (!item.shielded && alpha >= PATH_SOLID) {
    drawTargetMark(fb, xs[SAMPLES - 1], ys[SAMPLES - 1], item, worldPx)
  }
  let hx = cx + item.dx * ppw
  let hy = cy + item.dy * ppw
  if (item.shielded) {
    const left = arcLength()
    hx += -item.inY * side * bendOf(left)
    hy += item.inX * side * bendOf(left)
  }
  if (alpha >= PATH_SOLID) {
    drawCometTails(fb, Math.round(hx), Math.round(hy), { tx: item.tx, ty: item.ty, length: headTailPx(item.rAU, item.tier) * alpha, act: cometActivity(item.rAU), side: dustSide(item.shape), root: 0, gas: 0 })
  }
  drawCometHead(fb, hx, hy, item.tier, item.rAU, alpha)
}

/* The landing seen from the system view: a white-hot 3 px cross on the world's face toward the comet's side, cooling to orange and fading over the afterglow. */
function drawFlash(fb: Framebuffer, x: number, y: number, item: ImpactItem, alpha: number): void {
  const g = item.glow
  const hx = Math.round(x + item.inX)
  const hy = Math.round(y + item.inY)
  const core = g > FLASH_HOT ? C.white : g > FLASH_WARM ? C.peach : C.ember
  const arm = g > FLASH_HOT ? C.starPale : C.ember
  const armAlpha = g > FLASH_WARM ? alpha : 0
  put(fb, hx + 1, hy, arm, armAlpha)
  put(fb, hx - 1, hy, arm, armAlpha)
  put(fb, hx, hy + 1, arm, armAlpha)
  put(fb, hx, hy - 1, arm, armAlpha)
  put(fb, hx, hy, core, g > FLASH_WARM ? alpha : (alpha * g) / FLASH_WARM)
  fb.emit(hx, hy, g > FLASH_HOT ? C.starPale : C.ember, FLASH_GLOW * g * alpha * (item.tier >= 4 ? 1.5 : 1))
}

/* The impactors of one watched system in the system view (LB-129 P1), in the same framebuffer pass as the system's planets: (cx, cy) is the star's screen place, `ppw` the pixels per world unit and `alpha` the system's own alpha, so a head ends on its planet at the hit. Each falling impactor inside the system's reach is the head of cometHead.ts with its two tails (cometTails.ts) away from the star, growing near it, on an evenly dotted path in its own colour to its world, which carries four corner dots as the target mark, fading in at the reach's edge. A shielded one is dimmer and bends past its world. A landed one is a small flash on its world for the afterglow. Only those bound for the worlds in `slots` (one bit each) are drawn: a world drawn over its star takes its own with it. `skipKey` is the row key of the impactor whose close-up is drawn instead (-1 for none); `whole` is the system the worlds are sized in. */
export function drawComets(fb: Framebuffer, cx: number, cy: number, ppw: number, items: readonly ImpactItem[], alpha: number, skipKey = -1, whole: SystemSpec | null = null, slots = -1): void {
  if (alpha <= 0) {
    return
  }
  for (const item of items) {
    if ((slots & (1 << item.slot)) === 0) {
      continue
    }
    if (item.landed) {
      drawFlash(fb, cx + item.endDx * ppw, cy + item.endDy * ppw, item, alpha)
    } else if (item.key !== skipKey && item.shown > 0) {
      const world = whole?.planets[item.slot]
      drawFalling(fb, cx, cy, ppw, item, whole === null || world === undefined ? 0 : shownPlanetPx(whole, world, ppw), alpha * item.shown * (item.shielded ? SHIELD_DIM : 1))
    }
  }
}
