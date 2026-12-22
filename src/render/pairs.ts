import { companionRadius, equivalentMass, pairPhase, type PairDisplay } from '../systems/pairDisplay'
import { starLight } from '../systems/star'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { emitDisc, fillCircle } from './raster'
import { drawStar, drawWhiteDwarf } from './stars'

const MIN_SEP_PX = 2
const COMPANION_PX = 2
export const COMPANION_SALT = 0x3b9a
const RING_STEP_PX = 3
const RING_DENSITY = 0.35
const STREAM_DENSITY = 0.5
const STREAM_GLOW_PX = 3
const STREAM_GLOW = 0.3

export interface PairPoints {
  ax: number
  ay: number
  bx: number
  by: number
}

const scratch: PairPoints = { ax: 0, ay: 0, bx: 0, by: 0 }

export function glowMassOf(pair: PairDisplay): number {
  const lumA = pair.mA > 0 ? starLight(pair.mA).lum : 0
  const lumB = pair.mB > 0 ? starLight(pair.mB).lum : 0
  return equivalentMass(lumA + lumB)
}

export function drawPairDot(fb: Framebuffer, sx: number, sy: number, radiusPx: number, pair: PairDisplay, realTime: number, id: number, dim: number): void {
  drawStar(fb, sx, sy, radiusPx, pair.mA, realTime, id, dim, glowMassOf(pair))
}

export function pairPoints(pair: PairDisplay, cx: number, cy: number, ppw: number, t: number, out: PairPoints = scratch): PairPoints {
  const phase = pairPhase(pair, t)
  const ux = Math.cos(phase)
  const uy = Math.sin(phase)
  if (pair.regime === 'close') {
    const total = pair.mA + pair.mB
    const sep = Math.max(MIN_SEP_PX, pair.sep * ppw)
    const shareA = total > 0 ? pair.mB / total : 0.5
    const shareB = total > 0 ? pair.mA / total : 0.5
    out.ax = cx + ux * sep * shareA
    out.ay = cy + uy * sep * shareA
    out.bx = cx - ux * sep * shareB
    out.by = cy - uy * sep * shareB
    return out
  }
  const r = companionRadius(pair) * ppw
  out.ax = cx
  out.ay = cy
  out.bx = cx + ux * r
  out.by = cy + uy * r
  return out
}

export function drawPairOrbit(fb: Framebuffer, cx: number, cy: number, ppw: number, pair: PairDisplay, alpha: number): void {
  if (pair.regime === 'close' || alpha <= 0) {
    return
  }
  const r = companionRadius(pair) * ppw
  if (r <= 0) {
    return
  }
  const dots = Math.max(12, Math.ceil((2 * Math.PI * r) / RING_STEP_PX))
  for (let k = 0; k < dots; k++) {
    const a = (2 * Math.PI * k) / dots
    const x = Math.round(cx + r * Math.cos(a))
    const y = Math.round(cy + r * Math.sin(a))
    if (RING_DENSITY * alpha > bayer(x, y)) {
      fb.set(x, y, C.haze)
    }
  }
}

/* The gas a living star spills onto its dead companion, and the glow where it lands. */
export function drawPairStream(fb: Framebuffer, p: PairPoints, dim: number): void {
  drawStreamLine(fb, p, dim)
  emitDisc(fb, p.ax, p.ay, STREAM_GLOW_PX, C.cyan, STREAM_GLOW * dim)
}

function drawStreamLine(fb: Framebuffer, from: PairPoints, dim: number): void {
  const dx = from.ax - from.bx
  const dy = from.ay - from.by
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)))
  for (let k = 0; k <= steps; k++) {
    const s = k / steps
    const x = Math.round(from.bx + dx * s)
    const y = Math.round(from.by + dy * s)
    if (STREAM_DENSITY * dim > bayer(x, y)) {
      fb.set(x, y, C.ice)
    }
  }
}

export function drawPairSuns(
  fb: Framebuffer,
  cx: number,
  cy: number,
  ppw: number,
  pair: PairDisplay,
  radiusPx: number,
  realTime: number,
  id: number,
  t: number,
  dim: number,
  grow = 1,
  glow = 1,
): void {
  const p = pairPoints(pair, cx, cy, ppw, t)
  if (pair.stage === 'wdStar' || pair.stage === 'accreting') {
    drawWhiteDwarf(fb, p.ax, p.ay)
    if (grow > 1) {
      fillCircle(fb, p.ax, p.ay, grow, C.white)
    }
  } else {
    drawStar(fb, p.ax, p.ay, radiusPx, pair.mA, realTime, id, dim, pair.lightMass, grow, dim, 0, glow)
  }
  drawStar(fb, p.bx, p.by, pair.regime === 'close' ? radiusPx : COMPANION_PX, pair.mB, realTime, id ^ COMPANION_SALT, dim, pair.mB, grow, dim, 0, pair.regime === 'close' ? glow : 1)
  if (pair.stage === 'accreting') {
    drawPairStream(fb, p, dim)
  }
}
