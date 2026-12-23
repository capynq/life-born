import { bayer, rampIndex } from './dither'
import type { Framebuffer } from './framebuffer'
import { emitDisc } from './raster'
import { C } from './palette'
import { FLOW, FLOW_DISC, FLOW_DISC_INKS, FLOW_EDGE_INKS, FLOW_INKS } from './pairPath.constants'
import type { PairReach } from './pairMotion'
import type { PairPoints } from './pairs'

const TAU = 2 * Math.PI

function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/* The radius of the disc of fallen gas round a feeding dwarf: by its donor's size, inside the room between them. */
export function flowDiscPx(p: PairPoints, discs: PairReach): number {
  const apart = Math.hypot(p.bx - p.ax, p.by - p.ay)
  return Math.max(FLOW_DISC.least, Math.min(discs.b * FLOW_DISC.share, (apart - discs.b) * FLOW_DISC.room))
}

/* What a living B spills on a dead A, laid over B and under A: the star drawn out toward its partner, a stream that falls ahead of the dwarf as both go round, and the disc it winds into. `time` is the stars' own clock. */
export function drawPairFlow(fb: Framebuffer, p: PairPoints, discs: PairReach, time: number, dim = 1): void {
  const dx = p.ax - p.bx
  const dy = p.ay - p.by
  const apart = Math.hypot(dx, dy)
  if (apart <= 0) {
    return
  }
  const R = flowDiscPx(p, discs)
  const ux = dx / apart
  const uy = dy / apart
  const land = R * (1 + FLOW_DISC.hole) * 0.5
  const from = discs.b * FLOW.from
  const steps = Math.max(2, Math.ceil(apart * 2))
  for (let k = 0; k <= steps; k++) {
    const s = k / steps
    const way = from + (apart - from) * s
    const side = 3 * FLOW.bend * apart * s * s * (1 - s) + land * smooth((s - 0.55) / 0.45)
    const wide = Math.max(0.5, discs.b * (FLOW.foot + (FLOW.neck - FLOW.foot) * Math.pow(1 - s, FLOW.fall)))
    const clump = 0.5 + 0.5 * Math.sin(TAU * (FLOW.clumps * s - time / FLOW.clumpS))
    const mx = p.bx + ux * way - uy * side
    const my = p.by + uy * way + ux * side
    const out = Math.ceil(wide)
    for (let w = -out; w <= out; w++) {
      const across = Math.abs(w) / wide
      if (across > 1) {
        continue
      }
      const x = Math.round(mx - uy * w)
      const y = Math.round(my + ux * w)
      const edge = smooth((across - FLOW.middle * clump) / (1 - FLOW.middle * clump))
      if ((1 - (1 - FLOW.thin) * edge) * dim > bayer(x, y)) {
        fb.set(x, y, rampIndex(edge > bayer(x + 1, y + 2) ? FLOW_EDGE_INKS : FLOW_INKS, s * 1.05, x, y))
      }
    }
  }
  drawFlowDisc(fb, p.ax, p.ay, R, time, dim)
}

function drawFlowDisc(fb: Framebuffer, cx: number, cy: number, R: number, time: number, dim: number): void {
  const c = Math.cos(FLOW_DISC.tilt)
  const s = Math.sin(FLOW_DISC.tilt)
  const reach = Math.ceil(R)
  const x0 = Math.round(cx)
  const y0 = Math.round(cy)
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      const u = (x * c + y * s) / R
      const v = (y * c - x * s) / (R * FLOW_DISC.flat)
      const d = Math.hypot(u, v)
      if (d > 1 || d < FLOW_DISC.hole) {
        continue
      }
      const t = (d - FLOW_DISC.hole) / (1 - FLOW_DISC.hole)
      const arm = 0.5 + 0.5 * Math.cos(FLOW_DISC.arms * Math.atan2(v, u) + 5 * t - (TAU * time) / FLOW_DISC.turnS)
      if ((1 - 0.45 * t * (1 - arm)) * dim > bayer(x0 + x, y0 + y)) {
        fb.set(x0 + x, y0 + y, rampIndex(FLOW_DISC_INKS, t * 0.9 + 0.12 * (1 - arm), x0 + x, y0 + y))
      }
    }
  }
  emitDisc(fb, cx, cy, R * 1.4, C.cyan, FLOW_DISC.glow * dim)
}
