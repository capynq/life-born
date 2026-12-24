import type { Climate, Surface } from '../surface/types'
import { ORBIT_BACK, ORBIT_FRONT } from '../surface/overlay'
import { homeRingPass } from './closeGlobeOrbit'
import type { Framebuffer } from './framebuffer'
import type { GroundView } from './relief/groundView'
import type { ColonyView } from './colonies/colonyView'
import type { LivingLayer } from './living/livingLayer'
import type { WorldFacts } from './living/livingWorld'
import { drawSmallGlobe } from './relief/smallGlobe'
import type { WorldMap } from './worldMap'

export interface GlobeOptions {
  rotation: number
  tilt?: number
  lightDir: { x: number; y: number }
  axialTilt?: number
  season?: number
  clouds?: boolean
  gameTime?: number
  rings?: boolean
  /* A world's ground that sharpens over the next draws, for a picture drawn again and again; without it the whole ground is made at once. */
  ground?: GroundView
  /* How far the winds of a cloud deck have run (relief/deckDrift.ts); a picture that never moves leaves it out. */
  drift?: number
  /* How far the clouds have slid round (relief/cloudClock.ts), in turns. */
  sky?: number
  /* The home world's map, where the page holds it: its real towns light the night. */
  map?: WorldMap | null
  /* What a people from elsewhere has built on it, brought up to date by the picture's owner. */
  colony?: ColonyView
  /* What happens on the world (living/livingLayer.ts), for a picture that shows it: its layer and what the world is. */
  living?: { layer: LivingLayer; facts: WorldFacts | null; locked: boolean; once: boolean }
  /* Off under a view that marks the towns itself. */
  towns?: boolean
}

export * from './globeLight'

/* A globe drawn by itself on the framebuffer, by its ground or its cloud deck (relief/smallGlobe.ts), with its rings and its people's home ring. */
export function drawGlobe(
  fb: Framebuffer,
  emissive: Float32Array | undefined,
  cx: number,
  cy: number,
  radiusPx: number,
  surface: Surface,
  opts: GlobeOptions,
  climate?: Climate,
): void {
  if (!(radiusPx >= 1)) {
    return
  }
  const homeRing = climate?.orbits
  if (homeRing !== undefined) {
    homeRingPass(fb, homeRing, cx, cy, radiusPx, opts.gameTime ?? 0, ORBIT_BACK)
  }
  drawSmallGlobe(fb, emissive, cx, cy, radiusPx, surface, opts, climate)
  if (homeRing !== undefined) {
    homeRingPass(fb, homeRing, cx, cy, radiusPx, opts.gameTime ?? 0, ORBIT_FRONT)
  }
}
