import { hash32 } from '../sim/rng'
import { WORLD_PER_X, orbitOffset, planetState, starLight, type PlanetClass, type PlanetSpec, type SystemSpec } from '../systems'
import type { Framebuffer } from './framebuffer'
import { C, RAMP } from './palette'
import { ditherCircle, emitDisc, fillCircle, ring } from './raster'
import { starTone } from './stars'

export interface SystemDrawOptions {
  labels?: boolean
  emissive?: boolean
}

export interface SystemLabel {
  text: string
  x: number
  y: number
}

interface Look {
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
}
const ORBIT_INDEX = C.navy
const ORBIT_STEP_PX = 4
const ORBIT_MAX_DOTS = 2000
const FROST_INDEX = C.indigo
const FROST_DASH_PERIOD = 6
const FROST_DASH_ON = 3
const FROST_MAX_DOTS = 4000
const HZ_INDEX = C.taiga
const HZ_DENSITY = 0.35
const BELT_INDEX: Record<'asteroid' | 'kuiper', number> = { asteroid: C.navy, kuiper: C.deep }
const BELT_SALT: Record<'asteroid' | 'kuiper', number> = { asteroid: 0x2b, kuiper: 0x7d }
const MOON_INDEX = C.haze
const MOON_MIN_PPW = 24
const PLANET_MIN_PX = 1
const PLANET_MAX_PX = 6
const PLANET_LIT_T = 0.65
const PLANET_LOG_GAIN = 2.5
const STAR_GLOW_RADIUS_MULT = 3
const STAR_GLOW = 0.6
const LAVA_GLOW_STRENGTH = 0.5
const LAVA_GLOW_PAD = 1
const LABEL_GAP_PX = 3
const LABEL_LIFT_PX = 2
const LABEL_MIN_SEP_PX = 10
const BAND_PHASE = 0

export function drawSystem(
  fb: Framebuffer,
  cx: number,
  cy: number,
  pxPerWorld: number,
  spec: SystemSpec,
  gameMass: number,
  t: number,
  opts: SystemDrawOptions = {},
): SystemLabel[] {
  const light = starLight(gameMass)
  drawZones(fb, cx, cy, pxPerWorld, light.hzInnerX, light.hzOuterX, light.frostX)
  for (const p of spec.planets) {
    drawOrbit(fb, cx, cy, pxPerWorld, p)
  }
  for (const belt of spec.belts) {
    drawBelt(fb, cx, cy, pxPerWorld, belt.kind, belt.x0, belt.x1, belt.count)
  }
  drawStar(fb, cx, cy, gameMass)

  const candidates: { label: SystemLabel; radius: number }[] = []
  for (const p of spec.planets) {
    const state = planetState(p, gameMass)
    const offset = orbitOffset(p.x, p.e, p.omega, p.m0, p.period, t)
    const sx = cx + offset.dx * pxPerWorld
    const sy = cy + offset.dy * pxPerWorld
    const r = planetPixels(p.radiusEarth)
    drawPlanet(fb, sx, sy, r, p, state.cls, opts.emissive === true)
    if (pxPerWorld >= MOON_MIN_PPW) {
      drawMoons(fb, sx, sy, pxPerWorld, p, t)
    }
    if (opts.labels === true) {
      candidates.push({
        label: { text: p.name, x: sx + r + LABEL_GAP_PX, y: sy - LABEL_LIFT_PX },
        radius: p.radiusEarth,
      })
    }
  }
  return placeLabels(candidates)
}

function placeLabels(candidates: { label: SystemLabel; radius: number }[]): SystemLabel[] {
  const sorted = [...candidates].sort((a, b) => b.radius - a.radius)
  const placed: SystemLabel[] = []
  for (const { label } of sorted) {
    const clash = placed.some((o) => Math.hypot(o.x - label.x, o.y - label.y) < LABEL_MIN_SEP_PX)
    if (!clash) {
      placed.push(label)
    }
  }
  return placed
}

function drawZones(
  fb: Framebuffer,
  cx: number,
  cy: number,
  ppw: number,
  xIn: number,
  xOut: number,
  frostX: number,
): void {
  ring(fb, cx, cy, xIn * WORLD_PER_X * ppw, xOut * WORLD_PER_X * ppw, HZ_INDEX, HZ_DENSITY)
  const r = frostX * WORLD_PER_X * ppw
  const dots = Math.min(FROST_MAX_DOTS, Math.ceil(TAU * r))
  for (let k = 0; k < dots; k++) {
    if (k % FROST_DASH_PERIOD >= FROST_DASH_ON) {
      continue
    }
    const a = (TAU * k) / dots
    fb.set(cx + r * Math.cos(a), cy + r * Math.sin(a), FROST_INDEX)
  }
}

function drawOrbit(fb: Framebuffer, cx: number, cy: number, ppw: number, p: PlanetSpec): void {
  const a = p.x * WORLD_PER_X * ppw
  const b = a * Math.sqrt(1 - p.e * p.e)
  const cosW = Math.cos(p.omega)
  const sinW = Math.sin(p.omega)
  const dots = Math.min(ORBIT_MAX_DOTS, Math.max(12, Math.ceil((TAU * a) / ORBIT_STEP_PX)))
  for (let k = 0; k < dots; k++) {
    const E = (TAU * k) / dots
    const px = a * (Math.cos(E) - p.e)
    const py = b * Math.sin(E)
    fb.set(cx + px * cosW - py * sinW, cy + px * sinW + py * cosW, ORBIT_INDEX)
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
): void {
  const salt = BELT_SALT[kind]
  for (let i = 0; i < count; i++) {
    const angle = hash32(i, salt) * UINT32_SCALE * TAU
    const radial = x0 + (x1 - x0) * hash32(i, salt ^ 0x9e37) * UINT32_SCALE
    const r = radial * WORLD_PER_X * ppw
    fb.set(cx + r * Math.cos(angle), cy + r * Math.sin(angle), BELT_INDEX[kind])
  }
}

function drawStar(fb: Framebuffer, cx: number, cy: number, gameMass: number): void {
  const tone = starTone(gameMass)
  const ramp = RAMP.star
  const index = ramp[Math.min(ramp.length - 1, Math.round(tone * (ramp.length - 1)))]
  const radius = Math.round(2 + 0.5 * Math.log10(Math.max(gameMass, 1)))
  emitDisc(fb, cx, cy, radius * STAR_GLOW_RADIUS_MULT, index, STAR_GLOW)
  fillCircle(fb, cx, cy, radius, index)
}

function planetPixels(radiusEarth: number): number {
  return Math.min(PLANET_MAX_PX, Math.max(PLANET_MIN_PX, 1 + PLANET_LOG_GAIN * Math.log10(1 + radiusEarth)))
}

function drawPlanet(
  fb: Framebuffer,
  sx: number,
  sy: number,
  r: number,
  p: PlanetSpec,
  cls: PlanetClass,
  emissive: boolean,
): void {
  const look = LOOK[cls]
  if (p.composition === 'gasGiant') {
    drawBands(fb, sx, sy, r, look)
  } else if (r <= PLANET_MIN_PX) {
    fb.set(sx, sy, look.lit)
  } else {
    ditherCircle(fb, sx, sy, r, look.shade, look.lit, PLANET_LIT_T)
  }
  if (emissive && cls === 'lava') {
    emitDisc(fb, sx, sy, r + LAVA_GLOW_PAD, C.lava, LAVA_GLOW_STRENGTH)
  }
}

function drawBands(fb: Framebuffer, sx: number, sy: number, r: number, look: Look): void {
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
      fb.pixels[py * fb.width + px] = (dy - BAND_PHASE) & 1 ? look.shade : look.lit
    }
  }
}

function drawMoons(fb: Framebuffer, sx: number, sy: number, ppw: number, p: PlanetSpec, t: number): void {
  for (const m of p.moons) {
    const offset = orbitOffset(m.xm, m.e, m.omega, m.m0, m.period, t)
    fb.set(sx + offset.dx * ppw, sy + offset.dy * ppw, MOON_INDEX)
  }
}
