import { hash32 } from '../sim/rng'
import { WORLD_PER_X, drawnOrbitRadius, planetStateFor, starLight, type PlanetClass, type PlanetSpec, type StarLight, type SystemSpec } from '../systems'
import type { Framebuffer } from './framebuffer'
import { C, RAMP } from './palette'
import { emitDisc, fillCircle } from './raster'
import { starTone } from './stars'
import { ringSpecFor } from '../surface/rings'
import { isHabitable } from '../systems/habitability'
import { pairKeepsPlanet, type PairDisplay } from '../systems/pairDisplay'
import { drawPairOrbit } from './pairs'
import { bodyRadiusPx } from './closeup'
import { TAU, LOOK, ORBIT_MAX_DOTS, PLANET_MIN_PX, PLANET_LIT_T, planetRadiusPx, moonBoundPx, planetAnchorInto, outermostMoonPx } from './planetGeometry'
import { drawMoons } from './planetMoons'
import { put, ring, disc, drawBands } from './planetPrimitives'
import { drawFormingRings } from './planetDust'
import { dotMorph } from './morphBook'
import type { Point } from './planetGeometry'

export interface SystemLabel {
  text: string
  x: number
  y: number
}

export interface LabelCandidate {
  label: SystemLabel
  radius: number
}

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

export interface FrontOptions {
  emissive: boolean
  labels: LabelCandidate[] | null
  visibility: SystemVisibility | null
  gapSpec?: SystemSpec
  skipMask?: number
  pair?: PairDisplay | null
}

const UINT32_SCALE = 1 / 4294967296

const ORBIT_INDEX = C.navy

export const SYSTEM_ORBIT_ALPHA = 0.4

const ORBIT_STEP_PX = 3

const FROST_INDEX = C.indigo

const FROST_ALPHA = 0.5

const FROST_DASH_PERIOD = 6

const FROST_DASH_ON = 3

const FROST_MAX_DOTS = 4000

const HZ_INDEX = C.taiga

const HZ_DENSITY = 0.35

const BELT_ALPHA = 0.7

const BELT_INDEX: Record<'asteroid' | 'kuiper', number> = { asteroid: C.navy, kuiper: C.deep }

const BELT_SALT: Record<'asteroid' | 'kuiper', number> = { asteroid: 0x2b, kuiper: 0x7d }

const RING_HINT_INDEX = C.sand

const RING_HINT_MIN_PX = 3

const RING_HINT_PAD_PX = 2

const LAVA_GLOW_STRENGTH = 0.5

const LAVA_GLOW_PAD = 1

const LABEL_GAP_PX = 3

const LABEL_LIFT_PX = 2

const LABEL_MIN_SEP_PX = 10

const LABEL_MAX = 10

const STAR_GLOW_RADIUS_MULT = 3

const STAR_GLOW = 0.6

const STAR_CORE_BASE_PX = 2

const STAR_CORE_LOG_GAIN = 1.2

const STAR_CORE_MAX_PX = 6

function reachesFramebuffer(fb: Framebuffer, x: number, y: number, reach: number): boolean {
  return x + reach >= 0 && x - reach <= fb.width && y + reach >= 0 && y - reach <= fb.height
}

export function drawSystemBack(
  fb: Framebuffer,
  cx: number,
  cy: number,
  ppw: number,
  spec: SystemSpec,
  light: StarLight,
  alpha: number,
  pair: PairDisplay | null = null,
  forming: FormingRings | null = null,
): void {
  if (alpha <= 0) {
    return
  }
  ring(fb, cx, cy, drawnOrbitRadius(light.hzInnerX) * ppw, drawnOrbitRadius(light.hzOuterX) * ppw, HZ_INDEX, HZ_DENSITY * alpha)
  drawFrost(fb, cx, cy, drawnOrbitRadius(light.frostX) * ppw, alpha * FROST_ALPHA)
  for (const p of spec.planets) {
    drawOrbit(fb, cx, cy, ppw, p, alpha * SYSTEM_ORBIT_ALPHA)
  }
  if (forming !== null) {
    drawFormingRings(fb, cx, cy, ppw, forming.planets, forming.bits, alpha)
  }
  for (const belt of spec.belts) {
    drawBelt(fb, cx, cy, ppw, belt.kind, belt.x0, belt.x1, belt.count, alpha * BELT_ALPHA)
  }
  if (pair !== null) {
    drawPairOrbit(fb, cx, cy, ppw, pair, alpha)
  }
}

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
  const anchor: Point = { x: 0, y: 0 }
  const gapSpec = options.gapSpec ?? spec
  for (let k = 0; k < spec.planets.length; k++) {
    const p = spec.planets[k]
    if (options.pair && !pairKeepsPlanet(options.pair, p)) {
      continue
    }
    const state = planetStateFor(p, light)
    planetAnchorInto(anchor, cx, cy, ppw, p, t)
    const base = planetRadiusPx(p.radiusEarth)
    const r = bodyRadiusPx(base, ppw)
    const bound = p.moons.length > 0 ? moonBoundPx(gapSpec, gapSpec.planets.indexOf(p), ppw) : 0
    const reach = r + RING_HINT_PAD_PX + outermostMoonPx(r, p, bound, ppw)
    if (((options.skipMask ?? 0) >>> p.index) % 2 === 0 && reachesFramebuffer(fb, anchor.x, anchor.y, reach)) {
      const morph = dotMorph(p, state.cls, light.lum)
      drawPlanet(fb, anchor.x, anchor.y, r, p, morph?.from ?? state.cls, options.emissive, alpha)
      if (morph !== null) {
        drawPlanet(fb, anchor.x, anchor.y, r, p, morph.to, options.emissive, alpha * morph.share)
      }
      drawRingHint(fb, anchor.x, anchor.y, r, p, state.cls, alpha)
      if (p.moons.length > 0) {
        drawMoons(fb, anchor.x, anchor.y, r, base, p, bound, ppw, t, alpha)
      }
    }
    if (options.visibility !== null) {
      if (state.cls === 'lava') {
        options.visibility.lavaVisible = true
      }
      if (isHabitable(state)) {
        options.visibility.habitableVisible = true
      }
    }
    if (options.labels !== null) {
      options.labels.push({
        label: { text: p.name, x: anchor.x + r + LABEL_GAP_PX, y: anchor.y - LABEL_LIFT_PX },
        radius: p.radiusEarth,
      })
    }
  }
}

export function placeLabels(candidates: LabelCandidate[]): SystemLabel[] {
  const sorted = [...candidates].sort((a, b) => b.radius - a.radius)
  const placed: SystemLabel[] = []
  for (const { label } of sorted) {
    if (placed.length >= LABEL_MAX) {
      break
    }
    const clash = placed.some((o) => Math.hypot(o.x - label.x, o.y - label.y) < LABEL_MIN_SEP_PX)
    if (!clash) {
      placed.push(label)
    }
  }
  return placed
}

export function drawSystem(
  fb: Framebuffer,
  cx: number,
  cy: number,
  pxPerWorld: number,
  spec: SystemSpec,
  gameMass: number,
  t: number,
  opts: { labels?: boolean; emissive?: boolean } = {},
): SystemLabel[] {
  const light = starLight(gameMass)
  drawSystemBack(fb, cx, cy, pxPerWorld, spec, light, 1)
  drawStarDisc(fb, cx, cy, gameMass)
  const candidates: LabelCandidate[] | null = opts.labels === true ? [] : null
  drawSystemFront(fb, cx, cy, pxPerWorld, spec, light, t, 1, {
    emissive: opts.emissive === true,
    labels: candidates,
    visibility: null,
  })
  return candidates === null ? [] : placeLabels(candidates)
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
    put(fb, cx + r * Math.cos(a), cy + r * Math.sin(a), FROST_INDEX, alpha)
  }
}

function drawOrbit(fb: Framebuffer, cx: number, cy: number, ppw: number, p: PlanetSpec, alpha: number): void {
  const a = p.x * WORLD_PER_X
  const b = a * Math.sqrt(1 - p.e * p.e)
  const cosW = Math.cos(p.omega)
  const sinW = Math.sin(p.omega)
  const extent = drawnOrbitRadius(a * (1 + p.e)) * ppw
  const dots = Math.min(ORBIT_MAX_DOTS, Math.max(12, Math.ceil((TAU * extent) / ORBIT_STEP_PX)))
  for (let k = 0; k < dots; k++) {
    const E = (TAU * k) / dots
    const px = a * (Math.cos(E) - p.e)
    const py = b * Math.sin(E)
    const dx = px * cosW - py * sinW
    const dy = px * sinW + py * cosW
    const len = Math.hypot(px, py)
    const s = (drawnOrbitRadius(len / WORLD_PER_X) / len) * ppw
    put(fb, cx + dx * s, cy + dy * s, ORBIT_INDEX, alpha)
  }
}

function drawBelt(
  fb: Framebuffer,
  cx: number,
  cy: number,
  ppw: number,
  kind: 'asteroid' | 'kuiper',
  x0: number,
  x1: number,
  count: number,
  alpha: number,
): void {
  const salt = BELT_SALT[kind]
  for (let i = 0; i < count; i++) {
    const angle = (hash32(i, salt) * UINT32_SCALE) * TAU
    const radial = x0 + (x1 - x0) * (hash32(i, salt ^ 0x9e37) * UINT32_SCALE)
    const r = drawnOrbitRadius(radial) * ppw
    put(fb, cx + r * Math.cos(angle), cy + r * Math.sin(angle), BELT_INDEX[kind], alpha)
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

function drawPlanet(
  fb: Framebuffer,
  sx: number,
  sy: number,
  r: number,
  p: PlanetSpec,
  cls: PlanetClass,
  emissive: boolean,
  alpha: number,
): void {
  const look = LOOK[cls]
  if (p.composition === 'gasGiant' || p.composition === 'hotJupiter') {
    drawBands(fb, sx, sy, r, look, alpha)
  } else if (r <= PLANET_MIN_PX) {
    put(fb, sx, sy, look.lit, alpha)
  } else {
    disc(fb, sx, sy, r, look.shade, look.lit, PLANET_LIT_T, alpha)
  }
  if (emissive && cls === 'lava') {
    emitDisc(fb, sx, sy, r + LAVA_GLOW_PAD, C.lava, LAVA_GLOW_STRENGTH * alpha)
  }
}

function drawRingHint(fb: Framebuffer, sx: number, sy: number, r: number, p: PlanetSpec, cls: PlanetClass, alpha: number): void {
  if (r < RING_HINT_MIN_PX) {
    return
  }
  const ring = ringSpecFor(p, cls)
  if (ring === null) {
    return
  }
  const rx = r + RING_HINT_PAD_PX
  const ry = rx * Math.cos(ring.tilt)
  const dots = Math.ceil(TAU * rx)
  for (let k = 0; k < dots; k++) {
    const a = (TAU * k) / dots
    const dx = rx * Math.cos(a)
    const dy = ry * Math.sin(a)
    put(fb, sx + dx, sy + dy, RING_HINT_INDEX, alpha)
  }
}
