import { wrapDelta } from '../sim/period'

export const MAX_ALPHA = 2
export const KEY_COUNT = 7
export const FRAME_MS = 16
export const LAG_FRAMES = 5
export const CORRECT_PER_S = 8
export const STALL_RESET_MS = 250
const MAX_STEP_S = 0.1
const GROSS_RESET_FRAMES = 60
export const SPARSE_WALL_S = 2

export interface FrameSource {
  time: number
  epochTime: number
  effectiveSpeed: number
  /* The pace scale below the cosmic rung; absent or 1 means the cosmic rung, where the clock never takes the sparse path. */
  paceScale?: number
  count: number
  id: Uint32Array
  x: Float64Array
  y: Float64Array
  period?: number
}

export interface ClockSample {
  time: number
  epochTime: number
  alpha: number
  x: Float64Array
  y: Float64Array
  count: number
}

interface Keyframe {
  time: number
  epochTime: number
  count: number
  id: Uint32Array
  x: Float64Array
  y: Float64Array
  period: number
}

function emptyKey(): Keyframe {
  return { time: 0, epochTime: 0, count: 0, id: new Uint32Array(0), x: new Float64Array(0), y: new Float64Array(0), period: 0 }
}

function grow<T extends Float64Array | Uint32Array>(array: T, n: number): T {
  if (array.length >= n) {
    return array
  }
  return new (array.constructor as new (length: number) => T)(Math.max(n, array.length * 2))
}

function sameBodies(a: Keyframe, b: Keyframe): boolean {
  if (a.count !== b.count) {
    return false
  }
  for (let i = 0; i < a.count; i++) {
    if (a.id[i] !== b.id[i]) {
      return false
    }
  }
  return true
}

export class FrameClock {
  private readonly keys: Keyframe[] = []
  private rate = 0
  private slow = false
  private stepSpan = 0
  private arrivals = 0
  private seenArrivals = 0
  private arrivedAt = Number.NaN
  private stepWallMs = Number.POSITIVE_INFINITY
  private playhead = Number.NaN
  private lastNow = Number.NaN
  private outX = new Float64Array(0)
  private outY = new Float64Array(0)

  push(frame: FrameSource): void {
    this.rate = Math.max(0, frame.effectiveSpeed)
    this.slow = (frame.paceScale ?? 1) < 1
    const newest = this.keys[this.keys.length - 1]
    if (this.slow && newest !== undefined && frame.time === newest.time && frame.count === newest.count) {
      newest.epochTime = frame.epochTime
      return
    }
    if (this.slow && newest !== undefined && frame.time > newest.time) {
      this.stepSpan = frame.time - newest.time
    }
    const key = (this.keys.length >= KEY_COUNT ? this.keys.shift() : undefined) ?? emptyKey()
    key.time = frame.time
    key.epochTime = frame.epochTime
    key.count = frame.count
    key.period = frame.period ?? 0
    key.id = grow(key.id, frame.count)
    key.x = grow(key.x, frame.count)
    key.y = grow(key.y, frame.count)
    key.id.set(frame.id.subarray(0, frame.count))
    key.x.set(frame.x.subarray(0, frame.count))
    key.y.set(frame.y.subarray(0, frame.count))
    this.keys.push(key)
    this.arrivals++
  }

  sample(now: number): ClockSample | null {
    const n = this.keys.length
    if (n === 0) {
      return null
    }
    const newest = this.keys[n - 1].time
    const frameSpan = (this.rate * FRAME_MS) / 1000
    if (this.arrivals !== this.seenArrivals) {
      this.seenArrivals = this.arrivals
      this.stepWallMs = Number.isNaN(this.arrivedAt) ? Number.POSITIVE_INFINITY : now - this.arrivedAt
      this.arrivedAt = now
    }
    const sparse = this.sparse()
    const into = sparse ? this.stepSpan * Math.min(1, Math.max(0, now - this.arrivedAt) / this.stepWallMs) : 0
    const target = newest - (sparse ? Math.max(LAG_FRAMES * frameSpan, this.stepSpan - into) : LAG_FRAMES * frameSpan)
    const stalled = Number.isNaN(this.lastNow) || now - this.lastNow > STALL_RESET_MS || Number.isNaN(this.playhead)
    if (stalled) {
      this.playhead = target
    } else {
      const dt = Math.min(MAX_STEP_S, Math.max(0, now - this.lastNow) / 1000)
      const err = target - this.playhead
      if (Math.abs(err) > GROSS_RESET_FRAMES * frameSpan + (sparse ? 2 * this.stepSpan : 0) + Number.EPSILON) {
        this.playhead = target
      } else {
        this.playhead += Math.max(0, (sparse ? 0 : this.rate * dt) + err * Math.min(1, dt * CORRECT_PER_S))
      }
    }
    this.lastNow = now
    return this.bracket(this.playhead, n)
  }

  /* Below the cosmic rung steps can be sparser than frames. While one still arrives within SPARSE_WALL_S of wall time the playhead trails by a whole step and glides across it; slower than that, a step shows at once. */
  private sparse(): boolean {
    return this.slow && this.keys.length >= 2 && this.stepSpan > 0 && this.stepWallMs <= SPARSE_WALL_S * 1000
  }

  private bracket(s: number, n: number): ClockSample {
    let a = -1
    for (let k = 0; k < n; k++) {
      if (this.keys[k].time <= s) {
        a = k
      }
    }
    let from: Keyframe
    let to: Keyframe
    let raw: number
    if (a === -1) {
      from = this.keys[0]
      to = this.keys[0]
      raw = 0
    } else if (a === n - 1) {
      from = this.keys[Math.max(0, n - 2)]
      to = this.keys[n - 1]
      const span = to.time - from.time
      raw = span > 0 ? (s - from.time) / span : 0
    } else {
      from = this.keys[a]
      to = this.keys[a + 1]
      raw = (s - from.time) / (to.time - from.time)
    }
    const alpha = Math.min(MAX_ALPHA, Math.max(0, raw))
    const epochTime = from.epochTime + (to.epochTime - from.epochTime) * raw
    const latest = this.keys[n - 1]
    const count = latest.count
    this.outX = grow(this.outX, count)
    this.outY = grow(this.outY, count)
    if (from === to) {
      this.outX.set(from.x.subarray(0, count))
      this.outY.set(from.y.subarray(0, count))
    } else if (sameBodies(from, to) && from.count === latest.count && sameBodies(to, latest)) {
      for (let i = 0; i < count; i++) {
        this.outX[i] = from.period > 0 ? from.x[i] + wrapDelta(to.x[i] - from.x[i], from.period) * alpha : from.x[i] + (to.x[i] - from.x[i]) * alpha
        this.outY[i] = from.period > 0 ? from.y[i] + wrapDelta(to.y[i] - from.y[i], from.period) * alpha : from.y[i] + (to.y[i] - from.y[i]) * alpha
      }
    } else {
      this.outX.set(latest.x.subarray(0, count))
      this.outY.set(latest.y.subarray(0, count))
    }
    return { time: s, epochTime, alpha, x: this.outX, y: this.outY, count }
  }
}
