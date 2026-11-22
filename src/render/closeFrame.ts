import { bodyRadiusPx, Z0 } from './closeup'
import { bayer } from './dither'
import { moonAnchorInto, moonBoundPx, moonWorldOrbitsPx, planetRadiusPx, type Point } from './planets'
import { drawnOffsetInto, type MoonSpec, type Offset, type PlanetSpec, type SystemSpec } from '../systems'

const TAU = 2 * Math.PI

export const HANDOFF_DISC_MAX_PX = 6

export const HANDOFF_GLOBE_MIN_PX = 10

/* The parent in a moon's sky is drawn at its true radius ratio to the moon, never smaller than the moon and never past this many times it, which keeps the sprite and the frame cost bounded. */
export const PARENT_SKY_MAX_RATIO = 1.5

export const PARENT_SKY_GAP = 0.3

/* ...and never wider than this share of the shorter view side, unless the moon itself is. */
export const PARENT_SKY_VIEW_SHARE = 0.5

export function parentSkyRatio(parentRadiusEarth: number, moonRadiusEarth: number): number {
  const ratio = moonRadiusEarth > 0 ? parentRadiusEarth / moonRadiusEarth : PARENT_SKY_MAX_RATIO
  return Math.min(PARENT_SKY_MAX_RATIO, Math.max(1, ratio))
}

export const MOON_SEED_OFFSET = 1000

export const MOON_SEED_STRIDE = 64

export interface Light {
  x: number
  y: number
}

export type HandoffMode = 'disc' | 'mix' | 'globe'

export function globeShare(radiusPx: number): number {
  const t = (radiusPx - HANDOFF_DISC_MAX_PX) / (HANDOFF_GLOBE_MIN_PX - HANDOFF_DISC_MAX_PX)
  return Math.min(1, Math.max(0, t))
}

export function handoffMode(radiusPx: number): HandoffMode {
  const share = globeShare(radiusPx)
  if (share <= 0) {
    return 'disc'
  }
  return share >= 1 ? 'globe' : 'mix'
}

export function pixelUsesGlobe(share: number, x: number, y: number): boolean {
  return share > bayer(x, y)
}

export function parentSkyInto(out: { cx: number; cy: number; r: number }, moonCx: number, moonCy: number, moonRadiusPx: number, bearingX: number, bearingY: number, ratio = PARENT_SKY_MAX_RATIO, viewMinPx = Infinity): void {
  const len = Math.hypot(bearingX, bearingY)
  const ux = len > 0 ? bearingX / len : 1
  const uy = len > 0 ? bearingY / len : 0
  out.r = Math.min(ratio * moonRadiusPx, Math.max(moonRadiusPx, PARENT_SKY_VIEW_SHARE * viewMinPx))
  const reach = moonRadiusPx + out.r + PARENT_SKY_GAP * moonRadiusPx
  out.cx = moonCx + ux * reach
  out.cy = moonCy + uy * reach
}

export function moonAngleAt(moon: MoonSpec, t: number): number {
  return moon.m0 + (TAU * t) / moon.period
}

export function isFrontPhase(angle: number): boolean {
  return Math.sin(angle) >= 0
}

export function orbitSeasonOf(period: number, m0: number, time: number): number {
  if (!(period > 0)) {
    return 0
  }
  const phase = time / period + m0 / TAU
  return phase - Math.floor(phase)
}

export function lightTowardStarInto(out: Light, dx: number, dy: number): Light {
  const len = Math.hypot(dx, dy)
  if (len === 0) {
    out.x = -1
    out.y = 0
    return out
  }
  out.x = -dx / len
  out.y = -dy / len
  return out
}

const worldOrbitScratch: number[] = []

export function moonWorldOrbit(spec: SystemSpec, planetIndex: number, moonIndex: number): number {
  const planet = spec.planets[planetIndex]
  const bound = moonBoundPx(spec, planetIndex, Z0)
  const orbits = moonWorldOrbitsPx(bodyRadiusPx(planetRadiusPx(planet.radiusEarth), Z0), planet, bound, worldOrbitScratch)
  return orbits[moonIndex] / Z0
}

export function planetOffsetInto(out: Offset, spec: SystemSpec, planetIndex: number, t: number): Offset {
  const p = spec.planets[planetIndex]
  drawnOffsetInto(out, p.x, p.e, p.omega, p.m0, p.period, t)
  return out
}

const anchorScratch: Point = { x: 0, y: 0 }

export function moonOffsetInto(out: Offset, spec: SystemSpec, planetIndex: number, moonIndex: number, t: number): Offset {
  planetOffsetInto(out, spec, planetIndex, t)
  const moon = spec.planets[planetIndex].moons[moonIndex]
  moonAnchorInto(anchorScratch, 0, 0, moonWorldOrbit(spec, planetIndex, moonIndex), moon, t)
  out.dx += anchorScratch.x
  out.dy += anchorScratch.y
  return out
}

export function moonSpecAsPlanet(moon: MoonSpec): PlanetSpec {
  return {
    name: moon.name,
    index: 0,
    x: 0,
    e: moon.e,
    omega: moon.omega,
    m0: moon.m0,
    period: moon.period,
    composition: 'rocky',
    massEarth: 0,
    radiusEarth: moon.radiusEarth,
    wet: false,
    moons: [],
  }
}
