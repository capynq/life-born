import { MOON_XM_REF, orbitGapWorld, drawnOffsetInto, type Offset, type PlanetClass, type MoonSpec, type PlanetSpec, type SystemSpec } from '../systems'
import { C } from './palette'
import { bodyRadiusPx, moonBasePx, Z0 } from './closeup'
import { planeOf } from './moonPlane'

export interface Point {
  x: number
  y: number
}

export interface Look {
  lit: number
  shade: number
}

export const TAU = 2 * Math.PI

export const LOOK: Record<PlanetClass, Look> = {
  lava: { lit: C.lava, shade: C.crust },
  desert: { lit: C.desert, shade: C.ochre },
  ocean: { lit: C.ocean, shade: C.oceanMid },
  temperate: { lit: C.cyan, shade: C.teal },
  frozen: { lit: C.snow, shade: C.glacier },
  'super-earth': { lit: C.haze, shade: C.steel },
  'gas-giant': { lit: C.sand, shade: C.peach },
  'ice-giant': { lit: C.ice, shade: C.cyan },
  barren: { lit: C.rock, shade: C.darkRock },
  greenhouse: { lit: C.sulfur, shade: C.toxic },
  'sub-neptune': { lit: C.mist, shade: C.steel },
  'hot-jupiter': { lit: C.peach, shade: C.ember },
  'icy-ocean': { lit: C.glacier, shade: C.oceanMid },
}

export const ORBIT_MAX_DOTS = 2000

const MOON_ORBIT_PX_PER_PLANET_PX = 8

const MOON_CLEAR_PLANET_MULT = 1.5

const MOON_DISTINCT_GAP_DIAMS = 2.5

export const MOON_MIN_ORBIT_PX = 3

/* The least room between a planet's disc and a moon that is drawn. */
export const MOON_CLEAR_PX = 0.5

/* The room a crowded planet's inner moon keeps from the disc. */
const MOON_CROWD_CLEAR_PX = 1

export const MOON_HILL_FRACTION = 0.35

export const MOON_DOT_PX = 1

export const PLANET_MIN_PX = 1

const PLANET_MAX_PX = 6


const PLANET_LOG_GAIN = 2.5

const scratchOffset: Offset = { dx: 0, dy: 0 }

const MOON_BLEND_START = 0.5

const moonBlendWorldScratch: number[] = []

const moonBlendSystemScratch: number[] = []

export function planetRadiusPx(radiusEarth: number): number {
  return Math.min(PLANET_MAX_PX, Math.max(PLANET_MIN_PX, 1 + PLANET_LOG_GAIN * Math.log10(1 + radiusEarth)))
}

export function lookFor(cls: PlanetClass): Look {
  return LOOK[cls]
}

export function moonDrawPx(planetBasePx: number, moon: MoonSpec, planetRadiusEarth: number, zoom: number): number {
  if (zoom <= Z0) {
    return 0
  }
  return Math.max(MOON_DOT_PX, bodyRadiusPx(moonBasePx(planetBasePx, moon.radiusEarth, planetRadiusEarth), zoom))
}

export function moonBoundPx(spec: SystemSpec, planetIndex: number, ppw: number): number {
  return MOON_HILL_FRACTION * orbitGapWorld(spec, planetIndex) * ppw
}

export function moonOrbitPx(planetPx: number, moon: MoonSpec, boundPx: number): number {
  return Math.min(planetPx * MOON_ORBIT_PX_PER_PLANET_PX * (moon.xm / MOON_XM_REF), boundPx)
}

/* The nearest a crowded planet's inner moon comes to its centre: by the planet's own size, and clear of the disc it is drawn at (`planetPx`), which may be larger. The moons themselves are never drawn larger. */
function moonClearPx(planetPx: number, planet: PlanetSpec, inner: MoonSpec): number {
  const own = planetRadiusPx(planet.radiusEarth)
  return Math.max(own * MOON_CLEAR_PLANET_MULT, planetPx + MOON_CROWD_CLEAR_PX) + moonBasePx(own, inner.radiusEarth, planet.radiusEarth)
}

export function moonOrbitsPx(planetPx: number, planet: PlanetSpec, boundPx: number, out: number[]): number[] {
  const moons = planet.moons
  let freeMin = Infinity
  let freeMax = -Infinity
  let inner = 0
  for (let i = 0; i < moons.length; i++) {
    const free = planetPx * MOON_ORBIT_PX_PER_PLANET_PX * (moons[i].xm / MOON_XM_REF)
    out[i] = free
    if (free < freeMin) {
      freeMin = free
      inner = i
    }
    freeMax = Math.max(freeMax, free)
  }
  out.length = moons.length
  if (moons.length === 0 || freeMax <= boundPx) {
    return out
  }
  const clearPx = moonClearPx(planetPx, planet, moons[inner])
  const lo = Math.min(Math.max(clearPx, MOON_MIN_ORBIT_PX), boundPx)
  const span = freeMax - freeMin
  for (let i = 0; i < moons.length; i++) {
    out[i] = span > 0 ? lo + ((boundPx - lo) * (out[i] - freeMin)) / span : boundPx
  }
  return out
}

export function moonWorldOrbitsPx(planetPx: number, planet: PlanetSpec, boundPx: number, out: number[]): number[] {
  const moons = planet.moons
  moonOrbitsPx(planetPx, planet, boundPx, out)
  if (moons.length === 0) {
    return out
  }
  const own = planetRadiusPx(planet.radiusEarth)
  let inner = 0
  let freeMax = -Infinity
  let diamPx = 0
  for (let i = 0; i < moons.length; i++) {
    if (moons[i].xm < moons[inner].xm) {
      inner = i
    }
    freeMax = Math.max(freeMax, planetPx * MOON_ORBIT_PX_PER_PLANET_PX * (moons[i].xm / MOON_XM_REF))
    diamPx = Math.max(diamPx, 2 * moonBasePx(own, moons[i].radiusEarth, planet.radiusEarth))
  }
  const clearPx = moonClearPx(planetPx, planet, moons[inner])
  if (!(freeMax > boundPx) || Math.max(clearPx, MOON_MIN_ORBIT_PX) < boundPx) {
    return out
  }
  const step = MOON_DISTINCT_GAP_DIAMS * diamPx
  for (let i = 0; i < moons.length; i++) {
    let rank = 0
    for (let j = 0; j < moons.length; j++) {
      if (moons[j].xm < moons[i].xm || (moons[j].xm === moons[i].xm && j < i)) {
        rank++
      }
    }
    out[i] = clearPx + rank * step
  }
  return out
}

/* A moon shows once its path has room to be seen and stands clear of its planet's disc. */
export function moonVisible(orbitPx: number, planetPx: number): boolean {
  return moonRoomPx(orbitPx, planetPx) >= 0
}

/* The same for one moon of it, which may still be dust in its giant's birth disc. */
export function moonShown(moon: MoonSpec, orbitPx: number, planetPx: number): boolean {
  return moonVisible(orbitPx, planetPx) && planeOf(moon)?.shown !== false
}

/* How far a moon's path stands past where it first shows, under 0 while it does not. */
export function moonRoomPx(orbitPx: number, planetPx: number): number {
  return orbitPx - Math.max(MOON_MIN_ORBIT_PX, planetPx + MOON_CLEAR_PX)
}

export function moonLayoutBlend(zoom: number): number {
  const t = (zoom / Z0 - MOON_BLEND_START) / (1 - MOON_BLEND_START)
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/* `closePx` is the planet's drawn size at Z0, which the layout past Z0 goes by. That layout is never the tighter one at Z0, so a path only takes it on as far as it leads outward, and no moon comes nearer on screen on the way in. One held at its bound can still be overtaken, until this layout leads it out, by a disc that grows faster than the bound does (planetSize.ts): a few lone moons. */
export function moonOrbitsBlendPx(planetPx: number, closePx: number, planet: PlanetSpec, boundPx: number, zoom: number, out: number[]): number[] {
  const w = moonLayoutBlend(zoom)
  if (w <= 0 || planet.moons.length === 0) {
    return moonOrbitsPx(planetPx, planet, boundPx, out)
  }
  const scale = zoom / Z0
  const world = moonWorldOrbitsPx(closePx, planet, boundPx / scale, moonBlendWorldScratch)
  if (w >= 1) {
    out.length = planet.moons.length
    for (let i = 0; i < planet.moons.length; i++) {
      out[i] = world[i] * scale
    }
    return out
  }
  const system = moonOrbitsPx(planetPx, planet, boundPx, moonBlendSystemScratch)
  out.length = planet.moons.length
  for (let i = 0; i < planet.moons.length; i++) {
    out[i] = system[i] + Math.max(0, world[i] * scale - system[i]) * w
  }
  return out
}

export function moonAnchorInto(out: Point, planetX: number, planetY: number, orbitPx: number, moon: MoonSpec, t: number): Point {
  const angle = moon.m0 + (TAU * t) / moon.period
  const u = orbitPx * Math.cos(angle)
  const v = orbitPx * Math.sin(angle)
  const plane = planeOf(moon)
  out.x = planetX + (plane === undefined ? u : u * plane.cos - v * plane.flat * plane.sin)
  out.y = planetY + (plane === undefined ? v : u * plane.sin + v * plane.flat * plane.cos)
  return out
}

export function planetAnchorInto(out: Point, cx: number, cy: number, ppw: number, p: PlanetSpec, t: number): Point {
  drawnOffsetInto(scratchOffset, p.x, p.e, p.omega, p.m0, p.period, t)
  out.x = cx + scratchOffset.dx * ppw
  out.y = cy + scratchOffset.dy * ppw
  return out
}

export const moonOrbitScratch: number[] = []
