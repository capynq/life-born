import { drawnOrbitRadius, planetStateFor, starLight, type PlanetClass, type PlanetSpec, type StarLight, type SystemSpec } from '../systems'
import type { Framebuffer } from './framebuffer'
import { RAMP } from './palette'
import { emitDisc, fillCircle } from './raster'
import { starTone } from './stars'
import { ringSpecFor, type RingSpec } from '../surface/rings'
import { isHabitable } from '../systems/habitability'
import { pairKeepsPlanet, type PairDisplay } from '../systems/pairDisplay'
import { pairKeepsBelt } from '../systems/pairOrbit'
import type { Light } from './closeFrame'
import type { CloseBodyRig } from './closeBodyRig'
import { TAU, planetAnchorInto, LOOK } from './planetGeometry'
import { moonPathsPx } from './moonLayout'
import { drawMoons } from './planetMoons'
import { drawnPlanetPx } from './planetSize'
import { put, ring } from './planetPrimitives'
import { drawFormingRings } from './planetDust'
import { dotMorph } from './morphBook'
import type { Point } from './planetGeometry'
import { drawBelt } from './systemBelts'
import { drawOrbit } from './systemOrbits'
import { BELT_FROM_ALPHA, FROST_ALPHA, FROST_DASH_ON, FROST_DASH_PERIOD, FROST_INK, FROST_MAX_DOTS, HZ_DENSITY, HZ_INK, ORBIT_FROM_ALPHA } from './systemSpace.constants'
import type { SystemTag, TagDisc } from './systemTag'
import { drawFlatWorld, drawLavaGlow, drawWorld, globeOnMap, worldReachPx } from './smallWorld'
import { drawBirthDisc } from './birthDisc/discDraw'
import { wearOf } from './worldWear/wearBook'
import { drawWearTail, drawWorn, tailTag, wearReachPx } from './worldWear/wearDraw'
import { ballShare, shownPlanetPx } from './worldWear/wornSize'
import { discPlaceOf, discReachPx, discRoom, discSeenPx, discTags, ringShareOf } from './birthDisc/discPlace'
import type { StarBehind } from './birthDisc/discCrossing'

export interface SystemAnchor {
  starId: number
  x: number
  y: number
}

export interface SystemVisibility {
  systemVisible: boolean
  habitableVisible: boolean
  lavaVisible: boolean
  systemAt?: SystemAnchor
  habitableAt?: SystemAnchor
  lavaAt?: SystemAnchor
}

export interface FormingRings {
  planets: readonly PlanetSpec[]
  bits: number
}

/* The picture of one world of a drawn system, shared with the close-up (app/systemWorlds.ts); null while it is not made, or for one too many. */
export type WorldRigOf = (planetIndex: number, light: Light, time: number) => CloseBodyRig | null

export interface FrontOptions {
  emissive: boolean
  /* The planets' names waiting for a place, and every disc a tag keeps off. */
  names: SystemTag[] | null
  discs: TagDisc[] | null
  visibility: SystemVisibility | null
  gapSpec?: SystemSpec
  skipMask?: number
  pair?: PairDisplay | null
  rigOf?: WorldRigOf | null
  /* The star's disc, where the worlds drawn pass before it. */
  star?: StarBehind | null
}


/* Moons further out than this many px from their planet leave the tags free to stand between. */
const TAG_MOON_REACH_PX = 14

const STAR_GLOW_RADIUS_MULT = 3
const STAR_GLOW = 0.6
const STAR_CORE_BASE_PX = 2
const STAR_CORE_LOG_GAIN = 1.2
const STAR_CORE_MAX_PX = 6

function reachesFramebuffer(fb: Framebuffer, x: number, y: number, reach: number): boolean {
  return x + reach >= 0 && x - reach <= fb.width && y + reach >= 0 && y - reach <= fb.height
}

/* The dim ground of a system, drawn before its star and worlds: the green zone, the frost line, each world's orbit at time `t`, forming rings and the belts (the same for the same `seed`); round a pair only what it can keep. `whole` is the system with the worlds that are not shown, by which sizes are set. */
export function drawSystemBack(
  fb: Framebuffer,
  cx: number,
  cy: number,
  ppw: number,
  spec: SystemSpec,
  light: StarLight,
  t: number,
  seed: number,
  alpha: number,
  pair: PairDisplay | null = null,
  forming: FormingRings | null = null,
  whole: SystemSpec = spec,
): void {
  if (alpha <= 0) {
    return
  }
  ring(fb, cx, cy, drawnOrbitRadius(light.hzInnerX) * ppw, drawnOrbitRadius(light.hzOuterX) * ppw, HZ_INK, HZ_DENSITY * alpha)
  drawFrost(fb, cx, cy, drawnOrbitRadius(light.frostX) * ppw, alpha * FROST_ALPHA)
  for (const p of spec.planets) {
    if (alpha >= ORBIT_FROM_ALPHA && (pair === null || pairKeepsPlanet(pair, p))) {
      const disc = discPlaceOf(whole, p, ppw)
      drawOrbit(fb, cx, cy, ppw, p, shownPlanetPx(whole, p, ppw), t, alpha, disc !== null && disc.alpha > 0 ? disc.shape : null)
    }
  }
  if (forming !== null) {
    drawFormingRings(fb, cx, cy, ppw, forming.planets, forming.bits, alpha)
  }
  if (alpha >= BELT_FROM_ALPHA) {
    spec.belts.forEach((belt, k) => {
      if (pair === null || pairKeepsBelt(pair, belt)) {
        drawBelt(fb, cx, cy, ppw, seed + k, belt, t, alpha)
      }
    })
  }
}

const anchor: Point = { x: 0, y: 0 }
const toStar: Light = { x: 0, y: 0 }
const moonPaths: number[] = []

export function drawSystemFront(
  fb: Framebuffer,
  cx: number,
  cy: number,
  ppw: number,
  spec: SystemSpec,
  light: StarLight,
  t: number,
  alpha: number,
  options: FrontOptions,
): void {
  if (alpha <= 0) {
    return
  }
  const gapSpec = options.gapSpec ?? spec
  for (const p of spec.planets) {
    if (options.pair && !pairKeepsPlanet(options.pair, p)) {
      continue
    }
    const state = planetStateFor(p, light)
    planetAnchorInto(anchor, cx, cy, ppw, p, t)
    const r = drawnPlanetPx(gapSpec, p, ppw)
    const paths = moonPathsPx(gapSpec, p, ppw, moonPaths)
    const disc = discPlaceOf(gapSpec, p, ppw)
    const ringShare = ringShareOf(disc)
    const rings = ringShare > 0 ? ringSpecFor(p, state.cls) : null
    const wear = wearOf(p)
    const shown = r * ballShare(wear)
    const body = worldReachPx(shown, rings)
    const discPx = discReachPx(disc)
    const moons = Math.max(0, ...paths)
    if (((options.skipMask ?? 0) >>> p.index) % 2 === 0 && reachesFramebuffer(fb, anchor.x, anchor.y, Math.max(body, discPx, moons + 1, wearReachPx(wear, r)))) {
      const reach = Math.hypot(cx - anchor.x, cy - anchor.y) || 1
      toStar.x = (cx - anchor.x) / reach
      toStar.y = (cy - anchor.y) / reach
      const half = (which: 'far' | 'near'): void => {
        if (disc !== null) {
          drawBirthDisc(fb, disc, anchor.x, anchor.y, toStar, alpha, which, options.star)
        }
      }
      if (wear !== null) {
        drawWearTail(fb, p, wear, anchor.x, anchor.y, r, toStar, alpha)
        tailTag(options.discs, wear, anchor.x, anchor.y, r, toStar)
      }
      half('far')
      drawMoons(fb, anchor.x, anchor.y, shown, p, paths, ppw, t, alpha, toStar, light.frostX, true)
      drawWorn(fb, p, wear, anchor.x, anchor.y, r, toStar, alpha, (size) => {
        drawPlanet(fb, ppw, size, p, state.cls, rings, ringShare, light, t, options, alpha)
      })
      half('near')
      drawMoons(fb, anchor.x, anchor.y, shown, p, paths, ppw, t, alpha, toStar, light.frostX, false)
    }
    if (options.visibility !== null) {
      if (state.cls === 'lava') {
        options.visibility.lavaVisible = true
      }
      if (isHabitable(state)) {
        options.visibility.habitableVisible = true
      }
    }
    const kept = Math.max(body, moons <= body + TAG_MOON_REACH_PX ? moons + 1 : 0)
    options.discs?.push({ x: anchor.x, y: anchor.y, r: kept })
    if (disc !== null && options.discs !== null && discSeenPx(disc) > kept) {
      discTags(options.discs, disc, anchor.x, anchor.y)
    }
    options.names?.push({ text: p.name, x: anchor.x, y: anchor.y, ...discRoom(disc, kept), size: p.radiusEarth })
  }
}

/* The system a lab draws, whole; the names of its planets with their places when `names` is set. */
export function drawSystem(
  fb: Framebuffer,
  cx: number,
  cy: number,
  pxPerWorld: number,
  spec: SystemSpec,
  gameMass: number,
  t: number,
  opts: { names?: SystemTag[]; discs?: TagDisc[]; emissive?: boolean } = {},
): void {
  const light = starLight(gameMass)
  drawSystemBack(fb, cx, cy, pxPerWorld, spec, light, t, 0, 1)
  drawStarDisc(fb, cx, cy, gameMass)
  drawSystemFront(fb, cx, cy, pxPerWorld, spec, light, t, 1, { emissive: opts.emissive === true, names: opts.names ?? null, discs: opts.discs ?? null, visibility: null })
}

function drawFrost(fb: Framebuffer, cx: number, cy: number, r: number, alpha: number): void {
  if (alpha <= 0 || r <= 0) {
    return
  }
  const dots = Math.min(FROST_MAX_DOTS, Math.ceil(TAU * r))
  for (let k = 0; k < dots; k++) {
    if (k % FROST_DASH_PERIOD >= FROST_DASH_ON) {
      continue
    }
    const a = (TAU * k) / dots
    put(fb, cx + r * Math.cos(a), cy + r * Math.sin(a), FROST_INK, alpha)
  }
}

export function systemStarRadiusPx(gameMass: number): number {
  return Math.min(STAR_CORE_MAX_PX, Math.round(STAR_CORE_BASE_PX + STAR_CORE_LOG_GAIN * Math.log10(Math.max(gameMass, 1))))
}

function drawStarDisc(fb: Framebuffer, cx: number, cy: number, gameMass: number): void {
  const tone = starTone(gameMass)
  const ramp = RAMP.star
  const index = ramp[Math.min(ramp.length - 1, Math.round(tone * (ramp.length - 1)))]
  const radius = systemStarRadiusPx(gameMass)
  emitDisc(fb, cx, cy, radius * STAR_GLOW_RADIUS_MULT, index, STAR_GLOW)
  fillCircle(fb, cx, cy, radius, index)
}

/* A world at `anchor`: its own globe once its picture is made, over its class's two tones until then (a world that is changing class dithers from one to the other). */
function drawPlanet(fb: Framebuffer, ppw: number, r: number, p: PlanetSpec, cls: PlanetClass, rings: RingSpec | null, ringShare: number, light: StarLight, t: number, options: FrontOptions, alpha: number): void {
  const rig = globeOnMap(r, ppw, alpha) ? (options.rigOf?.(p.index, toStar, t) ?? null) : null
  const share = rig?.shown ?? 0
  if (share < 1) {
    const banded = p.composition === 'gasGiant' || p.composition === 'hotJupiter'
    const morph = dotMorph(p, cls, light.lum)
    drawFlatWorld(fb, anchor.x, anchor.y, r, LOOK[morph?.from ?? cls], banded, rings, toStar, alpha)
    if (morph !== null) {
      drawFlatWorld(fb, anchor.x, anchor.y, r, LOOK[morph.to], banded, rings, toStar, alpha * morph.share)
    }
    if (options.emissive && cls === 'lava') {
      drawLavaGlow(fb, anchor.x, anchor.y, r, alpha * (1 - share))
    }
  }
  if (rig !== null && share > 0) {
    drawWorld(fb, anchor.x, anchor.y, r, rig, toStar, t, alpha * share, undefined, ringShare)
  }
}
