import { type PlanetSpec } from '../systems'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { TAU, LOOK, ORBIT_MAX_DOTS, MOON_DOT_PX, PLANET_LIT_T, moonDrawPx, moonVisible, moonOrbitsBlendPx, moonAnchorInto, moonOrbitScratch } from './planetGeometry'
import { put, disc } from './planetPrimitives'
import type { Point } from './planetGeometry'

const MOON_INDEX = C.haze

const MOON_INDEX_ALPHA = 0.35

const MOON_RING_STEP_PX = 3

const scratchPoint: Point = { x: 0, y: 0 }

export function drawMoonRing(
  fb: Framebuffer,
  sx: number,
  sy: number,
  orbit: number,
  alpha: number,
  blocked: ((x: number, y: number) => boolean) | null,
): void {
  const dots = Math.min(ORBIT_MAX_DOTS, Math.max(12, Math.ceil((TAU * orbit) / MOON_RING_STEP_PX)))
  for (let k = 0; k < dots; k++) {
    const a = (TAU * k) / dots
    const x = sx + orbit * Math.cos(a)
    const y = sy + orbit * Math.sin(a)
    if (blocked !== null && blocked(x, y)) {
      continue
    }
    put(fb, x, y, MOON_INDEX, alpha * MOON_INDEX_ALPHA)
  }
}

export function drawMoons(
  fb: Framebuffer,
  sx: number,
  sy: number,
  planetPx: number,
  planetBasePx: number,
  p: PlanetSpec,
  boundPx: number,
  zoom: number,
  t: number,
  alpha: number,
): void {
  const orbits = moonOrbitsBlendPx(planetPx, p, boundPx, zoom, moonOrbitScratch)
  for (const orbit of orbits) {
    if (moonVisible(orbit) && alpha > 0) {
      drawMoonRing(fb, sx, sy, orbit, alpha, null)
    }
  }
  for (let j = 0; j < p.moons.length; j++) {
    const m = p.moons[j]
    const orbit = orbits[j]
    if (!moonVisible(orbit) || alpha <= 0) {
      continue
    }
    moonAnchorInto(scratchPoint, sx, sy, orbit, m, t)
    const moonPx = moonDrawPx(planetBasePx, m, p.radiusEarth, zoom)
    if (moonPx > MOON_DOT_PX) {
      const look = LOOK.barren
      disc(fb, scratchPoint.x, scratchPoint.y, moonPx, look.shade, look.lit, PLANET_LIT_T, alpha)
    } else {
      put(fb, scratchPoint.x, scratchPoint.y, MOON_INDEX, alpha)
    }
  }
}
