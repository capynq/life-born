import { nearImage } from '../render/period'
import { Kind } from '../sim/bodies'
import type { Galaxy } from './tracker'

export const TIMELAPSE_CADENCE_S = 20
export const TIMELAPSE_RING = 96
export const TIMELAPSE_BINS = 48
export const TIMELAPSE_BYTE_CAP = 2 * 1024 * 1024

const EXTENT_TO_HALF_SPAN = 2
const MIN_HALF_SPAN = 1e-6
const FRAME_OVERHEAD_BYTES = 64
const TIME_EPS = 1e-6

export interface TimelapseFrame {
  time: number
  cx: number
  cy: number
  halfSpan: number
  stars: number
  peak: number
  ageLo: number
  ageHi: number
  density: Uint8Array
  age: Uint8Array
}

export interface TimelapseSource {
  count: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  age: ArrayLike<number>
  period: number
}

export type TimelapseGalaxy = Pick<Galaxy, 'uid' | 'cx' | 'cy' | 'radius' | 'members'>

export interface TimelapseOptions {
  cadence?: number
  ring?: number
  bins?: number
  byteCap?: number
}

interface Track {
  frames: TimelapseFrame[]
  stride: number
  lastAt: number
  members: number
  requested: boolean
}

export class TimelapseRecorder {
  private readonly tracks = new Map<number, Track>()
  private readonly cadence: number
  private readonly ring: number
  private readonly bins: number
  private readonly byteCap: number
  private total = 0

  constructor(options: TimelapseOptions = {}) {
    this.cadence = options.cadence ?? TIMELAPSE_CADENCE_S
    this.ring = options.ring ?? TIMELAPSE_RING
    this.bins = options.bins ?? TIMELAPSE_BINS
    this.byteCap = options.byteCap ?? TIMELAPSE_BYTE_CAP
  }

  update(simTime: number, source: TimelapseSource, galaxies: readonly TimelapseGalaxy[]): void {
    for (const track of this.tracks.values()) {
      track.requested = false
    }
    for (const g of galaxies) {
      let track = this.tracks.get(g.uid)
      if (track !== undefined && simTime < track.lastAt - TIME_EPS) {
        this.drop(g.uid)
        track = undefined
      }
      if (track === undefined) {
        track = { frames: [], stride: this.cadence, lastAt: Number.NEGATIVE_INFINITY, members: 0, requested: false }
        this.tracks.set(g.uid, track)
      }
      track.requested = true
      track.members = g.members.size
      if (simTime - track.lastAt >= track.stride - TIME_EPS) {
        this.capture(track, simTime, source, g)
      }
    }
    this.evict()
  }

  frames(uid: number): readonly TimelapseFrame[] {
    return this.tracks.get(uid)?.frames ?? []
  }

  stride(uid: number): number {
    return this.tracks.get(uid)?.stride ?? this.cadence
  }

  uids(): number[] {
    return [...this.tracks.keys()]
  }

  bytes(): number {
    return this.total
  }

  clear(): void {
    this.tracks.clear()
    this.total = 0
  }

  private capture(track: Track, simTime: number, source: TimelapseSource, g: TimelapseGalaxy): void {
    if (track.frames.length >= this.ring) {
      this.halve(track)
    }
    const frame = binGalaxy(simTime, source, g, this.bins)
    track.frames.push(frame)
    track.lastAt = simTime
    this.total += frameBytes(frame)
  }

  private halve(track: Track): void {
    const last = track.frames.length - 1
    const kept: TimelapseFrame[] = []
    track.frames.forEach((frame, i) => {
      if (i % 2 === 0 || i === last) {
        kept.push(frame)
      } else {
        this.total -= frameBytes(frame)
      }
    })
    track.frames = kept
    track.stride *= 2
  }

  private evict(): void {
    while (this.total > this.byteCap && this.tracks.size > 0) {
      let victim: number | null = null
      let victimTrack: Track | null = null
      for (const [uid, track] of this.tracks) {
        if (victimTrack === null || evictsFirst(track, victimTrack)) {
          victim = uid
          victimTrack = track
        }
      }
      if (victim === null) {
        return
      }
      this.drop(victim)
    }
  }

  private drop(uid: number): void {
    const track = this.tracks.get(uid)
    if (track === undefined) {
      return
    }
    for (const frame of track.frames) {
      this.total -= frameBytes(frame)
    }
    this.tracks.delete(uid)
  }
}

function evictsFirst(a: Track, b: Track): boolean {
  if (a.requested !== b.requested) {
    return !a.requested
  }
  if (!a.requested) {
    return a.lastAt < b.lastAt
  }
  return a.members < b.members || (a.members === b.members && a.lastAt < b.lastAt)
}

function frameBytes(frame: TimelapseFrame): number {
  return frame.density.byteLength + frame.age.byteLength + FRAME_OVERHEAD_BYTES
}

function cellOf(offset: number, halfSpan: number, bins: number): number {
  return Math.min(bins - 1, Math.floor(((offset + halfSpan) / (2 * halfSpan)) * bins))
}

function memberExtent(source: TimelapseSource, g: TimelapseGalaxy): number {
  let extent = 0
  for (let i = 0; i < source.count; i++) {
    if (!g.members.has(source.id[i])) {
      continue
    }
    const dx = nearImage(source.x[i], g.cx, source.period) - g.cx
    const dy = nearImage(source.y[i], g.cy, source.period) - g.cy
    extent = Math.max(extent, Math.hypot(dx, dy))
  }
  return extent
}

export function binGalaxy(time: number, source: TimelapseSource, g: TimelapseGalaxy, bins: number): TimelapseFrame {
  const period = source.period
  const extent = g.radius > 0 ? g.radius : memberExtent(source, g)
  const halfSpan = Math.max(EXTENT_TO_HALF_SPAN * extent, MIN_HALF_SPAN)
  const cells = bins * bins
  const counts = new Uint32Array(cells)
  const ageSums = new Float64Array(cells)
  let stars = 0
  for (let i = 0; i < source.count; i++) {
    if (source.kind[i] !== Kind.Star || !g.members.has(source.id[i])) {
      continue
    }
    const dx = nearImage(source.x[i], g.cx, period) - g.cx
    const dy = nearImage(source.y[i], g.cy, period) - g.cy
    if (dx < -halfSpan || dx >= halfSpan || dy < -halfSpan || dy >= halfSpan) {
      continue
    }
    const k = cellOf(dy, halfSpan, bins) * bins + cellOf(dx, halfSpan, bins)
    counts[k] += 1
    ageSums[k] += source.age[i]
    stars += 1
  }

  let peak = 0
  let ageLo = Number.POSITIVE_INFINITY
  let ageHi = Number.NEGATIVE_INFINITY
  for (let k = 0; k < cells; k++) {
    if (counts[k] === 0) {
      continue
    }
    peak = Math.max(peak, counts[k])
    const mean = ageSums[k] / counts[k]
    ageLo = Math.min(ageLo, mean)
    ageHi = Math.max(ageHi, mean)
  }
  if (stars === 0) {
    ageLo = 0
    ageHi = 0
  }

  const density = new Uint8Array(cells)
  const age = new Uint8Array(cells)
  const span = ageHi - ageLo
  for (let k = 0; k < cells; k++) {
    if (counts[k] === 0) {
      continue
    }
    density[k] = Math.round((255 * counts[k]) / peak)
    age[k] = span > 0 ? Math.round((255 * (ageSums[k] / counts[k] - ageLo)) / span) : 0
  }
  return { time, cx: g.cx, cy: g.cy, halfSpan, stars, peak, ageLo, ageHi, density, age }
}
