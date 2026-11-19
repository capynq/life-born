import { clamp01, smoothstep } from './bangFx'
import { say, type Message } from '../ui/messages'
import type { FirstKind } from '../ui/milestones'
import type { HintLine } from '../ui/onboarding'

export const COOL_S = 12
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
  }
}

export function darkAgesLine(t: number, sawFirstLight: boolean): HintLine | null {
  return !sawFirstLight && t >= COOL_S ? { text: DARK_AGES_TEXT, prompt: false } : null
}

export function firstLightLines(kind: FirstKind, cosmos: boolean): Message[] {
  return cosmos && kind === 'star' ? [say('firstLight')] : []
}

export function redshiftTint(distance: number, speed: number): number {
  if (!(distance > 0) || !(speed > 0)) {
    return 0
  }
  return Math.min(REDSHIFT_CAP, (distance * speed) / REDSHIFT_SPEED_REF)
}

export function reddened(rgb: readonly number[], amount: number): [number, number, number] {
  return mix(rgb, REDDEN_TO, amount)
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
