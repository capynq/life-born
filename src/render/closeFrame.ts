import { Z0 } from './closeup'
import { closeMoonPathsPx, moonPathsPx } from './moonLayout'
import { moonAnchorInto, type Point } from './planetGeometry'
import { drawnOffsetInto, type MoonSpec, type Offset, type PlanetSpec, type SystemSpec } from '../systems'

const TAU = 2 * Math.PI

export const HANDOFF_GLOBE_MIN_PX = 10

export const MOON_SEED_OFFSET = 1000

export const MOON_SEED_STRIDE = 64

export interface Light {
  x: number
  y: number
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

const orbitScratch: number[] = []

export function moonWorldOrbit(spec: SystemSpec, planetIndex: number, moonIndex: number): number {
  return closeMoonPathsPx(spec, spec.planets[planetIndex], orbitScratch)[moonIndex] / Z0
}

/* A moon's path in world units as it is drawn at `zoom`: past Z0 it grows with the view, under it the map's layout draws it in. */
export function moonDrawnOrbit(spec: SystemSpec, planetIndex: number, moonIndex: number, zoom: number): number {
  if (zoom >= Z0) {
    return moonWorldOrbit(spec, planetIndex, moonIndex)
  }
  return moonPathsPx(spec, spec.planets[planetIndex], zoom, orbitScratch)[moonIndex] / zoom
}

export function planetOffsetInto(out: Offset, spec: SystemSpec, planetIndex: number, t: number): Offset {
  const p = spec.planets[planetIndex]
  drawnOffsetInto(out, p.x, p.e, p.omega, p.m0, p.period, t)
  return out
}

const anchorScratch: Point = { x: 0, y: 0 }

export function moonOffsetInto(out: Offset, spec: SystemSpec, planetIndex: number, moonIndex: number, t: number, zoom = Z0): Offset {
  planetOffsetInto(out, spec, planetIndex, t)
  const moon = spec.planets[planetIndex].moons[moonIndex]
  moonAnchorInto(anchorScratch, 0, 0, moonDrawnOrbit(spec, planetIndex, moonIndex, zoom), moon, t)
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
