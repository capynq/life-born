import { smoothstep } from './bangFx'
import { nearImage } from './period'
import { say, type Message } from '../ui/messages'
import type { FirstKind } from '../ui/milestones'
import type { HintLine } from '../ui/onboarding'

export const COOL_S = 9
export const FIRST_LIGHT_S = 4.5
const FIRST_LIGHT_RISE_S = 1.2
export const FIRST_LIGHT_PEAK = 0.55
export const FIRST_LIGHT_RADIUS_PX = 26
export const FIRST_LIGHT_RGB: readonly [number, number, number] = [1, 0.86, 0.55]
const REDDEN_TO: readonly [number, number, number] = [1, 0.45, 0.3]
const BLUE_TO: readonly [number, number, number] = [0.6, 0.8, 1]
export const REDSHIFT_SPEED_REF = 10
export const REDSHIFT_CAP = 0.5

export const DARK_AGES_TEXT = 'The dark ages — gravity gathers gas into a cosmic web. The first stars are coming. Worlds and life come later.'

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

export function darkAgesLine(t: number, sawFirstLight: boolean): HintLine | null {
  return !sawFirstLight && t >= COOL_S ? { text: DARK_AGES_TEXT, prompt: false } : null
}

export function firstLightLines(kind: FirstKind): Message[] {
  return kind === 'star' ? [say('firstLight')] : []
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
