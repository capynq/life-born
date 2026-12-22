import { hash32 } from '../sim/rng'
import { BALL, EXTENT, SHELL, TONE } from './galaxyForm.constants'
import { armAngle, mix, smooth, unit, type GalaxySpec } from './galaxyShape'

/* The light of a galaxy at a point of its own plane, in radii: what turns with it (old light, new light, dust) and what does not (the bulge, or the whole of a ball). */
export interface FieldLight {
  old: number
  young: number
  dust: number
}

const TAU = 2 * Math.PI
const UINT32 = 4294967296

function cell(seed: number, i: number, j: number): number {
  return hash32((seed + Math.imul(i, 374761393)) >>> 0, Math.imul(j, 668265263) >>> 0) / UINT32
}

/* Smooth noise; `wrap` closes it round in x, for polar use. */
export function smoothNoise(x: number, y: number, seed: number, wrap = 0): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const a = x - xi
  const b = y - yi
  const u = a * a * (3 - 2 * a)
  const v = b * b * (3 - 2 * b)
  const x0 = wrap > 0 ? ((xi % wrap) + wrap) % wrap : xi
  const x1 = wrap > 0 ? (x0 + 1) % wrap : xi + 1
  const top = cell(seed, x0, yi)
  const low = cell(seed, x0, yi + 1)
  const p = top + (cell(seed, x1, yi) - top) * u
  return p + (low + (cell(seed, x1, yi + 1) - low) * u - p) * v
}

/* `fine` 0 to 1 keeps small detail out of small sprites. */
export function turningLight(spec: GalaxySpec, a: number, b: number, fine: number, out: FieldLight): FieldLight {
  out.old = 0
  out.young = 0
  out.dust = 0
  const r = Math.hypot(a, b)
  if (r > EXTENT) {
    return out
  }
  if (spec.disc > 0) {
    discLight(spec, a, b, r, fine, out)
  } else if (spec.clump > 0) {
    cloudLight(spec, a, b, r, fine, out)
  }
  return out
}

function discLight(spec: GalaxySpec, a: number, b: number, r: number, fine: number, out: FieldLight): void {
  const { disc, life, hand } = spec
  const edge = 1 - smooth(0.86, 1.08, r)
  const angle = Math.atan2(b, a)
  /* Polar noise wound with the arms: clouds stretch along them, not across. */
  const wound = (angle + hand * spec.cotPitch * Math.log(r + 0.04)) / TAU
  const round = wound - Math.floor(wound)
  const broad = smoothNoise(round * 14, r * 9, spec.seed + 5, 14)
  const small = smoothNoise(round * 34, r * 22, spec.seed + 9, 34)
  const cloud = mix(0.62, 0.55 * broad + 0.45 * small, 0.35 + 0.65 * fine)
  const width = mix(0.95, 0.6, smooth(0.1, 0.8, r)) * mix(1.2, 1, fine) * spec.armWidth
  const from = smooth(spec.armsFrom * 0.7, spec.armsFrom + 0.1, r)
  const torn = smooth(0.3, 0.5, broad * 0.6 + small * 0.4)
  let arm = 0
  let lane = 0
  let spur = 0
  for (let k = 0; k < spec.arms.length; k++) {
    let d = (angle - armAngle(spec, k, Math.max(0.02, r))) * hand
    d -= TAU * Math.round(d / TAU)
    const { length, strength } = spec.arms[k]
    const on = from * (1 - smooth(length - 0.12, length, r)) * strength
    /* Sharp on the leading, inner side where gas piles up; soft behind. */
    arm = Math.max(arm, on * Math.exp(-((d / (d > 0 ? width * 0.42 : width)) ** 2)))
    lane = Math.max(lane, on * torn * Math.exp(-(((d - width * 0.36) / (0.1 + 0.07 * broad)) ** 2)))
    spur = Math.max(spur, on * Math.exp(-(((d + width * 1.35) / (width * 0.6)) ** 2)) * smooth(0.52, 0.72, broad))
  }
  const crisp = disc * (0.35 + 0.65 * life)
  out.old = disc * edge * (0.5 * Math.exp(-r / 0.25) * (1 - 0.4 * crisp * (1 - arm)) + (0.34 + 0.5 * (1 - life)) * arm * Math.exp(-r / 0.5) * (1 - life * 0.55))
  out.young = disc * (0.14 + 0.86 * life) * edge * (arm * (0.45 + 1.05 * cloud) * Math.exp(-r / 1.15) + 0.4 * spur * Math.exp(-r / 0.9) + 0.3 * Math.exp(-r / 0.55) * (0.4 + cloud))
  out.dust = disc * (0.25 + 0.75 * life) * lane * (0.55 + 0.6 * small) * (1 - smooth(0.6, 0.95, r)) * smooth(0.05, 0.14, r)
  if (spec.ring) {
    const q = Math.exp(-(((r - 0.56) / 0.05) ** 2)) * disc
    out.young += q * 0.5 * (0.4 + 0.8 * cloud) * (0.35 + life)
    out.old += q * 0.16
  }
  if (spec.bar > 0) {
    barLight(spec, a, b, out)
  }
}

function barLight(spec: GalaxySpec, a: number, b: number, out: FieldLight): void {
  const along = armAngle(spec, 0, spec.armsFrom)
  const x = a * Math.cos(along) + b * Math.sin(along)
  const y = b * Math.cos(along) - a * Math.sin(along)
  const half = spec.bar * 0.24
  out.old += spec.disc * 0.85 * Math.exp(-((x / spec.bar) ** 4) - (Math.abs(y) / half) ** 2.4)
  if (x * spec.hand * Math.sign(y || 1) > 0.04) {
    out.dust = Math.max(out.dust, spec.disc * (0.3 + 0.6 * spec.life) * Math.exp(-(((Math.abs(y) - half * 0.62) / (half * 0.24)) ** 2) - (x / spec.bar) ** 6))
  }
}

/* A young galaxy without a spin: a few clouds of new stars, off centre, with holes blown between them. */
function cloudLight(spec: GalaxySpec, a: number, b: number, r: number, fine: number, out: FieldLight): void {
  const { clump } = spec
  let near = 0
  for (const c of spec.clouds) {
    near = Math.max(near, Math.exp(-((a - c.a) ** 2 + (b - c.b) ** 2) / (2 * c.size * c.size)))
  }
  const broad = smoothNoise(a * 5 + 9, b * 5 + 3, spec.seed + 21)
  const both = mix(broad, 0.5 * broad + 0.5 * smoothNoise(a * 11 + 9, b * 11 + 3, spec.seed + 22), fine)
  out.young = clump * (0.95 * near * (0.35 + both) + 0.34 * Math.exp(-r / 0.4) * both) * (1 - smooth(0.86, 1.08, r))
  out.old = clump * 0.3 * Math.exp(-r / 0.26)
  out.dust = clump * 0.8 * smooth(0.55, 0.72, 1 - broad) * Math.exp(-r / 0.5) * (0.5 + 0.5 * near)
}

/* The bulge or the whole ball, at (u, v) already opened by its own roundness. */
export function stillLight(spec: GalaxySpec, u: number, v: number): number {
  const r = Math.hypot(u, v)
  const bulge = 1.1 * Math.exp(-Math.pow(r / spec.bulge, 1.15) * 0.9) * mix(0.55, 1, spec.disc)
  if (spec.disc > 0) {
    return bulge
  }
  /* Set by the colour it ends as: it sinks through every tone and thins out to nothing before its edge, so no rim shows. */
  let fall = BALL.peak * Math.exp(-Math.pow(r / BALL.scale, BALL.power))
  if (spec.shells > 0) {
    /* A ball that ate another galaxy keeps faint shells of it. */
    const angle = Math.atan2(v, u) - unit(spec.seed, 70) * TAU
    for (let k = 0; k < SHELL.count; k++) {
      const off = (r - SHELL.first - SHELL.apart * k) / (r > SHELL.first + SHELL.apart * k ? SHELL.out : SHELL.in)
      fall += spec.shells * SHELL.light * smooth(0.1, 0.9, Math.cos(angle - (k % 2) * Math.PI)) * Math.exp(-off * off)
    }
  }
  fall *= Math.pow(Math.max(0, 1 - (r / BALL.end) ** 2), BALL.thin)
  return bulge + (1 - 0.72 * spec.clump) * Math.pow(fall, 1 / TONE.gamma)
}
