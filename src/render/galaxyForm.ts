import type { Morphology } from '../galaxies/morphology'
import { hash32 } from '../sim/rng'
import { ELLIPTICAL_SCALE, FORM_LOOK, FORM_SALT } from './galaxyForm.constants'

export type FormClass = 'spiral2' | 'spiral4' | 'barred' | 'elliptical' | 'irregular'

export interface FormKnot {
  a: number
  b: number
  size: number
  pink: boolean
}

/* One galaxy's painted form in its own face-on plane (disc edge near radius 1): the arm pattern, bulge, bar and star-forming knots. Pure and fixed by the seed and the class; the angle, tilt and size come from the members on the page. */
export interface FormSpec {
  seed: number
  cls: FormClass
  arms: number
  cotPitch: number
  phase: number
  hand: number
  bulge: number
  barLen: number
  knots: readonly FormKnot[]
}

export interface FormLight {
  light: number
  young: number
  dust: number
}

const DEG = Math.PI / 180

export function formSeedOf(key: number): number {
  return hash32(key >>> 0, FORM_SALT)
}

function unit(seed: number, i: number): number {
  return hash32(seed, i) / 4294967296
}

/* The painted class of a tracked morphology: a plain disc paints as a spiral, and the seed picks two or four arms for a spiral. */
export function formClassOf(morph: Morphology, seed: number): FormClass {
  if (morph === 'ELLIPTICAL') {
    return 'elliptical'
  }
  if (morph === 'IRREGULAR') {
    return 'irregular'
  }
  if (morph === 'BARRED SPIRAL') {
    return 'barred'
  }
  return unit(seed, 7) < 0.3 ? 'spiral4' : 'spiral2'
}

export function isDiscForm(cls: FormClass): boolean {
  return cls === 'spiral2' || cls === 'spiral4' || cls === 'barred'
}

export function formSpecOf(seed: number, cls: FormClass): FormSpec {
  const r = (i: number): number => unit(seed, i)
  const arms = cls === 'spiral4' ? 4 : 2
  const pitch = ((cls === 'spiral4' ? 16 : 13) + 10 * r(3)) * DEG
  const phase = r(4) * Math.PI * 2
  const knots: FormKnot[] = []
  if (isDiscForm(cls)) {
    const n = cls === 'spiral4' ? 14 : 11
    for (let k = 0; k < n; k++) {
      const rr = 0.22 + 0.62 * Math.sqrt(r(20 + k))
      const arm = Math.floor(r(40 + k) * arms)
      const th = phase + (arm * 2 * Math.PI) / arms + Math.log(rr + 0.03) / Math.tan(pitch) + (r(60 + k) - 0.5) * 0.35
      knots.push({ a: rr * Math.cos(th), b: rr * Math.sin(th), size: 0.014 + 0.016 * r(80 + k), pink: r(100 + k) < 0.4 })
    }
  } else if (cls === 'irregular') {
    for (let k = 0; k < 7; k++) {
      const rr = 0.55 * Math.sqrt(r(20 + k))
      const th = r(40 + k) * Math.PI * 2
      knots.push({ a: rr * Math.cos(th) + 0.1, b: rr * Math.sin(th) * 0.8, size: 0.03 + 0.03 * r(80 + k), pink: r(100 + k) < 0.45 })
    }
  }
  return {
    seed,
    cls,
    arms,
    cotPitch: 1 / Math.tan(pitch),
    phase,
    hand: r(5) < 0.5 ? 1 : -1,
    bulge: cls === 'barred' ? 0.9 + 0.4 * r(6) : 0.7 + 0.6 * r(6),
    barLen: 0.27 + 0.08 * r(8),
    knots,
  }
}

export function smooth(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

export function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const v = (i: number, j: number): number => hash32((seed + Math.imul(i, 374761393)) >>> 0, Math.imul(j, 668265263) >>> 0) / 4294967296
  const sx = xf * xf * (3 - 2 * xf)
  const sy = yf * yf * (3 - 2 * yf)
  const a = v(xi, yi) + (v(xi + 1, yi) - v(xi, yi)) * sx
  const b = v(xi, yi + 1) + (v(xi + 1, yi + 1) - v(xi, yi + 1)) * sx
  return a + (b - a) * sy
}

function ellipticalLight(rr: number, a: number, b: number, out: FormLight): FormLight {
  out.light = 1.6 * Math.exp(-2.6 * Math.pow(rr / ELLIPTICAL_SCALE, 0.55)) * (1 + 0.06 * Math.cos(4 * Math.atan2(b, a))) * (1 - smooth(0.8, 1.2, rr))
  out.young = 0
  out.dust = 0
  return out
}

function irregularLight(s: FormSpec, a: number, b: number, out: FormLight): FormLight {
  const lop = Math.hypot(a - 0.12, b * 1.15)
  const n = valueNoise(a * 3.2 + 7, b * 3.2 + 3, s.seed)
  let light = 0.7 * Math.exp(-lop / 0.3) * (0.45 + 0.9 * n)
  let young = 0.55
  for (const k of s.knots) {
    const d2 = (a - k.a) ** 2 + (b - k.b) ** 2
    const g = Math.exp(-d2 / (2 * (k.size * 1.4) ** 2))
    light += 0.45 * g
    young = Math.max(young, g)
  }
  out.light = light
  out.young = young
  out.dust = 0.6 * smooth(0.55, 0.75, valueNoise(a * 5 + 1, b * 5 + 9, (s.seed + 77) >>> 0)) * Math.exp(-lop / 0.4) * FORM_LOOK.dust
  return out
}

/* Light, youth and dust at a point (a, b) of the face-on plane. */
export function formLightAt(s: FormSpec, a: number, bIn: number, out: FormLight): FormLight {
  const b = bIn * s.hand
  const rr = Math.hypot(a, b)
  if (s.cls === 'elliptical') {
    return ellipticalLight(rr, a, b, out)
  }
  if (s.cls === 'irregular') {
    return irregularLight(s, a, b, out)
  }
  const th = Math.atan2(b, a)
  const disc = Math.exp(-rr / 0.27)
  const bulge = s.bulge * Math.exp(-Math.pow(rr / 0.07, 0.9))
  const phi = th - Math.log(rr + 0.03) * s.cotPitch
  const m = s.arms
  const wave = 0.5 + 0.5 * Math.cos(m * (phi - s.phase))
  const n = valueNoise(a * 5 + 11, b * 5 + 5, s.seed)
  const start = s.cls === 'barred' ? s.barLen * 0.85 : 0.07
  const arm = Math.pow(wave, FORM_LOOK.armSharpness * (m === 4 ? 1.3 : 1)) * (0.55 + 0.9 * n) * smooth(start, start + 0.12, rr)
  let light = disc * (FORM_LOOK.base + FORM_LOOK.gain * arm) + bulge
  let young = Math.min(1, arm * 1.2) * smooth(0.1, 0.3, rr)
  const lw = 0.5 + 0.5 * Math.cos(m * (phi - s.phase) - 1.15)
  let dust = Math.pow(lw, 6) * smooth(start * 0.8, start + 0.15, rr) * (1 - smooth(0.55, 0.95, rr)) * (0.7 + 0.6 * n)
  if (s.cls === 'barred') {
    const bt = s.phase + Math.log(s.barLen + 0.03) * s.cotPitch
    const ca = Math.cos(bt)
    const sa = Math.sin(bt)
    const x = a * ca + b * sa
    const y = -a * sa + b * ca
    light += 0.75 * Math.exp(-((x / s.barLen) ** 4) - (y / (s.barLen * 0.2)) ** 2)
    const ring = 0.25 * Math.exp(-(((rr - s.barLen * 1.05) / 0.035) ** 2))
    light += ring * (0.6 + 0.8 * n)
    young = Math.max(young, ring * 2)
    const lane = Math.exp(-(((Math.abs(y) - s.barLen * 0.13) / (s.barLen * 0.05)) ** 2)) * Math.exp(-((x / s.barLen) ** 4)) * smooth(0.05, 0.12, Math.abs(x))
    dust = Math.max(dust, lane * 0.8)
  }
  out.light = light
  out.young = young
  out.dust = dust * FORM_LOOK.dust
  return out
}

/* The knots in the face-on plane, mirrored by the spec's hand as the light is. */
export function knotAt(s: FormSpec, k: number): FormKnot {
  const knot = s.knots[k]
  return { a: knot.a, b: knot.b * s.hand, size: knot.size, pink: knot.pink }
}
