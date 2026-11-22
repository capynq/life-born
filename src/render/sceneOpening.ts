import { ART_SCALE } from '../config'
import { BANG_FLASH_PEAK, FIRST_LIGHT_RADIUS_PX, FIRST_LIGHT_RGB, firstLightAlpha, type FirstLightPose, type OpeningLook } from './opening'
import { glowFalloff, type GlowOrigin } from './bangGlow'
import type { Camera } from './camera'
import type { CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { fadeSet, frameHash, stepIndex } from './sceneMath'

const FIRST_LIGHT_STAR_EMIT = 2
const FLASH_EDGE_SHADE = 1.25
const HOT_RAMP: readonly number[] = [C.starYellow, C.starOrange, C.starRed, C.starDeepRed, C.maroon, C.void]
const BANG_FLASH_RAMP: readonly number[] = [C.starPale, C.starYellow, C.starOrange]
const FLASH_SOLID_MIN = 0.5

export function drawFirstLight(fb: Framebuffer, camera: Camera, pose: FirstLightPose, clouds: CloudLayer | null, grain: number): void {
  const alpha = firstLightAlpha(pose.age)
  if (alpha <= 0) {
    return
  }
  const sx = camera.worldToScreenX(pose.x)
  const sy = camera.worldToScreenY(pose.y)
  if (clouds !== null) {
    clouds.setSpot(sx, sy, FIRST_LIGHT_RADIUS_PX / ART_SCALE, alpha, FIRST_LIGHT_RGB)
  } else {
    ditherGlow(fb, sx, sy, FIRST_LIGHT_RADIUS_PX / ART_SCALE, C.starPale, alpha, grain)
  }
  const px = Math.round(sx)
  const py = Math.round(sy)
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const centre = dx === 0 && dy === 0
      fadeSet(fb, px + dx, py + dy, C.starPale, centre ? Math.min(1, alpha * 2) : alpha)
    }
  }
  fb.emit(px, py, C.starPale, alpha * FIRST_LIGHT_STAR_EMIT)
}

export function drawHotFallback(fb: Framebuffer, look: OpeningLook, grain: number, origin: GlowOrigin): void {
  if (look.hot.a <= 0) {
    return
  }
  for (let y = 0; y < fb.height; y++) {
    for (let x = 0; x < fb.width; x++) {
      const coverage = look.hot.a * glowFalloff(x, y, fb.width, fb.height, origin)
      if (coverage > frameHash(x, y, grain)) {
        fb.set(x, y, stepIndex(HOT_RAMP, look.cool, x, y, grain))
      }
    }
  }
}

export function drawBangFlash(fb: Framebuffer, alpha: number, grain: number, origin: GlowOrigin): void {
  if (alpha < BANG_FLASH_PEAK * FLASH_SOLID_MIN) {
    return
  }
  for (let y = 0; y < fb.height; y++) {
    for (let x = 0; x < fb.width; x++) {
      const falloff = glowFalloff(x, y, fb.width, fb.height, origin)
      fb.set(x, y, stepIndex(BANG_FLASH_RAMP, 1 - alpha / BANG_FLASH_PEAK + (1 - falloff) * FLASH_EDGE_SHADE, x, y, grain))
    }
  }
}

function ditherGlow(fb: Framebuffer, cx: number, cy: number, radius: number, index: number, strength: number, grain: number): void {
  const x0 = Math.max(0, Math.floor(cx - radius))
  const x1 = Math.min(fb.width - 1, Math.ceil(cx + radius))
  const y0 = Math.max(0, Math.floor(cy - radius))
  const y1 = Math.min(fb.height - 1, Math.ceil(cy + radius))
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx
      const t = 1 - Math.sqrt(dx * dx + dy * dy) / radius
      if (t > 0 && strength * t * t * (3 - 2 * t) > frameHash(x, y, grain)) {
        fb.set(x, y, index)
      }
    }
  }
}
