import { TIMELAPSE_BINS, type TimelapseFrame } from '../galaxies/timelapse'
import { C, PALETTE_RGB } from './palette'

export const TIMELAPSE_FPS = 8
const FRAME_MS = 1000 / TIMELAPSE_FPS
const DEFAULT_PANEL_SCALE = 3
const VOID = C.void
const COOL = C.starBlue
const WARM = C.starOrange

export interface TimelapsePhase {
  index: number
  next: number
  mix: number
}

export interface PanelImage {
  width: number
  height: number
  rgba: Uint8Array
}

export function phaseAt(elapsedMs: number, count: number): TimelapsePhase {
  if (count <= 0) {
    return { index: 0, next: 0, mix: 0 }
  }
  const position = Math.max(0, elapsedMs) / FRAME_MS
  const whole = Math.floor(position)
  const index = whole % count
  return { index, next: (index + 1) % count, mix: position - whole }
}

export function frameIndexAt(elapsedMs: number, count: number): number {
  return phaseAt(elapsedMs, count).index
}

export class TimelapseView {
  private frames: readonly TimelapseFrame[]
  private readonly scale: number
  private playing = false
  private origin = 0
  private held = 0
  private buffer = new Uint8Array(0)

  constructor(frames: readonly TimelapseFrame[] = [], scale = DEFAULT_PANEL_SCALE) {
    this.frames = frames
    this.scale = Math.max(1, Math.floor(scale))
  }

  get isPlaying(): boolean {
    return this.playing
  }

  setFrames(frames: readonly TimelapseFrame[]): void {
    this.frames = frames
    if (!this.playing) {
      this.held = Math.min(this.held, Math.max(0, frames.length - 1))
    }
  }

  play(nowMs: number): void {
    if (this.playing) {
      return
    }
    this.origin = nowMs - this.held * FRAME_MS
    this.playing = true
  }

  pause(nowMs: number): void {
    if (!this.playing) {
      return
    }
    this.held = Math.max(0, nowMs - this.origin) / FRAME_MS
    this.playing = false
  }

  scrub(index: number): void {
    this.playing = false
    this.held = Math.max(0, Math.floor(index))
  }

  phase(nowMs: number): TimelapsePhase {
    const elapsed = this.playing ? nowMs - this.origin : this.held * FRAME_MS
    return phaseAt(elapsed, this.frames.length)
  }

  render(nowMs: number): PanelImage {
    const bins = this.frames.length > 0 ? Math.round(Math.sqrt(this.frames[0].density.length)) : TIMELAPSE_BINS
    const size = bins * this.scale
    if (this.buffer.length !== size * size * 4) {
      this.buffer = new Uint8Array(size * size * 4)
    }
    const out = this.buffer
    const phase = this.phase(nowMs)
    const a = this.frames[phase.index]
    const b = this.frames[phase.next]
    const mix = phase.mix
    for (let py = 0; py < size; py++) {
      const by = Math.floor(py / this.scale)
      for (let px = 0; px < size; px++) {
        const k = by * bins + Math.floor(px / this.scale)
        const density = a === undefined ? 0 : lerp(a.density[k], b.density[k], mix) / 255
        const age = a === undefined ? 0 : lerp(a.age[k], b.age[k], mix) / 255
        const o = (py * size + px) * 4
        for (let c = 0; c < 3; c++) {
          const tint = PALETTE_RGB[WARM * 3 + c] * age + PALETTE_RGB[COOL * 3 + c] * (1 - age)
          out[o + c] = Math.round(PALETTE_RGB[VOID * 3 + c] * (1 - density) + tint * density)
        }
        out[o + 3] = 255
      }
    }
    return { width: size, height: size, rgba: out }
  }
}

function lerp(a: number, b: number, t: number): number {
  return a * (1 - t) + b * t
}
