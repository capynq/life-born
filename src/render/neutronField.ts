import type { Framebuffer } from './framebuffer'
import { poleOf, toScreen, type NsFrame, type Vec } from './neutronFrame'
import { C } from './palette'
import { FIELD_LIGHT } from './remnant.constants'
import { band, bell, ease01, lit, TAU, thr, wrap01 } from './remnantPaint'

/* The magnetic field, drawn along dipole lines r = L sin^2(theta) that turn with the star: a pulsar's six thin petals on two shells, and a magnetar's bright nested arcs, seen edge on so the two wings always read, with hot gas running along them; in turn one outer arc of each wing swells and lets go. */

const SHELLS = [
  { size: 2.7, twist: 0, near: C.cyan },
  { size: 4.2, twist: 0.4, near: C.teal },
] as const
const PETALS = 6
const LOOP = { stepsPerPx: 3.6, near: 0.85, far: 0.6 }
const LOOP_BAND: readonly [number, number] = [2, 3.2]
const WING_BAND: readonly [number, number] = [1.6, 3.4]
const WING_SMALL_R = 1.6
const FAT_FROM = 6
const WING = { stepsPerPx: 3.2, cut: 0.16, span: 0.12, emit: 0.3, runs: 4, beats: 2 }
const SIDE_LEAN = 0.75

const p: Vec = [0, 0, 0]

export function drawFieldLoops(fb: Framebuffer, f: NsFrame, strength: number, near: boolean): void {
  const share = strength * ease01(LOOP_BAND[0], LOOP_BAND[1], f.R) * (near ? LOOP.near : LOOP.far)
  if (share <= 0) {
    return
  }
  const m = poleOf(f)
  const [e1x, e1y] = [-Math.sin(f.phase), Math.cos(f.phase)]
  const e2: Vec = [-m[2] * e1y, m[2] * e1x, m[0] * e1y - m[1] * e1x]
  const hidden = f.R * f.R
  for (const shell of SHELLS) {
    const L = f.R * shell.size
    const t0 = Math.asin(Math.sqrt(1 / shell.size))
    const steps = Math.ceil(L * LOOP.stepsPerPx)
    for (let i = 0; i <= steps; i++) {
      const th = t0 + (Math.PI - 2 * t0) * (i / steps)
      const s = Math.sin(th)
      const out = L * s * s * s
      const up = L * s * s * Math.cos(th)
      for (let j = 0; j < PETALS; j++) {
        const a = (j / PETALS) * TAU + shell.twist
        const c1 = out * Math.cos(a)
        const c2 = out * Math.sin(a)
        toScreen(f, e1x * c1 + e2[0] * c2 + m[0] * up, e1y * c1 + e2[1] * c2 + m[1] * up, e2[2] * c2 + m[2] * up, p)
        if (p[2] > 0 !== near || (!near && p[0] * p[0] + p[1] * p[1] < hidden)) {
          continue
        }
        const x = Math.floor(f.cx + p[0])
        const y = Math.floor(f.cy + p[1])
        if (share > thr(x, y)) {
          lit(fb, x, y, near ? shell.near : C.indigo, 0)
        }
      }
    }
  }
}

interface Arc {
  size: number
  turn: number
  light: number
  lead: number
  fat: boolean
}

/* The arcs of one moment: two steady pairs, four thin ones between them, and the outer pair, one swelling while the other lets go. `big` is how much of the full set a star this size has room for. */
function arcsAt(t: number, big: number, fat: boolean): Arc[] {
  const beat = wrap01(t * WING.beats)
  const turn = Math.floor(t * WING.beats) & 1
  const out: Arc[] = []
  for (const side of [0, 1]) {
    const az = side * Math.PI
    const mine = turn === side
    out.push({ size: 2.1, turn: az, light: 0.78, lead: 0.1 + side * 0.3, fat })
    if (big > 0) {
      out.push({ size: 3.3, turn: az, light: 0.6 * big, lead: 0.45 + side * 0.2, fat })
      out.push({ size: 2.7, turn: az - SIDE_LEAN, light: 0.34 * big, lead: 0.7 - SIDE_LEAN, fat: false })
      out.push({ size: 2.7, turn: az + SIDE_LEAN, light: 0.34 * big, lead: 0.7 + SIDE_LEAN, fat: false })
    }
    const outer = 4.2 + 0.7 * big
    out.push({ size: outer + (mine ? 0.9 * big * beat * beat : 0), turn: az, light: mine ? 0.42 + 0.5 * beat : 0.42, lead: 0.8 + side * 0.4, fat: fat && mine })
    if (!mine && beat < 0.8) {
      out.push({ size: outer + 0.9 * big + beat * (2 + 1.2 * big), turn: az, light: 0.95 * (1 - beat / 0.8), lead: 0.2, fat: fat && beat < 0.4 })
    }
  }
  return out
}

export function drawFieldWings(fb: Framebuffer, f: NsFrame, strength: number, near: boolean): void {
  const pole = poleOf(f)
  const m = toScreen(f, pole[0], pole[1], pole[2], [0, 0, 0])
  const flat = Math.hypot(m[0], m[1]) || 1
  const e1: Vec = [-m[1] / flat, m[0] / flat, 0]
  const e2: Vec = [-m[2] * e1[1], m[2] * e1[0], m[0] * e1[1] - m[1] * e1[0]]
  const R = Math.max(WING_SMALL_R, f.R)
  const hidden = f.R * f.R
  const fatX = Math.abs(e1[0]) > 0.7 ? 0 : 1
  for (const arc of arcsAt(f.t, ease01(WING_BAND[0], WING_BAND[1], f.R), f.R > FAT_FROM)) {
    const t0 = Math.asin(Math.sqrt(1 / arc.size))
    const steps = Math.ceil(arc.size * R * WING.stepsPerPx)
    const c1 = Math.cos(arc.turn)
    const c2 = Math.sin(arc.turn)
    const base = arc.light * strength
    const hot = 0.42 * Math.min(1, arc.light * 1.6) * strength
    for (let i = 0; i <= steps; i++) {
      const q = i / steps
      const s = Math.sin(t0 + (Math.PI - 2 * t0) * q)
      const r = arc.size * R * s * s
      const out = r * s
      const up = r * Math.cos(t0 + (Math.PI - 2 * t0) * q)
      if (e2[2] * out * c2 + m[2] * up > 0 !== near) {
        continue
      }
      const dx = e1[0] * out * c1 + e2[0] * out * c2 + m[0] * up
      const dy = e1[1] * out * c1 + e2[1] * out * c2 + m[1] * up
      if (!near && dx * dx + dy * dy < hidden) {
        continue
      }
      const x = Math.floor(f.cx + dx)
      const y = Math.floor(f.cy + dy)
      const v = base * (1 - 0.35 * Math.sin(Math.PI * q)) + hot * bell((wrap01(q * 2 - f.t * WING.runs + arc.lead) - 0.5) / 0.12)
      if (v < WING.cut + WING.span * thr(x, y)) {
        continue
      }
      lit(fb, x, y, band(FIELD_LIGHT, v, x, y), WING.emit * v)
      if (arc.fat) {
        lit(fb, x + fatX, y + 1 - fatX, band(FIELD_LIGHT, v - 0.14, x + fatX, y + 1 - fatX), (WING.emit / 2) * v)
      }
    }
  }
}
