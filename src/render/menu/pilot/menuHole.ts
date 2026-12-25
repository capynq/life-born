import { hash32 } from '../../../sim/rng'
import { B_CRIT, bracket, orbitTable, uAt, type OrbitTable } from '../../closeHoleOrbit'
import { BAYER4 } from '../../dither'
import type { Framebuffer } from '../../framebuffer'
import { C, PALETTE_RGB } from '../../palette'
import { DISC, FIRE, FIRE_GLOW, FIRE_REST, FIRE_WAKE, GAS_CYCLE_S, GAS_NETS, GAS_RATE, RING_GLOW } from './menuHole.constants'

const TAU = Math.PI * 2
const UNIT = 1 / 4294967296
const { rows: ROWS, turn: TURN } = DISC
const MASK = TURN - 1
const LOG_IN = Math.log(DISC.inner)
const LOG_ALL = Math.log(DISC.outer / DISC.inner)
const TOP = FIRE.length - 1
/* A cell with no gas before it. */
const NONE = 255
/* The gas flows slowly: each frame works out one cell in so many anew. */
const TURNS = 3

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
const ease = (q: number): number => q * q * (3 - 2 * q)
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

const RADIUS = Float32Array.from({ length: ROWS }, (_, k) => Math.exp(LOG_IN + ((k + 0.5) / ROWS) * LOG_ALL))
/* By the radius: the light of the gas, how much of it there is, how deep its threads are, and how fast it goes round. */
const FLUX = RADIUS.map((r) => 0.7 - 0.62 * Math.log10(r / 6.6) - 0.4 * smooth(6.9, DISC.inner, r) - 0.16 * smooth(11, 26, r))
const THICK = RADIUS.map((r) => 1.35 - 1.4 * smooth(8.5, 16, r) - 0.75 * smooth(15, 28, r) - 1.35 * smooth(6.6, DISC.inner, r))
const GRAIN = RADIUS.map((r) => 0.42 + 0.1 * smooth(8, 16, r))
const RATE = RADIUS.map((r) => GAS_RATE * Math.pow(r / 6, -1.5))

/* The gas as it lies, the same for a hole of any size. */
export function bakeGas(): Float32Array {
  const nets = GAS_NETS.map((n, s) => ({ ...n, net: Float32Array.from({ length: (n.rows + 2) * n.turns }, (_, k) => hash32(k, 50 + s) * UNIT - 0.5) }))
  const out = new Float32Array(ROWS * TURN)
  for (let a = 0; a < ROWS; a++) {
    for (const n of nets) {
      const x = (a / ROWS) * n.rows
      const i = Math.floor(x)
      const p = ease(x - i)
      const o = i * n.turns
      for (let t = 0; t < TURN; t++) {
        const y = ((t / TURN + (a / ROWS) * n.wind) % 1) * n.turns
        const j = Math.floor(y)
        const q = ease(y - j)
        const m = (j + 1) % n.turns
        out[a * TURN + t] += mix(mix(n.net[o + j], n.net[o + m], q), mix(n.net[o + n.turns + j], n.net[o + n.turns + m], q), p) * n.share
      }
    }
  }
  return out
}

/* One place of the picture where a ray meets the gas: first from the front, then by way of the far side. */
interface Cells {
  x: Int16Array
  y: Int16Array
  row: Int16Array
  turn: Uint16Array
  light: Float32Array
  row2: Int16Array
  turn2: Uint16Array
  light2: Float32Array
}

/* A hole of one size, seen from one side: where every ray goes is worked out once, and a frame only lets the gas flow. */
export class MenuHole {
  private readonly cells: Cells
  private readonly ringX: number[] = []
  private readonly ringY: number[] = []
  private readonly ringInk: number[] = []
  /* What each cell shows by now, and how much it glows. */
  private readonly inks: Uint8Array
  private readonly glows: Float32Array
  private turnOf = -1
  private readonly turnA = new Int32Array(ROWS)
  private readonly turnB = new Int32Array(ROWS)

  constructor(readonly shadow: number, private readonly gas: Float32Array) {
    this.cells = this.trace(orbitTable())
    this.inks = new Uint8Array(this.cells.x.length).fill(NONE)
    this.glows = new Float32Array(this.cells.x.length)
    this.traceRing()
  }

  private trace(orbits: OrbitTable): Cells {
    const m = this.shadow / B_CRIT
    const reach = Math.ceil((DISC.outer + 2) * m)
    const c = Math.cos(DISC.tilt)
    const s = Math.sin(DISC.tilt)
    const cosI = Math.cos(DISC.inclination)
    const sinI = Math.sin(DISC.inclination)
    const found: number[][] = [[], [], [], [], [], [], [], []]
    const at = { row: -1, turn: 0, light: 0 }
    const meet = (u: number, phi: number, sinPsi: number, cosPsi: number, a: number): void => {
      at.row = -1
      const q = u > 0 ? (Math.log(1 / u) - LOG_IN) / LOG_ALL : -1
      if (q < 0 || q >= 1) {
        return
      }
      at.row = Math.floor(q * ROWS)
      const sp = Math.sin(phi)
      const angle = Math.atan2(-Math.cos(phi) * sinI + sp * sinPsi * cosI, sp * cosPsi)
      at.turn = Math.floor((((angle / TAU) % 1) + 1) * TURN) & MASK
      at.light = FLUX[at.row] - 1.15 * Math.log10(Math.max(0.2, 1 + Math.pow(u, 1.5) * a * sinI))
    }
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        const a = ((x + 0.5) * c + (y + 0.5) * s) / m
        const up = ((x + 0.5) * s - (y + 0.5) * c) / m
        const b = Math.hypot(a, up)
        if (b > DISC.outer + 2) {
          continue
        }
        const k = bracket(orbits, b)
        const w = clamp((b - orbits.b[k]) / (orbits.b[k + 1] - orbits.b[k]), 0, 1)
        const phi = Math.atan2(cosI, (-up / b) * sinI)
        meet(uAt(orbits, k, w, phi), phi, up / b, a / b, a)
        const { row, turn, light } = at
        meet(uAt(orbits, k, w, phi + Math.PI), phi + Math.PI, up / b, a / b, a)
        if (row >= 0 || at.row >= 0) {
          const place = [x, y, row, turn, light, at.row, at.turn, at.light - 0.06]
          place.forEach((v, n) => found[n].push(v))
        }
      }
    }
    return {
      x: Int16Array.from(found[0]), y: Int16Array.from(found[1]),
      row: Int16Array.from(found[2]), turn: Uint16Array.from(found[3]), light: Float32Array.from(found[4]),
      row2: Int16Array.from(found[5]), turn2: Uint16Array.from(found[6]), light2: Float32Array.from(found[7]),
    }
  }

  private traceRing(): void {
    const { shadow } = this
    const c = Math.cos(DISC.tilt)
    const reach = Math.ceil(shadow) + 2
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        const b = Math.hypot(x + 0.5, y + 0.5)
        if (Math.abs(b - shadow) < 0.55) {
          const side = ((x + 0.5) * c) / shadow
          this.ringX.push(x)
          this.ringY.push(y)
          this.ringInk.push(FIRE[Math.round(clamp(0.78 - 0.34 * side, 0.4, 0.98) * TOP)])
        }
      }
    }
  }

  /* `wake` 0 to 1: how far the card is awake. `size` 1 to 0: it is drawn in to its middle, with no new trace. */
  draw(fb: Framebuffer, cx: number, cy: number, time: number, wake: number, size = 1): void {
    const { shadow, ringX, ringY, ringInk } = this
    const x0 = Math.round(cx)
    const y0 = Math.round(cy)
    const inner = shadow * size - 0.4
    for (let y = -Math.ceil(inner); y <= inner; y++) {
      const half = Math.sqrt(Math.max(0, inner * inner - (y + 0.5) * (y + 0.5)))
      for (let x = Math.ceil(-half - 0.5); x < half - 0.5; x++) {
        fb.set(x0 + x, y0 + y, C.void)
      }
    }
    for (let k = 0; k < ringX.length; k++) {
      const x = x0 + Math.round(ringX[k] * size)
      const y = y0 + Math.round(ringY[k] * size)
      fb.set(x, y, ringInk[k])
      fb.emit(x, y, ringInk[k], RING_GLOW * size)
    }
    if (this.turnOf < 0) {
      this.flow(time, wake, 0, 1)
    }
    this.turnOf = (this.turnOf + 1) % TURNS
    this.flow(time, wake, this.turnOf, TURNS)
    this.lay(fb, x0, y0, size)
  }

  private lay(fb: Framebuffer, x0: number, y0: number, size: number): void {
    const { inks, glows } = this
    const { x, y } = this.cells
    const { width, height, pixels, emissive } = fb
    const gain = (FIRE_GLOW.gain * size * size) / 255
    for (let k = 0; k < x.length; k++) {
      const ink = inks[k]
      if (ink === NONE) {
        continue
      }
      const px = size < 1 ? x0 + Math.round(x[k] * size) : x0 + x[k]
      const py = size < 1 ? y0 + Math.round(y[k] * size) : y0 + y[k]
      if (px < 0 || py < 0 || px >= width || py >= height) {
        continue
      }
      const o = py * width + px
      pixels[o] = ink
      if (glows[k] > 0) {
        const much = glows[k] * gain
        emissive[o * 3] += PALETTE_RGB[ink * 3] * much
        emissive[o * 3 + 1] += PALETTE_RGB[ink * 3 + 1] * much
        emissive[o * 3 + 2] += PALETTE_RGB[ink * 3 + 2] * much
      }
    }
  }

  /* Every `step`th cell from the `from`th on, as the gas lies now. */
  private flow(time: number, wake: number, from: number, step: number): void {
    const { x, y, row, turn, light, row2, turn2, light2 } = this.cells
    const { turnA, turnB } = this
    const { gas, inks, glows } = this
    const t = time / GAS_CYCLE_S
    const qa = t - Math.floor(t)
    const qb = t + 0.5 - Math.floor(t + 0.5)
    const sa = hash32(Math.floor(t), 1) & MASK
    const sb = hash32(Math.floor(t + 0.5), 2) & MASK
    for (let k = 0; k < ROWS; k++) {
      const n = RATE[k] * GAS_CYCLE_S * TURN
      turnA[k] = Math.round((qa - 0.5) * n + sa)
      turnB[k] = Math.round((qb - 0.5) * n + sb)
    }
    const share = 1 - Math.abs(2 * qa - 1)
    const norm = 1 / Math.hypot(share, 1 - share)
    const mixA = share * norm
    const mixB = (1 - share) * norm
    const lift = FIRE_REST + (FIRE_WAKE - FIRE_REST) * wake
    for (let k = from; k < x.length; k += step) {
      inks[k] = NONE
      const q = BAYER4[(y[k] & 3) * 4 + (x[k] & 3)]
      let r = row[k]
      let v = 0
      let cover = -9
      if (r >= 0) {
        const g = gas[r * TURN + ((turn[k] - turnA[r]) & MASK)] * mixA + gas[r * TURN + ((turn[k] - turnB[r]) & MASK)] * mixB
        cover = THICK[r] + g * 2.3
        v = light[k] + g * GRAIN[r]
      }
      if (cover < q * 0.42) {
        r = row2[k]
        if (r < 0) {
          continue
        }
        const g = gas[r * TURN + ((turn2[k] - turnA[r]) & MASK)] * mixA + gas[r * TURN + ((turn2[k] - turnB[r]) & MASK)] * mixB
        if (THICK[r] + g * 2.3 < q * 0.42) {
          continue
        }
        v = light2[k] + g * GRAIN[r]
      }
      v += lift
      v = clamp(v > 0.76 ? 0.76 + (v - 0.76) * 0.6 : v, 0, 0.9999)
      inks[k] = FIRE[Math.floor(v * TOP + 0.5 - (q - 0.5) * 0.62)]
      glows[k] = v - FIRE_GLOW.from
    }
  }
}
