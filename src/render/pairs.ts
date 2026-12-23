import { companionRadius, equivalentMass, livingIsB, pairPhase, type PairDisplay } from '../systems/pairDisplay'
import { starLight } from '../systems/star'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { lodGrow } from './closeup'
import { emitDisc } from './raster'
import { PAIR_CLOSE_GAP_PX, PAIR_WIDE_GAP_PX } from './star.constants'
import { drawGiant, drawStar, drawWhiteDwarf, type StarDress } from './stars'

/* How long the dead star of a pair has cooled: the body's own clock is its living star's. */
export const PAIR_DWARF_COOLING_AGE = 100
export const COMPANION_SALT = 0x3b9a
const RING_STEP_PX = 3
const RING_DENSITY = 0.35
const STREAM_DENSITY = 0.5
const STREAM_GLOW_PX = 3
const STREAM_GLOW = 0.3

/* The radii, up to Z0, of a pair's two suns as they are drawn (starDisc.ts); `b` is 0 where the pair is one star. `giant`: the living one is a giant. */
export interface PairDiscs {
  a: number
  b: number
  giant: boolean
}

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

/* How far apart the suns of a pair are drawn: by their orbit, and never so near that their discs hide one another. */
export function pairSeparationPx(pair: PairDisplay, ppw: number, discs: PairDiscs): number {
  const both = (discs.a + discs.b) * lodGrow(ppw)
  return pair.regime === 'close' ? Math.max(both + PAIR_CLOSE_GAP_PX, pair.sep * ppw) : Math.max(both + PAIR_WIDE_GAP_PX, companionRadius(pair) * ppw)
}

function placePair(pair: PairDisplay, cx: number, cy: number, ux: number, uy: number, out: PairPoints): PairPoints {
  const total = pair.mA + pair.mB
  /* A close pair turns about its common centre; the greater star of any other stands still. */
  const shareA = pair.regime !== 'close' ? 0 : total > 0 ? pair.mB / total : 0.5
  out.ax = cx + ux * shareA
  out.ay = cy + uy * shareA
  const side = pair.regime === 'close' ? -(1 - shareA) : 1
  out.bx = cx + ux * side
  out.by = cy + uy * side
  return out
}

export function pairPoints(pair: PairDisplay, cx: number, cy: number, ppw: number, t: number, discs: PairDiscs, out: PairPoints = scratch): PairPoints {
  const sep = pairSeparationPx(pair, ppw, discs)
  const phase = pairPhase(pair, t)
  return placePair(pair, cx, cy, Math.cos(phase) * sep, Math.sin(phase) * sep, out)
}

/* On the map a pair stands still, so a galaxy does not whirl on a fast clock. With `shown`, the share of the system view, its circle opens from that place, so it never jumps: for a while it is seen passing before its star. */
export function mapPairPoints(pair: PairDisplay, cx: number, cy: number, ppw: number, t: number, shown: number, discs: PairDiscs, out: PairPoints = scratch): PairPoints {
  const sep = pairSeparationPx(pair, ppw, discs)
  const share = Math.min(1, Math.max(0, shown))
  const phase = pairPhase(pair, t)
  const x = Math.cos(pair.m0) * (1 - share) + Math.cos(phase) * share
  const y = Math.sin(pair.m0) * (1 - share) + Math.sin(phase) * share
  return placePair(pair, cx, cy, x * sep, y * sep, out)
}

export function drawPairOrbit(fb: Framebuffer, cx: number, cy: number, ppw: number, pair: PairDisplay, alpha: number, discs: PairDiscs): void {
  if (pair.regime === 'close' || alpha <= 0) {
    return
  }
  const r = pairSeparationPx(pair, ppw, discs)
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

function drawSuns(fb: Framebuffer, p: PairPoints, pair: PairDisplay, discs: PairDiscs, dress: StarDress | undefined, realTime: number, id: number, dim: number, grow: number, glow: number): void {
  /* The one lower on the screen passes in front. */
  const bFirst = p.by < p.ay
  for (let k = 0; k < 2; k++) {
    if ((k === 0) === bFirst) {
      drawCompanion(fb, p, pair, discs, dress, realTime, id ^ COMPANION_SALT, dim, grow, pair.regime === 'close' ? glow : 1)
    } else {
      drawPrimary(fb, p, pair, discs, dress, realTime, id, dim, grow, glow)
    }
  }
  if (pair.stage === 'accreting') {
    drawPairStream(fb, p, dim)
  }
}

function drawPrimary(fb: Framebuffer, p: PairPoints, pair: PairDisplay, discs: PairDiscs, dress: StarDress | undefined, realTime: number, id: number, dim: number, grow: number, glow: number): void {
  if (livingIsB(pair)) {
    drawWhiteDwarf(fb, p.ax, p.ay, PAIR_DWARF_COOLING_AGE, grow)
  } else if (discs.giant) {
    drawGiant(fb, p.ax, p.ay, discs.a, realTime, id, dim, grow, glow)
  } else {
    drawStar(fb, p.ax, p.ay, discs.a, pair.mA, realTime, id, dim, pair.lightMass, grow, dim, 0, glow, dress)
  }
}

function drawCompanion(fb: Framebuffer, p: PairPoints, pair: PairDisplay, discs: PairDiscs, dress: StarDress | undefined, realTime: number, id: number, dim: number, grow: number, glow: number): void {
  if (discs.giant && livingIsB(pair)) {
    drawGiant(fb, p.bx, p.by, discs.b, realTime, id, dim, grow, glow)
  } else {
    drawStar(fb, p.bx, p.by, discs.b, pair.mB, realTime, id, dim, pair.mB, grow, dim, 0, glow, dress === undefined ? undefined : plainOf(dress))
  }
}

const plain: StarDress = { spotted: 0, gathered: 1, rays: 1 }

/* The companion wears the rays of its host, without the host's spots. */
function plainOf(dress: StarDress): StarDress {
  plain.gathered = dress.gathered
  plain.rays = dress.rays
  return plain
}

/* A pair on the map: one star from afar, then two that stand together. `shown` is the share of the system view, where drawPairSuns takes over. */
export function drawPairDot(fb: Framebuffer, sx: number, sy: number, ppw: number, pair: PairDisplay, discs: PairDiscs, dress: StarDress | undefined, realTime: number, id: number, t: number, shown: number, dim: number, haloDim = dim, lift = 0): void {
  if (discs.b === 0) {
    if (discs.giant) {
      drawGiant(fb, sx, sy, discs.a, realTime, id, dim)
      return
    }
    drawStar(fb, sx, sy, discs.a, livingIsB(pair) ? pair.mB : pair.mA, realTime, id, dim, glowMassOf(pair), 1, haloDim, lift)
    return
  }
  drawSuns(fb, mapPairPoints(pair, sx, sy, ppw, t, shown, discs), pair, discs, dress, realTime, id, dim, 1, 1)
}

export function drawPairSuns(fb: Framebuffer, cx: number, cy: number, ppw: number, pair: PairDisplay, discs: PairDiscs, dress: StarDress | undefined, realTime: number, id: number, t: number, dim: number, grow = 1, glow = 1): void {
  drawSuns(fb, pairPoints(pair, cx, cy, ppw, t, discs), pair, discs, dress, realTime, id, dim, grow, glow)
}
