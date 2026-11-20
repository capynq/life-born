import { CloseGlobe, type CloseDrawOptions, type CompanionLight } from './closeGlobe'
import { bodyRadiusPx, closeFrameFor, closeScreenInto, moonBasePx, Z0, type CloseFrame, type ClosePoint } from './closeup'
import { Framebuffer } from './framebuffer'
import { bayer, ditherPick } from './dither'
import { C, PALETTE_RGB } from './palette'
import { disc, drawMoonRing, lookFor, moonAnchorInto, moonBoundPx, moonVisible, moonWorldOrbitsPx, planetRadiusPx, type Point } from './planets'
import { PortraitSurface } from './surfaceSlot'
import { drawnOffsetInto, type MoonSpec, type Offset, type PlanetSpec, type SystemSpec } from '../systems'
import { companionStrength, pairPhase, type PairDisplay } from '../systems/pairDisplay'
import type { PlanetClass } from '../systems/types'
import { drawStar, drawWhiteDwarf } from './stars'
import { habitabilityOf } from './planetOverlay'

const TAU = 2 * Math.PI

export const HANDOFF_DISC_MAX_PX = 6
export const HANDOFF_GLOBE_MIN_PX = 10
export const PARENT_SKY_RADIUS = 0.6
export const PARENT_SKY_DISTANCE = 1.9
export const MOON_SEED_OFFSET = 1000
export const MOON_SEED_STRIDE = 64
export const RIGS_MAX = 16
export const BUILDS_PER_FRAME = 1
const SAMPLE_SIZE = 32
const SAMPLE_CENTRE = SAMPLE_SIZE / 2
export const SUN_RADIUS_PX = 2
export const SUN_SKY_GAP_PX = 6
export const SUN_PAIR_SPACING_PX = 6
const SUN_COMPANION_SALT = 0x3b9a

export const LAYER_SKY = 0
export const LAYER_BACK = 1
export const LAYER_FOCUS = 2
export const LAYER_FRONT = 3
export const LAYER_FOCUS_MOON = 4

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

export function parentSkyInto(out: { cx: number; cy: number; r: number }, moonCx: number, moonCy: number, moonRadiusPx: number, bearingX: number, bearingY: number): void {
  const len = Math.hypot(bearingX, bearingY)
  const ux = len > 0 ? bearingX / len : 1
  const uy = len > 0 ? bearingY / len : 0
  out.r = PARENT_SKY_RADIUS * moonRadiusPx
  out.cx = moonCx + ux * PARENT_SKY_DISTANCE * moonRadiusPx
  out.cy = moonCy + uy * PARENT_SKY_DISTANCE * moonRadiusPx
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

export interface PaletteMix {
  a: number
  b: number
  t: number
  err: number
}

const MIX_REACH_WEIGHT = 0.1

export function meanPaletteMix(pixels: Uint8Array, width: number, cx: number, cy: number, r: number): PaletteMix {
  const reach = Math.ceil(r)
  const rr = r * r
  let sr = 0
  let sg = 0
  let sb = 0
  let n = 0
  for (let y = cy - reach; y <= cy + reach; y++) {
    for (let x = cx - reach; x <= cx + reach; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > rr) {
        continue
      }
      const p = pixels[y * width + x] * 3
      sr += PALETTE_RGB[p]
      sg += PALETTE_RGB[p + 1]
      sb += PALETTE_RGB[p + 2]
      n++
    }
  }
  const best: PaletteMix & { score: number } = { a: C.void, b: C.void, t: 0, err: Number.POSITIVE_INFINITY, score: Number.POSITIVE_INFINITY }
  if (n === 0) {
    return best
  }
  const mr = sr / n
  const mg = sg / n
  const mb = sb / n
  const count = PALETTE_RGB.length / 3
  for (let a = 0; a < count; a++) {
    for (let b = a; b < count; b++) {
      const ar = PALETTE_RGB[a * 3]
      const ag = PALETTE_RGB[a * 3 + 1]
      const ab = PALETTE_RGB[a * 3 + 2]
      const vr = PALETTE_RGB[b * 3] - ar
      const vg = PALETTE_RGB[b * 3 + 1] - ag
      const vb = PALETTE_RGB[b * 3 + 2] - ab
      const len2 = vr * vr + vg * vg + vb * vb
      const t = len2 > 0 ? Math.min(1, Math.max(0, ((mr - ar) * vr + (mg - ag) * vg + (mb - ab) * vb) / len2)) : 0
      const err = Math.hypot(ar + t * vr - mr, ag + t * vg - mg, ab + t * vb - mb)
      const reach = (Math.hypot(ar - mr, ag - mg, ab - mb) + Math.hypot(PALETTE_RGB[b * 3] - mr, PALETTE_RGB[b * 3 + 1] - mg, PALETTE_RGB[b * 3 + 2] - mb)) / 2
      const score = err + MIX_REACH_WEIGHT * reach
      if (score < best.score) {
        best.a = a
        best.b = b
        best.t = t
        best.err = err
        best.score = score
      }
    }
  }
  return best
}

const sampleFb = new Framebuffer(SAMPLE_SIZE, SAMPLE_SIZE)

export interface RigPrep {
  planet: PlanetSpec
  cls: PlanetClass
  starSeed: number
  seedIndex: number
  tempK: number
}

export class CloseBodyRig {
  readonly slot = new PortraitSurface()
  readonly globe = new CloseGlobe()
  private built = false
  discA: number = C.void
  discB: number = C.void
  discT = 0

  get ready(): boolean {
    return this.built
  }

  prepare(prep: RigPrep, light: Light, time: number): boolean {
    const season = orbitSeasonOf(prep.planet.period, prep.planet.m0, time)
    this.slot.select(prep.planet, prep.cls, prep.starSeed, prep.seedIndex, prep.tempK, season)
    if (this.built) {
      return false
    }
    this.built = true
    this.globe.draw(sampleFb, SAMPLE_CENTRE, SAMPLE_CENTRE, HANDOFF_GLOBE_MIN_PX, this.slot, light, time)
    const mix = meanPaletteMix(sampleFb.pixels, SAMPLE_SIZE, SAMPLE_CENTRE, SAMPLE_CENTRE, HANDOFF_GLOBE_MIN_PX)
    this.discA = mix.a
    this.discB = mix.b
    this.discT = mix.t
    return true
  }
}

export class CloseRigs {
  private readonly rigs = new Map<string, CloseBodyRig>()
  private frameBuilds = 0

  beginFrame(): void {
    this.frameBuilds = 0
  }

  acquire(key: string, urgent: boolean, prep: () => RigPrep, light: Light, time: number): CloseBodyRig | null {
    let rig = this.rigs.get(key)
    if (rig === undefined) {
      if (!urgent && this.frameBuilds >= BUILDS_PER_FRAME) {
        return null
      }
      if (this.rigs.size >= RIGS_MAX) {
        const oldest = this.rigs.keys().next().value
        if (oldest !== undefined) {
          this.rigs.delete(oldest)
        }
      }
      rig = new CloseBodyRig()
    } else {
      this.rigs.delete(key)
    }
    this.rigs.set(key, rig)
    if (!rig.ready && !urgent && this.frameBuilds >= BUILDS_PER_FRAME) {
      return null
    }
    if (rig.prepare(prep(), light, time)) {
      this.frameBuilds++
    }
    return rig
  }
}

export interface CloseDisc {
  cx: number
  cy: number
  r: number
}

export interface CloseActor {
  layer: number
  sx: number
  sy: number
  r: number
  planetIndex: number
  moonIndex: number | null
  rig: CloseBodyRig | null
  fallback: number
  light: Light
  time: number
  draw?: CloseDrawOptions
}

export interface CloseRing {
  cx: number
  cy: number
  r: number
}

export interface CloseSun {
  x: number
  y: number
  mass: number
  dwarf: boolean
  id: number
  time: number
}

export interface CloseScene {
  starId: number
  planetIndex: number
  moonIndex: number
  frame: CloseFrame
  actors: CloseActor[]
  rings: CloseRing[]
  suns: CloseSun[]
}

export interface CloseInput {
  starId: number
  spec: SystemSpec
  starSeed: number
  planetIndex: number
  moonIndex: number
  mass: number
  zoom: number
  time: number
  viewW: number
  viewH: number
  viewLon?: number
  clouds?: boolean
  pair?: PairDisplay | null
  shiftX?: number
  shiftY?: number
}

const scratchOffset: Offset = { dx: 0, dy: 0 }
const scratchFocus: Offset = { dx: 0, dy: 0 }
const scratchLight: Light = { x: 0, y: 0 }
const scratchPoint: ClosePoint = { x: 0, y: 0 }
const scratchSky = { cx: 0, cy: 0, r: 0 }

function planetKey(starId: number, planetIndex: number): string {
  return `s${starId}:p${planetIndex}`
}

function moonKey(starId: number, planetIndex: number, moonIndex: number): string {
  return `s${starId}:p${planetIndex}:m${moonIndex}`
}

export function buildCloseScene(rigs: CloseRigs, input: CloseInput): CloseScene | null {
  const { spec, planetIndex, moonIndex, zoom, time } = input
  const planet = spec.planets[planetIndex]
  if (planet === undefined) {
    return null
  }
  const moon = moonIndex >= 0 ? planet.moons[moonIndex] : undefined
  if (moonIndex >= 0 && moon === undefined) {
    return null
  }
  const state = habitabilityOf(planet, input.mass, input.pair)
  const planetBase = planetRadiusPx(planet.radiusEarth)
  planetOffsetInto(scratchFocus, spec, planetIndex, time)
  const focusOffset = moon === undefined ? scratchFocus : moonOffsetInto(scratchFocus, spec, planetIndex, moonIndex, time)
  const frame = closeFrameFor(0, 0, focusOffset, zoom, input.viewW, input.viewH)
  frame.viewCx += Math.round(input.shiftX ?? 0)
  frame.viewCy += Math.round(input.shiftY ?? 0)
  const cx = frame.viewCx
  const cy = frame.viewCy
  const actors: CloseActor[] = []
  const rings: CloseRing[] = []

  const focusBase = moon === undefined ? planetBase : moonBasePx(planetBase, moon.radiusEarth, planet.radiusEarth)
  const focusR = bodyRadiusPx(focusBase, zoom)
  const focusSpec = moon === undefined ? planet : moonSpecAsPlanet(moon)
  const focusCls = moon === undefined ? state.cls : 'barren'
  const focusRig = rigs.acquire(
    moon === undefined ? planetKey(input.starId, planetIndex) : moonKey(input.starId, planetIndex, moonIndex),
    true,
    () => ({
      planet: focusSpec,
      cls: focusCls,
      starSeed: input.starSeed,
      seedIndex: moon === undefined ? planetIndex : MOON_SEED_OFFSET + planetIndex * MOON_SEED_STRIDE + moonIndex,
      tempK: state.tempK,
    }),
    lightTowardStarInto(scratchLight, focusOffset.dx, focusOffset.dy),
    time,
  )
  const focusLight = { x: scratchLight.x, y: scratchLight.y }
  actors.push({
    layer: moon === undefined ? LAYER_FOCUS : LAYER_FOCUS_MOON,
    sx: cx,
    sy: cy,
    r: focusR,
    planetIndex,
    moonIndex: moon === undefined ? null : moonIndex,
    rig: focusRig,
    fallback: lookFor(moon === undefined ? focusCls : 'barren').lit,
    light: focusLight,
    time,
    draw: focusDrawOptions(input, time),
  })

  const suns = moon === undefined ? sunsFor(input, cx, cy, focusR, focusLight) : []
  if (moon === undefined) {
    planet.moons.forEach((m, j) => {
      moonOffsetInto(scratchOffset, spec, planetIndex, j, time)
      closeScreenInto(scratchPoint, frame, scratchOffset.dx, scratchOffset.dy)
      const r = bodyRadiusPx(moonBasePx(planetBase, m.radiusEarth, planet.radiusEarth), zoom)
      const front = isFrontPhase(moonAngleAt(m, time))
      pushMoonActor(actors, rigs, input, planetIndex, j, scratchOffset, scratchPoint, r, front ? LAYER_FRONT : LAYER_BACK)
      const orbitPx = moonWorldOrbit(spec, planetIndex, j) * zoom
      if (moonVisible(orbitPx)) {
        rings.push({ cx, cy, r: orbitPx })
      }
    })
    return { starId: input.starId, planetIndex, moonIndex, frame, actors, rings, suns }
  }

  planetOffsetInto(scratchOffset, spec, planetIndex, time)
  const bearingX = scratchOffset.dx - focusOffset.dx
  const bearingY = scratchOffset.dy - focusOffset.dy
  parentSkyInto(scratchSky, cx, cy, focusR, bearingX, bearingY)
  const parentRig = rigs.acquire(
    planetKey(input.starId, planetIndex),
    true,
    () => ({ planet, cls: state.cls, starSeed: input.starSeed, seedIndex: planetIndex, tempK: state.tempK }),
    focusLight,
    time,
  )
  actors.push({
    layer: LAYER_SKY,
    sx: Math.round(scratchSky.cx),
    sy: Math.round(scratchSky.cy),
    r: scratchSky.r,
    planetIndex,
    moonIndex: null,
    rig: parentRig,
    fallback: lookFor(state.cls).lit,
    light: focusLight,
    time,
  })
  planet.moons.forEach((m, j) => {
    if (j === moonIndex) {
      return
    }
    moonOffsetInto(scratchOffset, spec, planetIndex, j, time)
    closeScreenInto(scratchPoint, frame, scratchOffset.dx, scratchOffset.dy)
    const r = bodyRadiusPx(moonBasePx(planetBase, m.radiusEarth, planet.radiusEarth), zoom)
    pushMoonActor(actors, rigs, input, planetIndex, j, scratchOffset, scratchPoint, r, LAYER_BACK)
  })
  return { starId: input.starId, planetIndex, moonIndex, frame, actors, rings, suns }
}

function focusDrawOptions(input: CloseInput, time: number): CloseDrawOptions {
  const companion = companionLightFor(input.pair ?? null, time)
  const base = { viewLon: input.viewLon ?? 0, clouds: input.clouds ?? true }
  return companion === null ? base : { ...base, companion }
}

export function companionLightFor(pair: PairDisplay | null, time: number): CompanionLight | null {
  if (pair === null || pair.regime === 'close') {
    return null
  }
  const phase = pairPhase(pair, time)
  return { x: Math.cos(phase), y: Math.sin(phase), strength: companionStrength(pair) }
}

function sunsFor(input: CloseInput, cx: number, cy: number, focusR: number, light: Light): CloseSun[] {
  const pair = input.pair
  if (pair === undefined || pair === null) {
    return []
  }
  const edge = Math.min(input.viewW, input.viewH) / 2
  const reach = focusR + Math.max(SUN_SKY_GAP_PX, (edge - focusR) / 2)
  const phase = pairPhase(pair, input.time)
  const ux = Math.cos(phase)
  const uy = Math.sin(phase)
  if (pair.regime !== 'close') {
    const mx = cx + ux * reach
    const my = cy + uy * reach
    return [{ x: mx, y: my, mass: pair.mB, dwarf: false, id: input.starId ^ SUN_COMPANION_SALT, time: input.time }]
  }
  const mx = cx + light.x * reach
  const my = cy + light.y * reach
  const total = pair.mA + pair.mB
  const shareA = total > 0 ? pair.mB / total : 0.5
  const shareB = total > 0 ? pair.mA / total : 0.5
  const dwarfA = pair.stage === 'wdStar' || pair.stage === 'accreting'
  return [
    { x: mx + ux * SUN_PAIR_SPACING_PX * shareA, y: my + uy * SUN_PAIR_SPACING_PX * shareA, mass: pair.mA, dwarf: dwarfA, id: input.starId, time: input.time },
    { x: mx - ux * SUN_PAIR_SPACING_PX * shareB, y: my - uy * SUN_PAIR_SPACING_PX * shareB, mass: pair.mB, dwarf: false, id: input.starId ^ SUN_COMPANION_SALT, time: input.time },
  ]
}

function drawCloseSun(fb: Framebuffer, sun: CloseSun): void {
  if (sun.dwarf) {
    drawWhiteDwarf(fb, sun.x, sun.y)
    return
  }
  drawStar(fb, sun.x, sun.y, SUN_RADIUS_PX, sun.mass, sun.time, sun.id, 1)
}

function pushMoonActor(
  actors: CloseActor[],
  rigs: CloseRigs,
  input: CloseInput,
  planetIndex: number,
  moonIndex: number,
  offset: Offset,
  at: ClosePoint,
  r: number,
  layer: number,
): void {
  const planet = input.spec.planets[planetIndex]
  const m = planet.moons[moonIndex]
  const state = habitabilityOf(planet, input.mass, input.pair)
  const light = lightTowardStarInto(scratchLight, offset.dx, offset.dy)
  const rig = rigs.acquire(
    moonKey(input.starId, planetIndex, moonIndex),
    false,
    () => ({
      planet: moonSpecAsPlanet(m),
      cls: 'barren',
      starSeed: input.starSeed,
      seedIndex: MOON_SEED_OFFSET + planetIndex * MOON_SEED_STRIDE + moonIndex,
      tempK: state.tempK,
    }),
    light,
    input.time,
  )
  actors.push({
    layer,
    sx: at.x,
    sy: at.y,
    r,
    planetIndex,
    moonIndex,
    rig,
    fallback: lookFor('barren').lit,
    light: { x: light.x, y: light.y },
    time: input.time,
  })
}

export function closeDiscs(scene: CloseScene): CloseDisc[] {
  return scene.actors.map((a) => ({ cx: Math.round(a.sx), cy: Math.round(a.sy), r: a.r }))
}

function insideAnyDisc(discs: CloseDisc[], x: number, y: number): boolean {
  for (const d of discs) {
    const dx = x - d.cx
    const dy = y - d.cy
    if (dx * dx + dy * dy <= d.r * d.r) {
      return true
    }
  }
  return false
}

function clearDiscOutsideShare(fb: Framebuffer, cx: number, cy: number, r: number, share: number, rig: CloseBodyRig): void {
  const reach = Math.ceil(r)
  const rr = r * r
  for (let y = cy - reach; y <= cy + reach; y++) {
    for (let x = cx - reach; x <= cx + reach; x++) {
      const dx = x - cx
      const dy = y - cy
      if (x < 0 || y < 0 || x >= fb.width || y >= fb.height || dx * dx + dy * dy > rr || pixelUsesGlobe(share, x, y)) {
        continue
      }
      const o = y * fb.width + x
      fb.pixels[o] = ditherPick(rig.discA, rig.discB, rig.discT, x, y)
      fb.emissive[o * 3] = 0
      fb.emissive[o * 3 + 1] = 0
      fb.emissive[o * 3 + 2] = 0
    }
  }
}

function drawActor(fb: Framebuffer, a: CloseActor): void {
  const cx = Math.round(a.sx)
  const cy = Math.round(a.sy)
  const rig = a.rig
  if (rig === null || !rig.ready) {
    disc(fb, cx, cy, a.r, a.fallback, a.fallback, 0, 1)
    return
  }
  const share = globeShare(a.r)
  if (share <= 0) {
    disc(fb, cx, cy, a.r, rig.discA, rig.discB, rig.discT, 1)
    return
  }
  if (share >= 1) {
    rig.globe.draw(fb, cx, cy, a.r, rig.slot, a.light, a.time, a.draw)
    return
  }
  disc(fb, cx, cy, a.r, rig.discA, rig.discB, rig.discT, 1)
  rig.globe.draw(fb, cx, cy, a.r, rig.slot, a.light, a.time, a.draw)
  clearDiscOutsideShare(fb, cx, cy, a.r, share, rig)
}

export function drawCloseScene(fb: Framebuffer, scene: CloseScene, ringAlpha: number): void {
  for (const sun of scene.suns) {
    drawCloseSun(fb, sun)
  }
  const discs = closeDiscs(scene)
  const blocked = (x: number, y: number): boolean => insideAnyDisc(discs, x, y)
  for (const ring of scene.rings) {
    drawMoonRing(fb, ring.cx, ring.cy, ring.r, ringAlpha, blocked)
  }
  scene.actors.sort((a, b) => a.layer - b.layer)
  for (const a of scene.actors) {
    drawActor(fb, a)
  }
}
