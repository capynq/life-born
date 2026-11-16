import { bayer } from './dither'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { emitDisc, fillCircle } from './raster'

export type Effect =
  | { kind: 'shockwave'; x: number; y: number; born: number; duration: number; maxRadius: number; color: number }
  | { kind: 'flash'; x: number; y: number; born: number; duration: number; radius: number; color: number }

const RING_HALF_THICKNESS = 1.5
const SHOCK_EMIT = 0.4
const FLASH_EMIT = 3
const MIN_FILL_RADIUS = 0.75

function progressOf(e: Effect, time: number): number {
  if (e.duration <= 0) {
    return 1
  }
  const p = (time - e.born) / e.duration
  return p < 0 ? 0 : p > 1 ? 1 : p
}

export class Effects {
  readonly list: Effect[] = []

  add(e: Effect): void {
    this.list.push(e)
  }

  update(time: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]
      if (time - e.born >= e.duration) {
        this.list.splice(i, 1)
      }
    }
  }

  draw(fb: Framebuffer, cam: Camera, time: number): void {
    for (const e of this.list) {
      const p = progressOf(e, time)
      const sx = Math.round(cam.worldToScreenX(e.x))
      const sy = Math.round(cam.worldToScreenY(e.y))
      if (e.kind === 'shockwave') {
        drawShockwave(fb, cam, e, p, sx, sy)
      } else {
        drawFlash(fb, cam, e, p, sx, sy)
      }
    }
  }
}

function drawShockwave(
  fb: Framebuffer,
  cam: Camera,
  e: Extract<Effect, { kind: 'shockwave' }>,
  p: number,
  sx: number,
  sy: number,
): void {
  const eased = 1 - Math.pow(1 - p, 3)
  const radius = e.maxRadius * eased * cam.zoom
  const density = 1 - p
  const inner = radius - RING_HALF_THICKNESS
  const outer = radius + RING_HALF_THICKNESS
  const reach = Math.ceil(Math.max(0, outer))
  const x0 = Math.max(0, sx - reach)
  const x1 = Math.min(fb.width - 1, sx + reach)
  const y0 = Math.max(0, sy - reach)
  const y1 = Math.min(fb.height - 1, sy + reach)
  for (let py = y0; py <= y1; py++) {
    const dy = py - sy
    for (let px = x0; px <= x1; px++) {
      const dx = px - sx
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d < inner || d > outer || density <= bayer(px, py)) {
        continue
      }
      fb.set(px, py, e.color)
      fb.emit(px, py, e.color, SHOCK_EMIT * (1 - p))
    }
  }
}

function drawFlash(
  fb: Framebuffer,
  cam: Camera,
  e: Extract<Effect, { kind: 'flash' }>,
  p: number,
  sx: number,
  sy: number,
): void {
  const radius = e.radius * cam.zoom
  const fade = 1 - p
  emitDisc(fb, sx, sy, radius, e.color, FLASH_EMIT * fade * fade)
  const core = radius * fade
  if (core >= MIN_FILL_RADIUS) {
    fillCircle(fb, sx, sy, core, e.color)
  }
}
