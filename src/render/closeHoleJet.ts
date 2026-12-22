import type { Framebuffer } from './framebuffer'
import { CALM_S, JET_GAS } from './remnant.constants'
import { band, bell, ease01, litAt, overStrip, sinTurn, TAU, thr, TURN, wrap01 } from './remnantPaint'

/* Two beams along the spin axis, in M: a bright narrow throat that opens as z^0.68, two strands twisting round it, and knots of light that travel out. Seen from 80 degrees the +axis beam leans toward the viewer and lies in front of everything; the -axis beam is dimmer and lies behind the disc. What depends only on the distance along the beam is worked out once per half pixel, so a pixel costs a few table reads. */

export const JET = { end: 52, front: 1.6, back: 4, backShare: 0.62, throat: 0.16, open: 0.42, power: 0.68, fadeZ: 26, fadeFrom: 0.72 }
const STRAND = { perZ: 0.34, turns: 3, swing: 0.62, width: 0.3, second: 0.6, light: 0.5 }
const WOBBLE = { perZ: 0.2, share: 0.22 }
const KNOT = { perZ: 1 / 13, runs: 4, along: 0.13, across: 0.75, light: 0.75 }
const HEART = 0.34
const SKIRT = 0.16
const CUT = { from: 0.13, span: 0.16 }
const EMIT = 0.32
const STEP_PX = 0.5
const MAX_STEPS = 1200

const width = new Float32Array(MAX_STEPS)
const inverse = new Float32Array(MAX_STEPS)
const centre = new Float32Array(MAX_STEPS)
const strand = new Float32Array(MAX_STEPS)
const knot = new Float32Array(MAX_STEPS)
const fall = new Float32Array(MAX_STEPS)

export interface JetFrame {
  cx: number
  cy: number
  ux: number
  uy: number
  /* Pixels per M. */
  scale: number
  shadowPx: number
  strength: number
  time: number
}

function halfWidth(z: number, from: number): number {
  return JET.throat + JET.open * Math.pow(Math.max(0, z - from), JET.power)
}

export function drawJet(fb: Framebuffer, f: JetFrame, front: boolean): void {
  const S = f.scale
  const sign = front ? 1 : -1
  const from = front ? JET.front : JET.back
  const start = front ? JET.front * S : f.shadowPx + 0.5
  const end = JET.end * S
  const step = Math.max(STEP_PX, (end - start) / (MAX_STEPS - 2))
  const count = Math.min(MAX_STEPS, Math.ceil((end - start) / step) + 1)
  const t = f.time / CALM_S
  const share = f.strength * (front ? 1 : JET.backShare)
  let half = 0
  for (let k = 0; k < count; k++) {
    const z = (start + (k + 0.5) * step) / S
    const w = halfWidth(z, from)
    width[k] = 1 / w
    inverse[k] = 1 / (w + 0.5 / S)
    centre[k] = WOBBLE.share * w * sinTurn(((z * WOBBLE.perZ) / TAU - t) * TURN)
    strand[k] = STRAND.swing * sinTurn(((z * STRAND.perZ) / TAU - t * STRAND.turns) * TURN)
    knot[k] = KNOT.light * bell((wrap01(z * KNOT.perZ - t * KNOT.runs) - 0.5) / KNOT.along)
    fall[k] = (share / (1 + z / JET.fadeZ)) * (1 - ease01(JET.fadeFrom, 1, z / JET.end))
    half = Math.max(half, (w + 0.5 / S + Math.abs(centre[k])) * S)
  }
  const inv = 1 / S
  overStrip(fb, { cx: f.cx, cy: f.cy, ux: f.ux * sign, uy: f.uy * sign, from: start, to: end, half }, (o, x, y, along, across) => {
    const k = Math.min(count - 1, Math.max(0, ((along - start) / step) | 0))
    const a = across * inv
    const q = Math.abs(a - centre[k]) * inverse[k]
    if (q > 1) {
      return
    }
    const u = a * width[k]
    const strands = Math.max(bell((u - strand[k]) / STRAND.width), bell((u + strand[k]) / STRAND.width) * STRAND.second)
    const v = fall[k] * (bell(q / HEART) + STRAND.light * strands + knot[k] * bell(q / KNOT.across) + SKIRT * (1 - q))
    if (v < CUT.from + CUT.span * thr(x + 1, y + 2)) {
      return
    }
    litAt(fb, o, band(JET_GAS, v * 0.95, x, y), EMIT * Math.min(1, v))
  })
}
