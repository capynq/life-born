import { wrapDelta } from '../sim/period'
import { IdIndex } from './idIndex'

export const MAX_ALPHA = 2
/* Enough steps behind the newest for the playhead to stay among them while the smoothed speed climbs after a pause. */
export const KEY_COUNT = 12
export const FRAME_MS = 16
export const LAG_FRAMES = 5
export const CORRECT_PER_S = 8
export const STALL_RESET_MS = 250
const MAX_STEP_S = 0.1
const GROSS_RESET_FRAMES = 60
export const SPARSE_WALL_S = 2
/* Below this rate a sim step lasts several draws. */
export const GLIDE_BELOW_RATE = 1.5
/* A burst of steps after a gap is not the spacing of steps. */
export const GLIDE_SPAN_MAX = 0.1

export interface FrameSource {
  time: number
  epochTime: number
  effectiveSpeed: number
  /* The pace scale below the cosmic rung; absent or 1 means the cosmic rung, where the clock never takes the sparse path. */
  paceScale?: number
  /* The speed set, 0 while paused; the effective speed only fades there. */
  speed?: number
  count: number
  id: Uint32Array
  x: Float64Array
  y: Float64Array
  period?: number
  /* Above 0 while the body is a pair; absent where there are none. */
  pairStage?: Uint8Array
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
  stage: Uint8Array
  period: number
  index: IdIndex
}

function emptyKey(): Keyframe {
  return { time: 0, epochTime: 0, count: 0, id: new Uint32Array(0), x: new Float64Array(0), y: new Float64Array(0), stage: new Uint8Array(0), period: 0, index: new IdIndex() }
}

function grow<T extends Float64Array | Uint32Array | Uint8Array>(array: T, n: number): T {
  if (array.length >= n) {
    return array
  }
  return new (array.constructor as new (length: number) => T)(Math.max(n, array.length * 2))
}

function rowOf(key: Keyframe, id: number, near: number): number {
  return key.index.rowOf(key.id, key.count, id, near)
}

export class FrameClock {
  private readonly keys: Keyframe[] = []
  private rate = 0
  private slow = false
  private held = false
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
    /* The effective speed is smoothed and stays high for seconds after a slow-down; while running the sim cannot pass the pace set. */
    const set = (frame.speed ?? 0) * (frame.paceScale ?? 1)
    this.rate = Math.min(Math.max(0, frame.effectiveSpeed), set || Number.POSITIVE_INFINITY)
    this.slow = (frame.paceScale ?? 1) < 1
    this.held = frame.speed === 0
    const newest = this.keys[this.keys.length - 1]
    if (newest !== undefined && frame.time === newest.time) {
      /* Frames come faster than sim steps: repeats of one step must not push the older steps out of the ring. A pause does fill it, so the view ends on the newest step. */
      if (this.slow && frame.count === newest.count) {
        newest.epochTime = frame.epochTime
        return
      }
      if (!this.slow && !this.held) {
        this.fill(newest, frame)
        return
      }
    }
    if (newest !== undefined && frame.time > newest.time) {
      this.stepSpan = frame.time - newest.time
    }
    const key = (this.keys.length >= KEY_COUNT ? this.keys.shift() : undefined) ?? emptyKey()
    this.fill(key, frame)
    this.keys.push(key)
    this.arrivals++
  }

  private fill(key: Keyframe, frame: FrameSource): void {
    key.time = frame.time
    key.epochTime = frame.epochTime
    key.count = frame.count
    key.period = frame.period ?? 0
    key.id = grow(key.id, frame.count)
    key.x = grow(key.x, frame.count)
    key.y = grow(key.y, frame.count)
    key.stage = grow(key.stage, frame.count)
    key.id.set(frame.id.subarray(0, frame.count))
    key.x.set(frame.x.subarray(0, frame.count))
    key.y.set(frame.y.subarray(0, frame.count))
    if (frame.pairStage === undefined) {
      key.stage.fill(0)
    } else {
      key.stage.set(frame.pairStage.subarray(0, frame.count))
    }
    key.index.forget()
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
    const gliding = !this.slow && !this.held && this.rate > 0 && this.rate < GLIDE_BELOW_RATE
    const into = sparse ? this.stepSpan * Math.min(1, Math.max(0, now - this.arrivedAt) / this.stepWallMs) : 0
    let target = newest - (sparse ? Math.max(LAG_FRAMES * frameSpan, this.stepSpan - into) : LAG_FRAMES * frameSpan)
    const span = Math.min(this.stepSpan, GLIDE_SPAN_MAX)
    if (gliding) {
      /* A target that moved only with the steps would shake the playback speed: it runs on between them, one step at most. With no step for long it ends on the newest. */
      const waited = now - this.arrivedAt
      const since = Math.min(span, (this.rate * waited) / 1000)
      target = waited > SPARSE_WALL_S * 1000 ? newest : newest + since - Math.max(LAG_FRAMES * frameSpan + span / 2, span)
    }
    const stalled = Number.isNaN(this.lastNow) || now - this.lastNow > STALL_RESET_MS || Number.isNaN(this.playhead)
    if (stalled) {
      this.playhead = target
    } else {
      const dt = Math.min(MAX_STEP_S, Math.max(0, now - this.lastNow) / 1000)
      const err = target - this.playhead
      if (Math.abs(err) > GROSS_RESET_FRAMES * frameSpan + (sparse ? 2 * this.stepSpan : gliding ? 2 * span : 0) + Number.EPSILON) {
        this.playhead = target
      } else {
        this.playhead += Math.max(0, (sparse ? 0 : this.rate * dt) + err * Math.min(1, dt * CORRECT_PER_S))
      }
    }
    if (!this.slow) {
      this.playhead = Math.min(this.playhead, newest)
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
    const first = a === -1 ? 0 : a === n - 1 ? Math.max(0, n - 2) : a
    const second = a === -1 ? 0 : Math.min(n - 1, a + 1)
    const from = this.keys[first]
    const to = this.keys[second]
    const span = to.time - from.time
    const raw = a !== -1 && span > 0 ? (s - from.time) / span : 0
    const alpha = Math.min(MAX_ALPHA, Math.max(0, raw))
    const epochTime = from.epochTime + (to.epochTime - from.epochTime) * raw
    const latest = this.keys[n - 1]
    const count = latest.count
    this.outX = grow(this.outX, count)
    this.outY = grow(this.outY, count)
    this.blend(from, to, second, alpha)
    return { time: s, epochTime, alpha, x: this.outX, y: this.outY, count }
  }

  /* Every body of the latest frame, in its order, found in the two keys by id: the sim swaps rows as bodies die, so one death must not move the rest. */
  private blend(from: Keyframe, to: Keyframe, toAt: number, alpha: number): void {
    const latest = this.keys[this.keys.length - 1]
    const { outX, outY } = this
    const { period, x: fx, y: fy, stage } = from
    const { x: tx, y: ty } = to
    for (let i = 0; i < latest.count; i++) {
      const id = latest.id[i]
      const p = rowOf(from, id, i)
      const q = rowOf(to, id, i)
      const setDown = p >= 0 && stage[p] > 0 && latest.stage[i] === 0
      if (p < 0 || q < 0 || setDown) {
        this.hold(i, toAt, setDown)
        continue
      }
      const dx = tx[q] - fx[p]
      const dy = ty[q] - fy[p]
      outX[i] = fx[p] + (period > 0 ? wrapDelta(dx, period) : dx) * alpha
      outY[i] = fy[p] + (period > 0 ? wrapDelta(dy, period) : dy) * alpha
    }
  }

  /* A body with no path between the two keys stands where the first key from `toAt` on has it: a newborn at its birth, and what a pair ended on where the sim set it down, at once, since the parting (PairEnds) is measured from there. The latest key has every row. */
  private hold(i: number, toAt: number, setDown: boolean): void {
    const id = this.keys[this.keys.length - 1].id[i]
    for (let k = toAt; k < this.keys.length; k++) {
      const key = this.keys[k]
      const r = rowOf(key, id, i)
      if (r >= 0 && !(setDown && key.stage[r] > 0)) {
        this.outX[i] = key.x[r]
        this.outY[i] = key.y[r]
        return
      }
    }
  }
}
