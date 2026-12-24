import { hash32 } from '../../sim/rng'
import { edgeInk, fillInk, washInk } from '../civInk'
import { C } from '../palette'
import type { Family } from '../ships/family'
import { METAL } from '../ships/inks'
import { BREAK_X, BREAK_Y, GONE_OF_8, PIECE_OF, SQUASH, STATE, WINDOWS_FROM } from './stations.constants'

/* The pen a station is drawn with (LB-143), into a picture of its own, in pixels from its middle, y down. Every part takes its light from the star's side, so the far side of the whole is in shade. */

/* A dock's outer edge, from the corner of the picture's middle pixel. */
export interface Dock {
  x: number
  y: number
  /* The way out of it: a ship lies along it, its bow in. */
  dx: number
  dy: number
}

const TAU = 2 * Math.PI
const SHADE_FROM = -0.12

export class StationPen {
  readonly half: number
  readonly side: number
  /* A palette index, or -1 for nothing. */
  readonly ink: Int16Array
  readonly lamps: number[] = []
  readonly docks: Dock[] = []
  readonly trim: readonly number[]
  private readonly metal: readonly number[]

  constructor(
    readonly w: number,
    private readonly family: Family,
    private readonly state: number,
    private readonly seed: number,
    /* The star's bearing, whether the world hides it, and how far the wheels have turned. */
    private readonly lx: number,
    private readonly ly: number,
    private readonly night: boolean,
    private readonly turn: number,
  ) {
    this.half = Math.ceil(w * 0.8) + 3
    this.side = 2 * this.half + 1
    this.ink = new Int16Array(this.side * this.side).fill(-1)
    const { hue } = family
    this.metal = METAL[family.metal]
    this.trim = this.dead ? [C.slate, C.navy, C.navy] : night ? [fillInk(hue), washInk(hue), washInk(hue)] : [edgeInk(hue), fillInk(hue), washInk(hue)]
  }

  private get dead(): boolean {
    return this.state !== STATE.live
  }

  /* The metal at (x, y): `tone` 0 lit to 3 shaded, one darker on the side away from the star, in the world's shadow and once it is dead. */
  tone(tone: number, x: number, y: number): number {
    const away = x * this.lx + y * this.ly < SHADE_FROM * this.w ? 1 : 0
    return this.metal[Math.min(3, tone + away + (this.night || this.dead ? 1 : 0))]
  }

  dot(x: number, y: number, ink: number): number {
    let i = Math.floor(this.half + 0.5 + x)
    let j = Math.floor(this.half + 0.5 + y)
    if (this.state === STATE.broken) {
      /* It came apart along a slant, the halves drifted, and some of it is gone. */
      const side = x * 0.9 + y * 0.5 > this.w * 0.04 ? 1 : -1
      i += Math.round(side * this.w * BREAK_X)
      j -= Math.round(side * this.w * BREAK_Y)
      const piece = Math.max(2, Math.round(this.w / PIECE_OF))
      if ((hash32(this.seed, (Math.floor(x / piece) + 64) * 128 + Math.floor(y / piece) + 64) & 7) < GONE_OF_8) {
        return -1
      }
    }
    if (i < 0 || j < 0 || i >= this.side || j >= this.side) {
      return -1
    }
    this.ink[j * this.side + i] = ink
    return j * this.side + i
  }

  metalDot(tone: number, x: number, y: number): void {
    this.dot(x, y, this.tone(tone, x, y))
  }

  /* A light that is always on while people live there. */
  lamp(x: number, y: number, ink: number = C.starYellow): void {
    const at = this.dot(x, y, this.dead ? C.navy : ink)
    if (at >= 0 && !this.dead) {
      this.lamps.push(at)
    }
  }

  /* A window: lit at night, plain by day. */
  window(x: number, y: number, ink: number = C.starYellow): void {
    if (this.night || this.dead) {
      this.lamp(x, y, ink)
    } else {
      this.dot(x, y, C.steel)
    }
  }

  box(x0: number, y0: number, w: number, h: number, inks: readonly number[]): void {
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const t = w === 1 ? 0.5 : i / (w - 1)
        const s = this.lx > 0 ? 1 - t : t
        this.dot(x0 + i, y0 + j, inks[s < 0.3 ? 0 : s < 0.72 ? 1 : 2])
      }
    }
  }

  metals(): readonly number[] {
    const k = this.night || this.dead ? 1 : 0
    return [this.metal[k], this.metal[k + 1], this.metal[k + 2]]
  }

  mast(top: number, bottom: number, w: number): void {
    this.box(-w / 2, top, Math.max(1, Math.round(w)), Math.max(1, Math.round(bottom - top)), this.metals())
  }

  /* Panels between two heights, from column x0. */
  panels(x0: number, y0: number, w: number, h: number): void {
    const [seam, top, face] = this.dead ? [C.navy, C.slate, C.slate] : this.night ? [C.navy, C.oceanMid, C.oceanMid] : [C.oceanMid, C.oceanShallow, C.ocean]
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        this.dot(x0 + i, y0 + j, w >= 4 && i % 3 === 2 ? seam : j === 0 ? top : face)
      }
    }
  }

  strut(x0: number, y0: number, x1: number, y1: number, tone = 2): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n
      const y = y0 + ((y1 - y0) * i) / n
      this.metalDot(tone, x, y)
    }
  }

  /* A place a ship ties up at, with its light: `dy` 1 hangs below, -1 stands above. */
  dock(x: number, y: number, ink: number, dy = 1): void {
    this.lamp(x, y, ink)
    this.docks.push({ x: Math.floor(x + 0.5) + 0.5, y: Math.floor(y + 0.5) + 0.5 + dy, dx: 0, dy })
  }

  /* Two arms from the mast with a dock at each tip, and more between. */
  arms(y: number, reach: number, docks: number): void {
    const n = Math.round(reach)
    this.strut(-n, y, n, y)
    for (let k = docks - 1; k >= 0; k--) {
      for (const s of [-1, 1]) {
        const x = s * Math.round(reach * ((k + 1) / docks))
        this.metalDot(1, x, y + 1)
        this.dock(x, y + 2, k % 2 === 0 ? C.starYellow : C.cyan)
      }
    }
  }

  /* A wheel's rim at an angle, 1 at its widest: round, six-sided, scalloped or a square on its corner, by the family. */
  private rim(upright: boolean, a: number): number {
    const sided = (n: number): number => Math.cos(Math.PI / n) / Math.cos((((a % (TAU / n)) + TAU / n) % (TAU / n)) - Math.PI / n)
    const kind = upright ? 0 : this.family.body % 4
    return kind === 0 ? 1 : kind === 1 ? sided(6) : kind === 2 ? 0.94 + 0.06 * Math.cos(8 * a) : sided(4)
  }

  /* The near or the far half of a wheel round (x0, y0), lying flat or standing upright. */
  wheel(x0: number, y0: number, r: number, thick: number, front: boolean, upright = false): void {
    const steps = Math.ceil(r * TAU * 1.4)
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * TAU
      if (Math.sin(a) >= 0 !== front) {
        continue
      }
      const q = r * this.rim(upright, a)
      const u = Math.cos(a) * q
      const v = Math.sin(a) * q * SQUASH
      for (let t = 0; t < thick; t++) {
        const x = upright ? x0 + v + t : x0 + u
        const y = upright ? y0 + u : y0 + v + t
        this.metalDot(!front ? 3 : t === 0 ? 0 : t === thick - 1 ? 2 : 1, x, y)
      }
    }
    if (r < WINDOWS_FROM) {
      return
    }
    const lights = Math.max(6, Math.round(r * 1.1))
    for (let k = 0; k < lights; k++) {
      const a = TAU * ((k + 0.3) / lights + this.turn)
      if (Math.sin(a) >= 0 === front && hash32(this.seed, k) % 5 !== 0) {
        const q = r * this.rim(upright, a)
        const u = Math.cos(a) * q
        const v = Math.sin(a) * q * SQUASH + (thick > 1 ? 1 : 0)
        this.window(upright ? x0 + v : x0 + u, upright ? y0 + u : y0 + v, front ? C.starYellow : C.starOrange)
      }
    }
  }

  spokes(x0: number, y0: number, r: number, upright = false): void {
    for (let k = 0; k < 4; k++) {
      const a = TAU * (k / 4 + this.turn)
      const u = Math.cos(a) * r
      const v = Math.sin(a) * r * SQUASH
      this.strut(x0, y0, x0 + (upright ? v : u), y0 + (upright ? u : v))
    }
  }

  /* A ball lit from the star's side, with a belt in the people's colour. */
  ball(r: number): void {
    const n = Math.ceil(r)
    for (let j = -n; j <= n; j++) {
      for (let i = -n; i <= n; i++) {
        const d = (i * i + j * j) / (r * r)
        if (d > 1) {
          continue
        }
        const lit = this.night ? 0.3 : Math.sqrt(1 - d) * 0.45 + (i * this.lx + j * this.ly) / (r * 1.6) + 0.25
        const belt = r >= 3 && Math.abs(j - r * 0.1) < Math.max(0.6, r * 0.18)
        const step = lit > 0.85 ? 0 : lit > 0.5 ? 1 : lit > 0.2 ? 2 : 3
        this.dot(i, j, belt ? this.trim[Math.max(0, step - 1)] : this.metal[Math.min(3, step + (this.dead ? 1 : 0))])
      }
    }
    for (let k = 0; r >= 3 && k < Math.round(r); k++) {
      const h = hash32(this.seed, 40 + k)
      this.window(((h & 255) / 255 - 0.5) * r * 1.2, (((h >>> 8) & 255) / 255 - 0.6) * r * 1.1)
    }
  }
}
