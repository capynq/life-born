import { Kind } from '../sim/bodies'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import type { BodyView } from './view'

export const STREAK_MAX_PX = 9
export const STREAK_WINDOW_S = 0.25
export const STREAK_CAP = 400
export const TWINKLE_CAP = 300
export const TWINKLE_STRENGTH = 0.14
export const TWINKLE_RATE = 0.9
const TWO_PI = 2 * Math.PI
const GOLDEN_STEP = 2.399963
const STREAK_HEAD = C.mist
const STREAK_TAIL = C.haze

export interface StreakLook {
  level: number
  rate: number
  hubble: number
  vx: ArrayLike<number>
  vy: ArrayLike<number>
}

export interface StreakStats {
  count: number
  longest: number
  visible: number
  fastest: number
}

export function drawRipStreaks(fb: Framebuffer, view: BodyView, camera: Camera, look: StreakLook): StreakStats {
  let count = 0
  let longest = 0
  let visible = 0
  let fastest = 0
  const margin = STREAK_MAX_PX
  for (let i = 0; i < view.count && count < STREAK_CAP; i++) {
    if (view.kind[i] !== Kind.Star) {
      continue
    }
    const sx = camera.worldToScreenX(view.x[i])
    const sy = camera.worldToScreenY(view.y[i])
    if (sx < -margin || sy < -margin || sx > camera.viewW + margin || sy > camera.viewH + margin) {
      continue
    }
    const vx = look.vx[i] + look.hubble * (view.x[i] - camera.x)
    const vy = look.vy[i] + look.hubble * (view.y[i] - camera.y)
    const speed = Math.hypot(vx, vy)
    visible++
    fastest = Math.max(fastest, speed * camera.zoom)
    const length = Math.min(STREAK_MAX_PX, speed * camera.zoom * look.rate * STREAK_WINDOW_S) * look.level
    if (!(length >= 1) || !(speed > 0)) {
      continue
    }
    const ux = vx / speed
    const uy = vy / speed
    const steps = Math.ceil(length)
    for (let k = 0; k <= steps; k++) {
      const px = Math.floor(sx - ux * k)
      const py = Math.floor(sy - uy * k)
      if (fb.get(px, py) < STREAK_TAIL) {
        fb.set(px, py, k === 0 ? STREAK_HEAD : STREAK_TAIL)
      }
    }
    count++
    longest = Math.max(longest, length)
  }
  return { count, longest, visible, fastest }
}

export function drawTwinkle(fb: Framebuffer, view: BodyView, camera: Camera, realTime: number): void {
  let drawn = 0
  for (let i = 0; i < view.count && drawn < TWINKLE_CAP; i++) {
    if (view.kind[i] !== Kind.Star) {
      continue
    }
    const sx = camera.worldToScreenX(view.x[i])
    const sy = camera.worldToScreenY(view.y[i])
    if (sx < 0 || sy < 0 || sx >= camera.viewW || sy >= camera.viewH) {
      continue
    }
    const wave = 0.5 + 0.5 * Math.sin(realTime * TWINKLE_RATE + ((i * GOLDEN_STEP) % TWO_PI))
    fb.emit(Math.floor(sx), Math.floor(sy), C.starPale, TWINKLE_STRENGTH * wave)
    drawn++
  }
}
