import { clamp, hash, hex, mix, packed, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Dyes } from '../look/yard/inks'
import type { Spot } from '../plans/plan'
import { BAND, GREENS, LAMPLIGHT, LINE, WHEEL } from './alive.constants'

const NONE: RGB = [0, 0, 0]
const DARK: RGB = [24, 30, 52]
const SEAM: RGB = hex('#2b3046')
const HULL: readonly RGB[] = [hex('#6f7992'), hex('#8790a8'), hex('#9ca5ba')]
const JOINT: RGB = hex('#4a5169')
const SPOKE: RGB = hex('#30364c')
const SPOKE_LIT: RGB = hex('#4c556f')

const side = WHEEL.out * 2
const middle = (WHEEL.out + WHEEL.in) / 2
const STEPS = [1, 3, 9] as const
/* So many rows of it are measured in one step. */
const ROWS = 12
/* And so many columns or cells of its band painted. */
const COLUMNS = 96
const CELLS = 6000

interface Band { long: number; deep: number; by: readonly Uint32Array[] }

/* Whether a cabin is a garden: then its windows are green. */
const isGarden = (cabin: number): boolean => cabin % 4 === 2

/* The great wheel of a yard, seen from its side as it turns: cabins all round, their windows lit. What it looks like is painted once as a straight band; where each of its cells is on that band is known beforehand, so that turning it costs one look per cell. */
export class Wheel {
  ready = false
  /* For each cell of the ring: how far round it is, how deep in the band, how much light falls there, and 1. */
  private readonly map = new Uint32Array(side * side)
  private bands: Band[] = []
  private readonly now = { cx: 0, g: 1, shift: 0 }

  constructor(private readonly dyes: Dyes, private readonly salt: number) {}

  *make(sun: Spot): Generator<void> {
    const inks = new Float32Array(BAND.long * BAND.deep * 3)
    const glows = new Uint8Array(BAND.long * BAND.deep)
    for (let x = 0; x < BAND.long; x++) {
      this.column(x, inks, glows)
      if (x % COLUMNS === COLUMNS - 1) {
        yield
      }
    }
    for (const step of STEPS) {
      this.bands.push(yield* this.band(step, inks, glows))
    }
    for (let j = 0; j < side; j++) {
      this.measure(j, sun)
      if (j % ROWS === ROWS - 1) {
        yield
      }
    }
    this.ready = true
  }

  /* One column of the band: 0 is the floor, farthest out. */
  private column(x: number, inks: Float32Array, glows: Uint8Array): void {
    const wide = BAND.long / WHEEL.cabins
    const cabin = Math.floor(x / wide)
    const u = x - cabin * wide
    const joint = u < BAND.joint
    const { pane } = BAND
    const n = Math.floor((u - BAND.joint) / pane.every)
    const v = (u - BAND.joint) % pane.every
    const lit = hash(cabin * 40 + n, this.salt) > pane.dark
    const plate = Math.floor(u / BAND.plate) * 9 + cabin * 131
    const seam = Math.floor(u) % BAND.plate === BAND.joint
    const dye = cabin % 2 === 0 ? this.dyes.fill : this.dyes.mid
    for (let y = 0; y < BAND.deep; y++) {
      const o = y * BAND.long + x
      if (joint) {
        inks.set(y < 5 || y > BAND.deep - 6 ? NONE : Math.floor(u) % 3 === 1 ? SEAM : JOINT, o * 3)
      } else if (v >= 3 && v < 3 + pane.wide && y >= pane.from && y < pane.to && u < wide - 4) {
        const edge = v === 3 || v === 2 + pane.wide
        glows[o] = lit && !edge ? 1 : 0
        inks.set(edge ? SEAM : !lit ? DARK : isGarden(cabin) ? GREENS : LAMPLIGHT, o * 3)
      } else if (y >= 3 && y < 8) {
        inks.set(dye, o * 3)
      } else {
        inks.set(seam || y === 13 ? SEAM : HULL[Math.floor(hash(plate + (y > 13 ? 5 : 0), this.salt + 3) * 3)], o * 3)
      }
    }
  }

  /* The band in cells `step` times as large, once for each light. */
  private *band(step: number, inks: Float32Array, glows: Uint8Array): Generator<void, Band> {
    const [long, deep] = [Math.floor(BAND.long / step), Math.floor(BAND.deep / step)]
    const by: Uint32Array[] = []
    for (let k = 0; k < BAND.shades; k++) {
      const light = mix(0.2, 1.12, k / (BAND.shades - 1)) * WHEEL.dim
      const out = new Uint32Array(long * deep)
      for (let o = 0; o < out.length; o++) {
        const [x, y] = [(o % long) * step, Math.floor(o / long) * step]
        let [r, g, b] = [0, 0, 0]
        for (let q = 0; q < step * step; q++) {
          const at = (y + Math.floor(q / step)) * BAND.long + x + (q % step)
          const a = glows[at] === 1 ? 0.95 : light
          r += inks[at * 3] * a
          g += inks[at * 3 + 1] * a
          b += inks[at * 3 + 2] * (glows[at] === 1 ? a : mix(a, 1, 0.1))
        }
        const n = step * step
        out[o] = r + g + b < 3 * n ? 0 : packed(clamp(r / n, 0, 255), clamp(g / n, 0, 255), clamp(b / n, 0, 255))
        if (o % CELLS === CELLS - 1) {
          yield
        }
      }
      by.push(out)
      yield
    }
    return { long, deep, by }
  }

  private measure(j: number, sun: Spot): void {
    const y = j + 0.5 - WHEEL.out
    const long = Math.hypot(sun.x, sun.y) || 1
    for (let i = 0; i < side; i++) {
      const x = i + 0.5 - WHEEL.out
      const r = Math.sqrt(x * x + y * y)
      if (r >= WHEEL.out || r < WHEEL.in) {
        continue
      }
      const round = clamp((r - middle) / (BAND.deep / 2), -1, 1)
      const falls = (round * (x * sun.x + y * sun.y)) / (r * long)
      const light = clamp(0.4 + 0.52 * falls + 0.18 * Math.sqrt(1 - round * round))
      const col = Math.floor((Math.atan2(y, x) / TAU + 1) * BAND.long) % BAND.long
      this.map[j * side + i] = (1 | (Math.round(light * (BAND.shades - 1)) << 1) | (Math.min(BAND.deep - 1, Math.floor(WHEEL.out - r)) << 4) | (col << 9)) >>> 0
    }
  }

  /* X, Y: where the middle of the yard stands, `g` how large it is, `turn` how far the wheel has gone round, 0 to 1. */
  paint(s: Screen, X: number, Y: number, g: number, turn: number): void {
    const [cx, cy, R] = [X + WHEEL.x * g, Y + WHEEL.y * g, WHEEL.out * g]
    if (!this.ready || cx + R < 0 || cy + R < 0 || cx - R > s.w || cy - R > s.h) {
      return
    }
    this.spokes(s, cx, cy, g, turn)
    if (g < LINE.below) {
      this.line(s, cx, cy, g, turn)
      return
    }
    const r = WHEEL.in * g
    const n = g > 0.6 ? 0 : g > 0.24 ? 1 : 2
    const band = this.bands[n]
    this.now.cx = cx
    this.now.g = g
    this.now.shift = Math.floor((1 - turn) * BAND.long)
    for (let y = Math.max(0, Math.ceil(cy - R - 0.5)); y < Math.min(s.h, cy + R); y++) {
      const dy = y + 0.5 - cy
      const out = Math.sqrt(Math.max(0, R * R - dy * dy))
      const inner = Math.sqrt(Math.max(0, r * r - dy * dy))
      const row = clamp(Math.floor(dy / g + WHEEL.out), 0, side - 1) * side
      this.span(s, band, STEPS[n], y, cx - out, cx - inner, row)
      this.span(s, band, STEPS[n], y, cx + inner, cx + out, row)
    }
  }

  private span(s: Screen, { long, deep, by }: Band, step: number, y: number, from: number, to: number, row: number): void {
    const { now: { cx, g, shift } } = this
    const end = Math.min(s.w, to)
    for (let x = Math.max(0, Math.ceil(from - 0.5)); x < end; x++) {
      const m = this.map[row + clamp(Math.floor((x + 0.5 - cx) / g + WHEEL.out), 0, side - 1)]
      if (m === 0) {
        continue
      }
      const col = Math.min(long - 1, Math.floor((((m >>> 9) + shift) % BAND.long) / step))
      const c = by[(m >>> 1) & 7][Math.min(deep - 1, Math.floor(((m >>> 4) & 31) / step)) * long + col]
      if (c !== 0) {
        s.px32[y * s.w + x] = c
      }
    }
  }

  /* From afar: a thin ring, and on it the lights of its cabins on their way round. */
  private line(s: Screen, cx: number, cy: number, g: number, turn: number): void {
    const r = middle * g
    const n = Math.max(8, Math.ceil(TAU * r * 1.3))
    const { long, by } = this.bands[2]
    for (let k = 0; k < n; k++) {
      const w = (k / n) * TAU
      const [i, j] = [Math.cos(w), Math.sin(w)]
      const c = by[Math.round(clamp(0.55 - 0.3 * j + 0.2 * i) * 7)][long + (Math.floor((k / n + 1 - turn) * long) % long)]
      s.set(cx + i * r, cy + j * r, c & 255, (c >> 8) & 255, (c >> 16) & 255, LINE.share + 0.3)
    }
    for (let k = 0; k < WHEEL.cabins; k += g < 0.05 ? 3 : 1) {
      const w = ((k + 0.5) / WHEEL.cabins + turn) * TAU
      const c = isGarden(k) ? GREENS : LAMPLIGHT
      s.glow(cx + Math.cos(w) * r, cy + Math.sin(w) * r, 2 + 14 * g, c, 0.5, 4)
      s.ink(cx + Math.cos(w) * r, cy + Math.sin(w) * r, c)
    }
  }

  private spokes(s: Screen, cx: number, cy: number, g: number, turn: number): void {
    const wide = Math.max(1, 7 * g)
    for (let k = 0; k < WHEEL.spokes; k++) {
      const w = (k / WHEEL.spokes + turn) * TAU
      const [i, j] = [Math.cos(w), Math.sin(w)]
      for (let e = 0; e < wide; e++) {
        const d = e - (wide - 1) / 2
        const [ox, oy] = [cx - j * d, cy + i * d]
        s.stroke(ox + i * WHEEL.hub * g, oy + j * WHEEL.hub * g, ox + i * WHEEL.in * g, oy + j * WHEEL.in * g, e < wide / 2 ? SPOKE_LIT : SPOKE, g < LINE.below ? 0.6 : 1)
      }
    }
  }
}
