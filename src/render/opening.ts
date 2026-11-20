import { clamp01, smoothstep } from './bangFx'
import { nearImage } from './period'
import { say, type Message } from '../ui/messages'
import type { FirstKind } from '../ui/milestones'
import type { HintLine } from '../ui/onboarding'

export const COOL_S = 12
const BANG_FLASH_S = 3
const BANG_FLASH_RISE_S = 0.3
const BANG_FLASH_PEAK = 0.25
export const FIRST_LIGHT_S = 2.5
const FIRST_LIGHT_RISE_S = 0.3
export const FIRST_LIGHT_PEAK = 0.5
export const FIRST_LIGHT_RADIUS_PX = 16
export const FIRST_LIGHT_RGB: readonly [number, number, number] = [1, 0.86, 0.55]
export const BANG_FLASH_RGB: readonly [number, number, number] = [1, 230 / 255, 180 / 255]
const FLASH_S = 0.6
const FADE_FROM = 0.2
const HOT_ALPHA = 0.95
const AFTER_RGB: readonly [number, number, number] = [0.32, 0.1, 0.04]
const AFTER_ALPHA = 0.1
const AFTER_RISE_S = 4
const MOTTLE_FROM_S = 8
const MOTTLE_FULL_S = 16
const MOTTLE_CELLS = 4
const REDDEN_TO: readonly [number, number, number] = [1, 0.45, 0.3]
const BLUE_TO: readonly [number, number, number] = [0.6, 0.8, 1]
export const REDSHIFT_SPEED_REF = 10
export const REDSHIFT_CAP = 0.5

const COOL_STOPS: readonly { p: number; rgb: readonly [number, number, number] }[] = [
  { p: 0, rgb: [1, 0.93, 0.72] },
  { p: 0.35, rgb: [1, 0.5, 0.12] },
  { p: 0.7, rgb: [0.5, 0.07, 0.02] },
  { p: 1, rgb: [0.04, 0.01, 0] },
]

export const DARK_AGES_TEXT = 'The dark ages — gravity gathers gas into a cosmic web. The first stars are coming.'

export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

export interface OpeningLook {
  hot: Rgba
  afterglow: Rgba
  mottle: number
  bangFlash: number
}

export interface FirstLightMark {
  id: number
  born: number
  x: number
  y: number
}

export interface FirstLightFrame {
  count: number
  id: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  period: number
}

export interface FirstLightPose {
  x: number
  y: number
  age: number
}

function mix(a: readonly number[], b: readonly number[], f: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}

function coolRgb(p: number): [number, number, number] {
  const q = clamp01(p)
  for (let k = 1; k < COOL_STOPS.length; k++) {
    const hi = COOL_STOPS[k]
    if (q <= hi.p) {
      const lo = COOL_STOPS[k - 1]
      return mix(lo.rgb, hi.rgb, (q - lo.p) / (hi.p - lo.p))
    }
  }
  return [...COOL_STOPS[COOL_STOPS.length - 1].rgb]
}

export function bangFlashAlpha(t: number): number {
  if (!(t > 0) || t >= BANG_FLASH_S) {
    return 0
  }
  return BANG_FLASH_PEAK * smoothstep(0, BANG_FLASH_RISE_S, t) * (1 - smoothstep(BANG_FLASH_RISE_S, BANG_FLASH_S, t))
}

export function firstLightAlpha(t: number): number {
  if (!(t > 0) || t >= FIRST_LIGHT_S) {
    return 0
  }
  return FIRST_LIGHT_PEAK * smoothstep(0, FIRST_LIGHT_RISE_S, t) * (1 - smoothstep(FIRST_LIGHT_RISE_S, FIRST_LIGHT_S, t))
}

export function firstLightPose(
  mark: FirstLightMark | null,
  now: number,
  frame: FirstLightFrame | null | undefined,
  camX: number,
  camY: number,
): FirstLightPose | null {
  if (mark === null) {
    return null
  }
  const age = now - mark.born
  if (age < 0 || age >= FIRST_LIGHT_S) {
    return null
  }
  if (frame) {
    for (let i = 0; i < frame.count; i++) {
      if (frame.id[i] === mark.id) {
        mark.x = frame.x[i]
        mark.y = frame.y[i]
        break
      }
    }
  }
  const period = frame ? frame.period : 0
  return { x: nearImage(mark.x, camX, period), y: nearImage(mark.y, camY, period), age }
}

export function openingLook(t: number): OpeningLook {
  const age = Math.max(0, t)
  const p = age / COOL_S
  const rise = clamp01(age / FLASH_S)
  const fade = 1 - smoothstep(FADE_FROM, 1, p)
  const [r, g, b] = coolRgb(p)
  const after = smoothstep(0, AFTER_RISE_S, age) * AFTER_ALPHA
  return {
    hot: { r, g, b, a: HOT_ALPHA * rise * fade },
    afterglow: { r: AFTER_RGB[0], g: AFTER_RGB[1], b: AFTER_RGB[2], a: after },
    mottle: smoothstep(MOTTLE_FROM_S, MOTTLE_FULL_S, age),
    bangFlash: bangFlashAlpha(age),
  }
}

export function darkAgesLine(t: number, sawFirstLight: boolean): HintLine | null {
  return !sawFirstLight && t >= COOL_S ? { text: DARK_AGES_TEXT, prompt: false } : null
}

export function firstLightLines(kind: FirstKind, cosmos: boolean): Message[] {
  return cosmos && kind === 'star' ? [say('firstLight')] : []
}

export function redshiftTint(distance: number, speed: number): number {
  const rate = Math.abs(speed)
  if (!(distance > 0) || !(rate > 0)) {
    return 0
  }
  return Math.min(REDSHIFT_CAP, (distance * rate) / REDSHIFT_SPEED_REF)
}

export function reddened(rgb: readonly number[], amount: number): [number, number, number] {
  return mix(rgb, REDDEN_TO, amount)
}

export function bluened(rgb: readonly number[], amount: number): [number, number, number] {
  return mix(rgb, BLUE_TO, amount)
}

/* A contracting box (H < 0) blueshifts far light, the mirror of the redshift. */
export function shiftedTint(rgb: readonly number[], distance: number, hubble: number): [number, number, number] {
  const amount = redshiftTint(distance, hubble)
  return hubble < 0 ? bluened(rgb, amount) : reddened(rgb, amount)
}

function lattice(ix: number, iy: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295 * 2 - 1
}

export function afterglowMottle(x: number, y: number, w: number, h: number): number {
  const fx = ((x + 0.5) / w) * MOTTLE_CELLS
  const fy = ((y + 0.5) / h) * MOTTLE_CELLS
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const tx = smoothstep(0, 1, fx - ix)
  const ty = smoothstep(0, 1, fy - iy)
  const top = lattice(ix, iy) + (lattice(ix + 1, iy) - lattice(ix, iy)) * tx
  const bottom = lattice(ix, iy + 1) + (lattice(ix + 1, iy + 1) - lattice(ix, iy + 1)) * tx
  return top + (bottom - top) * ty
}
