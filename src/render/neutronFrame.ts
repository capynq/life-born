
import { CALM_S } from './remnant.constants'

/* A neutron star in space: its spin axis tipped NS_TILT toward the viewer and turned to a screen angle, its magnetic pole leaning off that axis and carried round it. One tilt for every star, so one version can fade into another and the tables of its cones can be shared. */

const NS_TILT = 0.36
export const SIN_T = Math.sin(NS_TILT)
export const COS_T = Math.cos(NS_TILT)
/* How far the magnetic pole leans off the spin axis; a magnetar's less, so its two wings stay apart. */
export const POLE_LEAN = 0.72
const MAGNETAR_LEAN = 0.4
/* Under SMALL_PX a star is a few pixels round the middle of one pixel; from there it is a ball round a pixel corner. */
export const SMALL_PX = 2

export interface NsFrame {
  cx: number
  cy: number
  R: number
  cos: number
  sin: number
  axis: number
  phase: number
  lean: number
  /* The slow clock in cycles of CALM_S. */
  t: number
}

export type Vec = [number, number, number]

export function nsFrameOf(cx: number, cy: number, R: number, axis: number, phase: number, time: number, wings: number): NsFrame {
  const half = R < SMALL_PX ? 0.5 : 0
  return { cx: Math.round(cx) + half, cy: Math.round(cy) + half, R, cos: -Math.sin(axis), sin: Math.cos(axis), axis, phase, lean: POLE_LEAN + (MAGNETAR_LEAN - POLE_LEAN) * wings, t: time / CALM_S }
}

/* From the star's own frame (z along the spin axis) to the screen: x right, y down, z toward the viewer. */
export function toScreen(f: NsFrame, x: number, y: number, z: number, out: Vec): Vec {
  const v = y * SIN_T - z * COS_T
  out[0] = x * f.cos - v * f.sin
  out[1] = x * f.sin + v * f.cos
  out[2] = z * SIN_T + y * COS_T
  return out
}

export function poleOf(f: NsFrame): Vec {
  return [Math.sin(f.lean) * Math.cos(f.phase), Math.sin(f.lean) * Math.sin(f.phase), Math.cos(f.lean)]
}

/* A ring lying in the star's equator, `r` and `half` wide in px, may be thinner than a pixel where it is seen edge on: how much half-width it needs there so that it never breaks up. */
export function equatorHalf(half: number, cosA: number, sinA: number): number {
  return Math.max(half, 0.45 * (Math.abs(cosA) + Math.abs(sinA) / SIN_T))
}

