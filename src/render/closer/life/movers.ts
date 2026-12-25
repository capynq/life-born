import { ROAD_HALF } from '../plan/streets.constants'
import { PATH_MOST } from './life.constants'
import type { CityNet } from './net'

/* All who go along the streets, each from point to point of the net by a path laid when it sets out. Nothing is made anew while they go. */
export class Movers {
  readonly x: Float32Array
  readonly y: Float32Array
  readonly z: Float32Array
  readonly pace: Float32Array
  /* The side of the road one keeps to, 0 its middle to 1 its edge. */
  readonly side: Float32Array
  /* Where one is bound for, past the last point of the path. */
  readonly toX: Float32Array
  readonly toY: Float32Array
  readonly heading: Float32Array
  private readonly path: Int16Array
  private readonly long: Uint16Array
  private readonly at: Uint16Array

  constructor(readonly most: number, private readonly net: CityNet, private readonly half: readonly number[] = ROAD_HALF) {
    this.x = new Float32Array(most)
    this.y = new Float32Array(most)
    this.z = new Float32Array(most)
    this.pace = new Float32Array(most)
    this.side = new Float32Array(most)
    this.toX = new Float32Array(most)
    this.toY = new Float32Array(most)
    this.heading = new Float32Array(most)
    this.path = new Int16Array(most * PATH_MOST)
    this.long = new Uint16Array(most)
    this.at = new Uint16Array(most)
  }

  /* Lays the path from one point to another; false where there is none, or no road there yet. */
  lay(k: number, from: number, to: number, lots: number): boolean {
    const { up, deep, need } = this.net
    if (from < 0 || to < 0 || need[from] > lots || need[to] > lots) {
      return false
    }
    let [a, b] = [from, to]
    while (a !== b) {
      if (deep[a] >= deep[b]) {
        a = up[a]
      } else {
        b = up[b]
      }
    }
    const long = deep[from] + deep[to] - 2 * deep[a] + 1
    if (long > PATH_MOST) {
      return false
    }
    const base = k * PATH_MOST
    let q = 0
    for (let p = from; p !== a; p = up[p]) {
      this.path[base + q++] = p
    }
    this.path[base + q] = a
    q = long - 1
    for (let p = to; p !== a; p = up[p]) {
      this.path[base + q--] = p
    }
    this.long[k] = long
    this.at[k] = 0
    return true
  }

  put(k: number, x: number, y: number): void {
    this.x[k] = x
    this.y[k] = y
    this.z[k] = this.net.z[this.path[k * PATH_MOST]]
  }

  /* The same path again, the other way. */
  turnBack(k: number): void {
    const base = k * PATH_MOST
    this.path.subarray(base, base + this.long[k]).reverse()
    this.at[k] = 0
  }

  /* Sets one down a part of its path along, as if it had been under way for a while. */
  skip(k: number, part: number): void {
    const n = Math.floor(part * this.long[k])
    if (n > 0) {
      this.at[k] = n
      const p = this.path[k * PATH_MOST + n - 1]
      this.put(k, this.net.x[p], this.net.y[p])
      this.z[k] = this.net.z[p]
    }
  }

  /* One step on; true once it is there. No pairs here nor in the boats: they are made anew for each one at each frame. */
  step(k: number, dt: number): boolean {
    const { net } = this
    const n = this.at[k]
    const there = n >= this.long[k]
    let tx = this.toX[k]
    let ty = this.toY[k]
    let tz = this.z[k]
    if (!there) {
      const p = this.path[k * PATH_MOST + n]
      const q = n > 0 ? this.path[k * PATH_MOST + n - 1] : p
      const r = n + 1 < this.long[k] ? this.path[k * PATH_MOST + n + 1] : p
      const alongX = net.x[r] - net.x[q]
      const alongY = net.y[r] - net.y[q]
      const off = (this.side[k] * this.half[net.kind[p]]) / (Math.hypot(alongX, alongY) || 1)
      tx = net.x[p] - alongY * off
      ty = net.y[p] + alongX * off
      tz = net.z[p]
    }
    const dx = tx - this.x[k]
    const dy = ty - this.y[k]
    const far = Math.hypot(dx, dy)
    const go = this.pace[k] * dt
    if (far > 0.05) {
      this.heading[k] = Math.atan2(dy, dx)
    }
    this.z[k] += (tz - this.z[k]) * Math.min(1, go / Math.max(go, far))
    if (far <= go || far < 0.4) {
      if (there) {
        return true
      }
      this.at[k] = n + 1
      return false
    }
    this.x[k] += (dx / far) * go
    this.y[k] += (dy / far) * go
    return false
  }
}
