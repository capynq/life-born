import { clamp, hash, mix, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import { CORD, DEEP, GLOW, WIRE } from './near.constants'
import type { Lamp } from './light'
import type { Raster } from './raster'
import { across, down, near, type Turn } from './turn'

const GRAINS = WIRE.grains * 3

/* The wire torn out of her side: it swings after her turning, and now and then its end strikes a spark. */
export class LooseWire {
  /* The light its spark throws on her. */
  readonly lamp: Lamp = { at: [...WIRE.tip], much: 0 }
  /* It is there as long as her engine is hurt. */
  torn = 1
  private t = 0
  private next: number = WIRE.every
  private struck = 9
  private strikes = 0
  private readonly grains = Array.from({ length: GRAINS }, () => ({ at: [0, 0, 0] as [number, number, number], v: [0, 0, 0] as [number, number, number], age: 9 }))

  constructor(private readonly calm: boolean) {}

  step(dt: number, spin: number): void {
    this.t += dt
    this.struck += dt
    const swing = this.calm ? 0 : WIRE.swing
    const { at } = this.lamp
    at[0] = WIRE.tip[0] + Math.sin(this.t * 0.83) * swing - clamp(spin * 0.12, 0, 0.35)
    at[1] = WIRE.tip[1] + Math.sin(this.t * 0.61 + 2) * swing * 0.7
    at[2] = WIRE.tip[2] + Math.sin(this.t * 1.07 + 1) * swing
    this.next -= dt
    if (this.next <= 0) {
      this.strike()
    }
    const flash = Math.max(0, 1 - this.struck / WIRE.flashS)
    this.lamp.much = flash * (this.calm ? 0.9 : 2.6) * this.torn
    for (const g of this.grains) {
      g.age += dt
      for (let q = 0; q < 3; q++) {
        g.at[q] += g.v[q] * dt
        g.v[q] *= Math.exp(-dt * 1.4)
      }
    }
  }

  private strike(): void {
    const n = this.strikes++
    this.next = WIRE.every + WIRE.more * hash(n, 21)
    this.struck = 0
    for (let k = 0; k < WIRE.grains; k++) {
      const g = this.grains[(n * WIRE.grains + k) % GRAINS]
      const a = hash(n * 31 + k, 22) * TAU
      const v = 0.16 + 0.5 * hash(n * 31 + k, 23)
      g.at = [...this.lamp.at]
      g.v = [Math.cos(a) * v, Math.sin(a) * v * 0.8 + 0.1, (hash(n * 31 + k, 24) - 0.3) * 0.5]
      g.age = hash(n * 31 + k, 25) * WIRE.lifeS * 0.4
    }
  }

  paint(s: Screen, raster: Raster, t: Turn, x: number, y: number, size: number): void {
    if (this.torn <= 0) {
      return
    }
    const { root, bend } = WIRE
    const { at: tip } = this.lamp
    const n = Math.ceil(Math.max(WIRE.pieces, size * 0.9))
    const r = Math.max(0.5, size * CORD.thick)
    for (let k = 0; k <= n; k++) {
      const f = k / n
      const p: [number, number, number] = [0, 1, 2].map((q) => mix(mix(root[q], bend[q], f), mix(bend[q], tip[q], f), f)) as [number, number, number]
      /* It has lain coiled in her and keeps some of its bends. */
      const coil = CORD.curl * Math.sin(f * Math.PI)
      const a = f * CORD.turns + Math.sin(this.t * 0.7) * 0.3
      p[0] += Math.cos(a) * coil
      p[1] += Math.sin(a) * coil * 0.6
      p[2] += Math.sin(a) * coil
      const z = near(t, p)
      const at = size / (1 - z * DEEP)
      const px = x + across(t, p) * at
      const py = y + down(t, p) * at
      if (raster.at(px, py) > z) {
        continue
      }
      const end = f > 0.95
      if (r < 0.8) {
        s.ink(px, py, end ? CORD.end : CORD.lit)
        continue
      }
      s.disc(px, py, r, end ? CORD.end : CORD.dark)
      if (!end) {
        s.disc(px - r * 0.35, py - r * 0.35, r * 0.5, CORD.lit)
      }
    }
    this.sparks(s, raster, t, x, y, size)
  }

  private sparks(s: Screen, raster: Raster, t: Turn, x: number, y: number, size: number): void {
    const { at, much } = this.lamp
    if (much > 0.02) {
      const z = 1 - near(t, at) * DEEP
      s.glow(x + (across(t, at) * size) / z, y + (down(t, at) * size) / z, size * 0.3, GLOW.spark, Math.min(0.8, much * 0.3), 5)
    }
    const wide = Math.max(1, Math.round(size * 0.008))
    for (const g of this.grains) {
      const f = 1 - g.age / WIRE.lifeS
      if (f <= 0) {
        continue
      }
      const z = near(t, g.at)
      const px = x + (across(t, g.at) * size) / (1 - z * DEEP)
      const py = y + (down(t, g.at) * size) / (1 - z * DEEP)
      if (raster.at(px, py) > z) {
        continue
      }
      for (let k = 0; k < wide * wide; k++) {
        s.add(px + (k % wide), py + Math.floor(k / wide), 255, 130 + 110 * f, 60 + 120 * f * f, Math.min(1, 0.25 + f))
      }
    }
  }
}
