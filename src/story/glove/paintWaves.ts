import { TAU } from '../base/math'
import type { Screen } from '../base/screen'
import { seenAt, type Bench } from '../hands/bench'
import type { Cell, Here } from '../land/here'
import { NearScreen } from '../land/near/nearScreen'
import { ringOf, spark } from '../land/near/rings'
import { LIGHT, WAVE, WHITE } from './glove.constants'
import { nearWave } from './near/nearWave'
import type { Palm } from './palm'
import { sightOf, type Wave } from './wave'

/* What was behind the air is seen a little shifted through it. */
function bent(p: Screen, i: number, j: number, dx: number, dy: number, light: number): void {
  const x = Math.round(i + dx)
  const y = Math.round(j + dy)
  if (x < 0 || y < 0 || x >= p.w || y >= p.h) {
    return
  }
  const o = (y * p.w + x) * 4
  p.set(i, j, p.px[o] + 26 * light, p.px[o + 1] + 40 * light, p.px[o + 2] + 44 * light)
}

const BOWS = [[8, 0.5], [16, 0.26]] as const

/* A bow of air, thickest and brightest in its middle, that shifts what one sees through it. */
export function paintWave(p: Screen, w: Wave, here: Here): void {
  const x = here.x(w.x)
  const y = here.flat(w.y)
  const fades = w.gone <= w.far ? 1 : Math.max(0, 1 - (w.gone - w.far) / WAVE.past)
  const half = (WAVE.half + WAVE.more * w.share) * Math.min(1, 0.45 + w.gone / 70)
  p.glow(x - w.ux * 4, y - w.uy * 4, half * 1.5, LIGHT, 0.34 * fades, 5)
  if (p instanceof NearScreen && p.fine > 1) {
    nearWave(p, w, { x, y, half, fades })
    return
  }
  const nx = -w.uy
  const ny = w.ux
  const n = Math.ceil(half * 2.4)
  for (let k = -n; k <= n; k++) {
    const a = k / n
    const back = a * a * half * WAVE.hangs
    const cx = x + nx * a * half - w.ux * back
    const cy = y + ny * a * half - w.uy * back
    const thick = WAVE.thick * (1 - a * a) + 1
    for (let q = 0; q < thick; q++) {
      const i = Math.floor(cx - w.ux * q)
      const j = Math.floor(cy - w.uy * q)
      const f = (1 - q / thick) * fades
      bent(p, i, j, w.ux * WAVE.bends * f, w.uy * WAVE.bends * f, f)
    }
    const edge = (1 - Math.abs(a) ** 3) * fades
    for (let q = 0; q < 3; q++) {
      const c = q < 2 ? WHITE : LIGHT
      p.add(cx - w.ux * q, cy - w.uy * q, c[0], c[1], c[2], edge * (1 - q * 0.25))
    }
    /* Two fainter bows run behind the first. */
    for (const [q, a2] of BOWS) {
      p.add(cx - w.ux * q, cy - w.uy * q, LIGHT[0], LIGHT[1], LIGHT[2], edge * a2)
    }
    if (k % 5 === 0) {
      p.beam(cx - w.ux * 6, cy - w.uy * 6, cx - w.ux * (12 + 10 * w.share), cy - w.uy * (12 + 10 * w.share), LIGHT, 0.16 * edge)
    }
  }
}

const DOTS = 13

/* Where it would go: a bow of small lights to the place, and a ring there. The more light in the palm, the clearer. */
function paintAhead(p: Screen, palm: Palm, bench: Bench): void {
  const target = palm.charge?.target ?? palm.aimed
  const to = target === null || (palm.charge !== null && palm.share <= 0) ? null : palm.goes(target, palm.charge === null ? 1 : Math.max(0.55, palm.share))
  if (target === null || to === null) {
    return
  }
  const { here } = bench
  const from = sightOf(bench, target)
  const clear = palm.charge === null ? 0.5 : 0.65 + palm.share * 0.35
  const end = { x: to.col, y: seenAt(here, to) }
  const high = (target.seen === undefined ? 14 : 20) + Math.hypot(end.x - from.x, end.y - from.y) * (target.seen === undefined ? 0.16 : 0.45)
  for (let k = 1; k < DOTS; k++) {
    const f = (k + ((palm.t * 1.6) % 1) - 0.5) / DOTS
    const x = here.x(from.x + (end.x - from.x) * f)
    const y = here.flat(from.y + (end.y - from.y) * f - 4 * high * f * (1 - f))
    if (p.fine > 1) {
      spark(p, x, y, WHITE, clear)
      continue
    }
    p.add(x, y, ...WHITE, clear * 0.9)
    p.add(x + 1, y, ...LIGHT, clear * 0.5)
  }
  ring(p, here, to, 8, clear, palm.t)
}

function ring(p: Screen, here: Here, at: Cell, r: number, a: number, t: number): void {
  const x = here.x(at.col)
  const y = here.y(at.row, at.col)
  if (p.fine > 1) {
    ringOf(p, { x, y, rx: r, ry: r * 0.6, dashes: 4, much: 0.7, turned: t * 0.8 }, WHITE, a * 0.9)
    return
  }
  for (let k = 0; k < 40; k++) {
    if (k % 10 < 7) {
      const b = (k / 40) * TAU + t * 0.8
      p.add(x + Math.cos(b) * r, y + Math.sin(b) * r * 0.6, ...WHITE, a * 0.9)
    }
  }
}

/* Over everything that stands there: what flies is lit by itself. */
export function paintPushes(p: Screen, palm: Palm, bench: Bench): void {
  if (!palm.worn) {
    return
  }
  paintAhead(p, palm, bench)
  for (const w of palm.waves) {
    paintWave(p, w, bench.here)
  }
}
