import { bayer } from './dither'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { emitDisc, fillCircle } from './raster'
import { drawShellAt, novaRadius, type ShellStyle } from './shells'
import type { Effect } from './effectsSpawn'

const NOVA_RISE_S = 1.5

const NOVA_GLOW_PX = 9

const NOVA_GLOW_EMIT = 1.4

const NOVA_SHELL_EMIT = 0.45

const NOVA_RAMP: readonly number[] = [C.ice, C.cyan, C.teal]

const FLARE_PX = 6

const FLARE_EMIT = 2.2

const RING_HALF_THICKNESS = 1.5

const SHOCK_EMIT = 0.4

const FLASH_EMIT = 3

const FLASH_CORE_CAP_PX = 32

const FLASH_GLOW_CAP_PX = 40

const MIN_FILL_RADIUS = 0.75

const NOVA_STYLE: ShellStyle = { rim: NOVA_RAMP, emit: NOVA_SHELL_EMIT }

export function drawShockwave(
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

export function drawFlash(
  fb: Framebuffer,
  cam: Camera,
  e: Extract<Effect, { kind: 'flash' }>,
  p: number,
  sx: number,
  sy: number,
): void {
  const radius = e.radius * cam.zoom
  const fade = 1 - p
  emitDisc(fb, sx, sy, Math.min(radius, FLASH_GLOW_CAP_PX), e.color, FLASH_EMIT * fade * fade)
  const core = Math.min(radius, FLASH_CORE_CAP_PX) * fade
  if (core >= MIN_FILL_RADIUS) {
    fillCircle(fb, sx, sy, core, e.color)
  }
}

export function drawNova(fb: Framebuffer, e: Extract<Effect, { kind: 'nova' }>, p: number, sx: number, sy: number, zoom: number): void {
  const age = p * e.duration
  const rise = Math.min(1, age / Math.min(NOVA_RISE_S, e.duration))
  const brighten = 1 - Math.pow(1 - rise, 3)
  emitDisc(fb, sx, sy, NOVA_GLOW_PX, C.starYellow, NOVA_GLOW_EMIT * brighten * (1 - p))
  if (e.shellWorld > 0) {
    drawShellAt(fb, sx, sy, novaRadius(p, e.shellWorld) * zoom, 1 - p, p, NOVA_STYLE, e.seed ?? 0)
  }
}

/* The burst of light when a hole tears a star apart; the gas that follows is the hole's own drawing (holeTorn.ts). */
export function drawDisruption(fb: Framebuffer, p: number, sx: number, sy: number): void {
  const f = 1 - p
  emitDisc(fb, sx, sy, FLARE_PX, C.ice, FLARE_EMIT * f)
  if (FLARE_PX * f >= MIN_FILL_RADIUS) {
    fillCircle(fb, sx, sy, FLARE_PX * f * 0.4, C.white)
  }
}
