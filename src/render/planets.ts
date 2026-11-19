import { hash32 } from '../sim/rng'
import { bayer, ditherPick } from './dither'
import {
  MOON_XM_REF,
  orbitGapWorld,
  WORLD_PER_X,
  drawnOffsetInto,
  drawnOrbitRadius,
  planetStateFor,
  starLight,
  type Offset,
  type PlanetClass,
  type MoonSpec,
  type PlanetSpec,
  type StarLight,
  type SystemSpec,
} from '../systems'
import type { Framebuffer } from './framebuffer'
import { C, RAMP } from './palette'
import { emitDisc, fillCircle } from './raster'
import { starTone } from './stars'
import { ringSpecFor } from '../surface/rings'
import { isHabitable } from './planetOverlay'
import { pairKeepsPlanet, type PairDisplay } from '../systems/pairDisplay'
import { drawPairOrbit } from './pairs'
import { bodyRadiusPx, moonBasePx, Z0 } from './closeup'

export interface SystemLabel {
  text: string
  x: number
  y: number
}

export interface LabelCandidate {
  label: SystemLabel
  radius: number
}

export interface SystemVisibility {
  systemVisible: boolean
  habitableVisible: boolean
  lavaVisible: boolean
}

export interface Point {
  x: number
  y: number
}

export interface FrontOptions {
  emissive: boolean
  labels: LabelCandidate[] | null
  visibility: SystemVisibility | null
  gapSpec?: SystemSpec
  skipPlanet?: number
  pair?: PairDisplay | null
}

export interface Look {
  lit: number
  shade: number
}

const TAU = 2 * Math.PI
const UINT32_SCALE = 1 / 4294967296
const LOOK: Record<PlanetClass, Look> = {
  lava: { lit: C.lava, shade: C.crust },
  desert: { lit: C.desert, shade: C.ochre },
  ocean: { lit: C.ocean, shade: C.oceanMid },
  temperate: { lit: C.cyan, shade: C.teal },
  frozen: { lit: C.snow, shade: C.glacier },
  'super-earth': { lit: C.rock, shade: C.darkRock },
  'gas-giant': { lit: C.sand, shade: C.peach },
  'ice-giant': { lit: C.ice, shade: C.cyan },
  barren: { lit: C.rock, shade: C.darkRock },
  greenhouse: { lit: C.white, shade: C.sand },
}
const ORBIT_INDEX = C.navy
export const SYSTEM_ORBIT_ALPHA = 0.4
const ORBIT_STEP_PX = 3
const ORBIT_MAX_DOTS = 2000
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
const MOON_INDEX = C.haze
const RING_HINT_INDEX = C.sand
const RING_HINT_MIN_PX = 3
const RING_HINT_PAD_PX = 2
const MOON_ORBIT_PX_PER_PLANET_PX = 8
const MOON_CLEAR_PLANET_MULT = 1.5
const MOON_DISTINCT_GAP_DIAMS = 2.5
export const MOON_MIN_ORBIT_PX = 3
export const MOON_HILL_FRACTION = 0.35
export const MOON_DOT_PX = 1
const MOON_INDEX_ALPHA = 0.35
const MOON_RING_STEP_PX = 3
const PLANET_MIN_PX = 1
const PLANET_MAX_PX = 6
const PLANET_LIT_T = 0.65
const PLANET_LOG_GAIN = 2.5
const LAVA_GLOW_STRENGTH = 0.5
const LAVA_GLOW_PAD = 1
const LABEL_GAP_PX = 3
const LABEL_LIFT_PX = 2
const LABEL_MIN_SEP_PX = 10
const LABEL_MAX = 10
const BAND_PHASE = 0
const STAR_GLOW_RADIUS_MULT = 3
const STAR_GLOW = 0.6
const STAR_CORE_BASE_PX = 2
const STAR_CORE_LOG_GAIN = 1.2
const STAR_CORE_MAX_PX = 6

const scratchOffset: Offset = { dx: 0, dy: 0 }
const scratchPoint: Point = { x: 0, y: 0 }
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
  const clearPx = planetPx * MOON_CLEAR_PLANET_MULT + moonBasePx(planetPx, moons[inner].radiusEarth, planet.radiusEarth)
  const lo = Math.min(Math.max(clearPx, MOON_MIN_ORBIT_PX), boundPx)
  const span = freeMax - freeMin
  for (let i = 0; i < moons.length; i++) {
    out[i] = span > 0 ? lo + ((boundPx - lo) * (out[i] - freeMin)) / span : lo
  }
  return out
}

export function moonWorldOrbitsPx(planetPx: number, planet: PlanetSpec, boundPx: number, out: number[]): number[] {
  const moons = planet.moons
  moonOrbitsPx(planetPx, planet, boundPx, out)
  if (moons.length === 0) {
    return out
  }
  let inner = 0
  let freeMax = -Infinity
  let diamPx = 0
  for (let i = 0; i < moons.length; i++) {
    if (moons[i].xm < moons[inner].xm) {
      inner = i
    }
    freeMax = Math.max(freeMax, planetPx * MOON_ORBIT_PX_PER_PLANET_PX * (moons[i].xm / MOON_XM_REF))
    diamPx = Math.max(diamPx, 2 * moonBasePx(planetPx, moons[i].radiusEarth, planet.radiusEarth))
  }
  const clearPx = planetPx * MOON_CLEAR_PLANET_MULT + moonBasePx(planetPx, moons[inner].radiusEarth, planet.radiusEarth)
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

export function moonVisible(orbitPx: number): boolean {
  return orbitPx >= MOON_MIN_ORBIT_PX
}

export function moonLayoutBlend(zoom: number): number {
  const t = (zoom / Z0 - MOON_BLEND_START) / (1 - MOON_BLEND_START)
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

export function moonOrbitsBlendPx(planetPx: number, planet: PlanetSpec, boundPx: number, zoom: number, out: number[]): number[] {
  const w = moonLayoutBlend(zoom)
  if (w <= 0 || planet.moons.length === 0) {
    return moonOrbitsPx(planetPx, planet, boundPx, out)
  }
  const scale = zoom / Z0
  const world = moonWorldOrbitsPx(planetRadiusPx(planet.radiusEarth), planet, boundPx / scale, moonBlendWorldScratch)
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
    out[i] = system[i] + (world[i] * scale - system[i]) * w
  }
  return out
}

export function zoomToRevealMoons(spec: SystemSpec, planetIndex: number): number {
  return MOON_MIN_ORBIT_PX / (MOON_HILL_FRACTION * orbitGapWorld(spec, planetIndex))
}

export function moonAnchorInto(out: Point, planetX: number, planetY: number, orbitPx: number, moon: MoonSpec, t: number): Point {
  const angle = moon.m0 + (TAU * t) / moon.period
  out.x = planetX + orbitPx * Math.cos(angle)
  out.y = planetY + orbitPx * Math.sin(angle)
  return out
}

export function planetAnchorInto(out: Point, cx: number, cy: number, ppw: number, p: PlanetSpec, t: number): Point {
  drawnOffsetInto(scratchOffset, p.x, p.e, p.omega, p.m0, p.period, t)
  out.x = cx + scratchOffset.dx * ppw
  out.y = cy + scratchOffset.dy * ppw
  return out
}

function put(fb: Framebuffer, x: number, y: number, index: number, alpha: number): void {
  if (alpha >= 1 || alpha > bayer(Math.floor(x), Math.floor(y))) {
    fb.set(x, y, index)
  }
}

function reachesFramebuffer(fb: Framebuffer, x: number, y: number, reach: number): boolean {
  return x + reach >= 0 && x - reach <= fb.width && y + reach >= 0 && y - reach <= fb.height
}

const moonOrbitScratch: number[] = []

function outermostMoonPx(planetPx: number, p: PlanetSpec, boundPx: number, zoom: number): number {
  let outer = 0
  for (const o of moonOrbitsBlendPx(planetPx, p, boundPx, zoom, moonOrbitScratch)) {
    outer = Math.max(outer, o)
  }
  return outer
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
): void {
  if (alpha <= 0) {
    return
  }
  ring(fb, cx, cy, drawnOrbitRadius(light.hzInnerX) * ppw, drawnOrbitRadius(light.hzOuterX) * ppw, HZ_INDEX, HZ_DENSITY * alpha)
  drawFrost(fb, cx, cy, drawnOrbitRadius(light.frostX) * ppw, alpha * FROST_ALPHA)
  for (const p of spec.planets) {
    drawOrbit(fb, cx, cy, ppw, p, alpha * SYSTEM_ORBIT_ALPHA)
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
    if (k !== options.skipPlanet && reachesFramebuffer(fb, anchor.x, anchor.y, reach)) {
      drawPlanet(fb, anchor.x, anchor.y, r, p, state.cls, options.emissive, alpha)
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

function ring(fb: Framebuffer, cx: number, cy: number, rInner: number, rOuter: number, index: number, density: number): void {
  if (density <= 0 || rOuter <= 0) {
    return
  }
  const ccx = Math.round(cx)
  const ccy = Math.round(cy)
  const reach = Math.ceil(rOuter)
  const x0 = Math.max(0, ccx - reach)
  const x1 = Math.min(fb.width - 1, ccx + reach)
  const y0 = Math.max(0, ccy - reach)
  const y1 = Math.min(fb.height - 1, ccy + reach)
  for (let py = y0; py <= y1; py++) {
    const dy = py - ccy
    for (let px = x0; px <= x1; px++) {
      const dx = px - ccx
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d < rInner || d > rOuter) {
        continue
      }
      if (density > bayer(px, py)) {
        fb.pixels[py * fb.width + px] = index
      }
    }
  }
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
  if (p.composition === 'gasGiant') {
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

export function disc(
  fb: Framebuffer,
  sx: number,
  sy: number,
  r: number,
  indexA: number,
  indexB: number,
  t: number,
  alpha: number,
): void {
  const ccx = Math.round(sx)
  const ccy = Math.round(sy)
  const reach = Math.ceil(r)
  const rr = r * r
  const x0 = Math.max(0, ccx - reach)
  const x1 = Math.min(fb.width - 1, ccx + reach)
  const y0 = Math.max(0, ccy - reach)
  const y1 = Math.min(fb.height - 1, ccy + reach)
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px - ccx
      const dy = py - ccy
      if (dx * dx + dy * dy > rr) {
        continue
      }
      if (alpha >= 1 || alpha > bayer(px, py)) {
        fb.set(px, py, ditherPick(indexA, indexB, t, px, py))
      }
    }
  }
}

function drawBands(fb: Framebuffer, sx: number, sy: number, r: number, look: Look, alpha: number): void {
  const ccx = Math.round(sx)
  const ccy = Math.round(sy)
  const reach = Math.ceil(r)
  const rr = r * r
  for (let py = Math.max(0, ccy - reach); py <= Math.min(fb.height - 1, ccy + reach); py++) {
    const dy = py - ccy
    for (let px = Math.max(0, ccx - reach); px <= Math.min(fb.width - 1, ccx + reach); px++) {
      const dx = px - ccx
      if (dx * dx + dy * dy > rr) {
        continue
      }
      if (alpha < 1 && alpha <= bayer(px, py)) {
        continue
      }
      fb.pixels[py * fb.width + px] = (dy - BAND_PHASE) & 1 ? look.shade : look.lit
    }
  }
}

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

function drawMoons(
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
