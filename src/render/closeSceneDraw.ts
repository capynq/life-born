import { type CloseDrawOptions, type CompanionLight } from './closeGlobe'
import type { CloudLayer } from './cloudLayer'
import { drawSelf } from './closeSelfDraw'
import { drawPlates, type PlateLook } from './plateShell'
import { swarmGlow } from './swarmStars'
import { swarmTone } from './swarmSize'
import { CORE_SHARE, PAIR_GAP_PX } from './swarmSize.constants'
import { drawCometBody } from './cometBody'
import { drawImpactFlash } from './impactFlash'
import { Framebuffer } from './framebuffer'
import { LOOK } from './planetGeometry'
import { disc, drawMoonRing, put } from './planets'
import { drawFlatWorld, drawLavaGlow, drawWorld } from './smallWorld'
import { MOON_GLOBE_FROM_PX } from './smallWorld.constants'
import { companionStrength, pairPhase, type PairDisplay } from '../systems/pairDisplay'
import { AU_PER_X } from '../systems/constants'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { drawStar, drawWhiteDwarf, starTone } from './stars'
import { habitabilityLight } from '../systems/habitability'
import { planetSeed } from '../surface'
import { NEUTRAL_LOOK, type PlanetLook } from '../surface/look'
import { HANDOFF_GLOBE_MIN_PX, MOON_SEED_OFFSET, MOON_SEED_STRIDE, moonSpecAsPlanet } from './closeFrame'
import type { MoonPrep, RigPrep } from './closeBodyRig'
import type { Light } from './closeFrame'
import type { CloseActor, CloseSun, CloseScene, CloseInput, SunPlates } from './closeTypes'

export const SUN_RADIUS_PX = 2

const SUN_MIN_PX = 1

const SUN_MAX_PX = 5

const SUN_NEAR_AU = 0.1

const SUN_RADIUS_EXPONENT = 0.8

export const SUN_SKY_GAP_PX = 6

export const SUN_PAIR_SPACING_PX = 6

const SUN_COMPANION_SALT = 0x3b9a

const SUN_DWARF_MIN_ALPHA = 0.5

/* The host's own star is drawn on the map at its true place while that place is on screen, so its sky sun and its companion's wait for it to leave: they fade in over this many pixels of its approach to the screen edge. */
const SUN_HANDOVER_PX = 40

export const scratchLight: Light = { x: 0, y: 0 }

/* What the host adds to every world's colours: its metals, its age, and the colour of its light; with a planet index, the rung its life has reached. */
export function lookOf(input: CloseInput, planetIndex?: number): PlanetLook {
  const look: PlanetLook = { metals: input.metals ?? NEUTRAL_LOOK.metals, age: input.age ?? NEUTRAL_LOOK.age, tone: starTone(input.mass), lum: habitabilityLight(input.mass, input.pair ?? null).lum }
  if (planetIndex === undefined || input.life === undefined) {
    return look
  }
  const civ = input.civ?.(planetIndex)
  return { ...look, life: input.life(planetIndex), ...(civ === undefined ? {} : { civ }) }
}

export function moonPrep(input: CloseInput, planetIndex: number, moonIndex: number, tempK: number, parentCls: MoonPrep['parentCls']): RigPrep {
  const m = input.spec.planets[planetIndex].moons[moonIndex]
  return {
    planet: moonSpecAsPlanet(m),
    cls: 'barren',
    starSeed: input.starSeed,
    seedIndex: MOON_SEED_OFFSET + planetIndex * MOON_SEED_STRIDE + moonIndex,
    tempK,
    look: lookOf(input),
    moon: { moon: m, parentCls, parentSeed: planetSeed(input.starSeed, planetIndex), index: moonIndex },
  }
}

export function planetKey(starId: number, planetIndex: number): string {
  return `s${starId}:p${planetIndex}`
}

export function moonKey(starId: number, planetIndex: number, moonIndex: number): string {
  return `s${starId}:p${planetIndex}:m${moonIndex}`
}

export function focusDrawOptions(input: CloseInput, time: number): CloseDrawOptions {
  const companion = companionLightFor(input.pair ?? null, time)
  const base = { viewLon: input.viewLon ?? 0, clouds: input.clouds ?? true }
  return companion === null ? base : { ...base, companion }
}

const CLOSE_COMPANION_SHARE = 0.03

export function companionLightFor(pair: PairDisplay | null, time: number): CompanionLight | null {
  if (pair === null) {
    return null
  }
  const phase = pairPhase(pair, time)
  const total = pair.mA + pair.mB
  const strength = pair.regime === 'close' ? (total > 0 ? (CLOSE_COMPANION_SHARE * pair.mB) / total : 0) : companionStrength(pair)
  return { x: Math.cos(phase), y: Math.sin(phase), strength }
}

/* How big a star looks from `dAU` away: its radius in suns over the distance, anchored at SUN_RADIUS_PX for the Sun seen from 1 AU. */
export function sunRadiusPx(mass: number, dAU: number): number {
  const radius = Math.pow(Math.max(mass, 1) / GAME_MASS_PER_SUN, SUN_RADIUS_EXPONENT)
  return Math.min(SUN_MAX_PX, Math.max(SUN_MIN_PX, (SUN_RADIUS_PX * radius) / Math.max(SUN_NEAR_AU, dAU)))
}

/* The host is drawn in the sky on the light direction, at the size its distance gives; a companion on its own bearing at the size of its separation. A close pair is two suns a few pixels apart. A host with no `sunKind` (a hand-built input) draws no sun of its own. */
export function sunsFor(input: CloseInput, cx: number, cy: number, focusR: number, light: Light, aAU = 1): CloseSun[] {
  const suns = skySuns(input, cx, cy, focusR, light, aAU)
  if (input.swarmed === true && suns.length > 0) {
    suns[0].plates = sunPlates(suns, input.pair ?? null)
  }
  return suns
}

function sunCorePx(sun: CloseSun): number {
  return sun.dwarf ? SUN_MIN_PX : sun.radius
}

/* The plates of a swarmed host in a world's sky, in the shares of its close-up: round the star, or round both suns of a close pair about their common centre. */
function sunPlates(suns: readonly CloseSun[], pair: PairDisplay | null): SunPlates {
  const [a, b] = suns
  const r = sunCorePx(a) / CORE_SHARE
  if (b === undefined || pair === null || pair.regime !== 'close') {
    return { x: a.x, y: a.y, r, both: false }
  }
  const share = pair.mA + pair.mB > 0 ? pair.mB / (pair.mA + pair.mB) : 0.5
  const x = a.x + (b.x - a.x) * share
  const y = a.y + (b.y - a.y) * share
  return { x, y, r: Math.max(r, ...[a, b].map((s) => Math.hypot(s.x - x, s.y - y) + sunCorePx(s) + PAIR_GAP_PX)), both: true }
}

function skySuns(input: CloseInput, cx: number, cy: number, focusR: number, light: Light, aAU: number): CloseSun[] {
  const pair = input.pair ?? null
  const edge = Math.min(input.viewW, input.viewH) / 2
  const reach = focusR + Math.max(SUN_SKY_GAP_PX, (edge - focusR) / 2)
  const hx = cx + light.x * reach
  const hy = cy + light.y * reach
  const dwarf = input.sunKind === 'dwarf'
  if (pair === null || pair.stage === 'single') {
    if (input.sunKind === undefined) {
      return []
    }
    return [{ x: hx, y: hy, mass: input.mass, dwarf, id: input.starId, time: input.time, radius: sunRadiusPx(input.mass, aAU) }]
  }
  const phase = pairPhase(pair, input.time)
  const ux = Math.cos(phase)
  const uy = Math.sin(phase)
  const dwarfA = pair.stage === 'wdStar' || pair.stage === 'accreting'
  if (pair.regime !== 'close') {
    const companionAU = Math.max(SUN_NEAR_AU, pair.a0 * AU_PER_X)
    return [
      { x: hx, y: hy, mass: pair.mA, dwarf: dwarfA, id: input.starId, time: input.time, radius: sunRadiusPx(pair.mA, aAU) },
      { x: cx + ux * reach, y: cy + uy * reach, mass: pair.mB, dwarf: false, id: input.starId ^ SUN_COMPANION_SALT, time: input.time, radius: sunRadiusPx(pair.mB, companionAU) },
    ]
  }
  const total = pair.mA + pair.mB
  const shareA = total > 0 ? pair.mB / total : 0.5
  const shareB = total > 0 ? pair.mA / total : 0.5
  return [
    { x: hx + ux * SUN_PAIR_SPACING_PX * shareA, y: hy + uy * SUN_PAIR_SPACING_PX * shareA, mass: pair.mA, dwarf: dwarfA, id: input.starId, time: input.time, radius: sunRadiusPx(pair.mA, aAU) },
    { x: hx - ux * SUN_PAIR_SPACING_PX * shareB, y: hy - uy * SUN_PAIR_SPACING_PX * shareB, mass: pair.mB, dwarf: false, id: input.starId ^ SUN_COMPANION_SALT, time: input.time, radius: sunRadiusPx(pair.mB, aAU) },
  ]
}

/* One host star on screen at any zoom: the share of the host's map star that is in view, 0 off screen, 1 once it is SUN_HANDOVER_PX inside the edge. */
export function hostInViewShare(hostX: number, hostY: number, viewW: number, viewH: number): number {
  const inside = Math.min(hostX, viewW - hostX, hostY, viewH - hostY)
  const t = Math.min(1, Math.max(0, inside / SUN_HANDOVER_PX))
  return t * t * (3 - 2 * t)
}

function drawCloseSun(fb: Framebuffer, sun: CloseSun, glow = 1): void {
  const alpha = sun.alpha ?? 1
  if (sun.dwarf) {
    if (alpha >= SUN_DWARF_MIN_ALPHA) {
      drawWhiteDwarf(fb, sun.x, sun.y)
    }
    return
  }
  if (alpha > 0) {
    drawStar(fb, sun.x, sun.y, sun.radius, sun.mass, sun.time, sun.id, alpha, sun.mass, 1, alpha, 0, glow)
  }
}

/* The suns of a world's sky, a swarmed host inside its plates and a close companion with it. */
function drawSkySuns(fb: Framebuffer, suns: readonly CloseSun[], swarm: PlateLook | null): void {
  for (const [k, sun] of suns.entries()) {
    const at = swarm === null ? undefined : suns[0].plates
    if (swarm === null || at === undefined || (k > 0 && !at.both)) {
      drawCloseSun(fb, sun)
    } else if (k === 0) {
      const look = { ...swarm, tone: swarmTone(sun.dwarf, false, sun.mass) }
      const inside = at.both ? suns : [sun]
      drawPlates(fb, at.x, at.y, at.r, sunCorePx(sun), look, sun.alpha ?? 1, () => inside.forEach((s) => drawCloseSun(fb, s, swarmGlow(look))), at.both ? { ax: sun.x - at.x, ay: sun.y - at.y, bx: suns[1].x - at.x, by: suns[1].y - at.y, r: sunCorePx(suns[1]) } : null)
    }
  }
}

function drawActor(fb: Framebuffer, a: CloseActor): void {
  const { rig } = a
  const alpha = a.alpha ?? 1
  if (alpha <= 0) {
    return
  }
  if (a.moonIndex !== null && a.r < MOON_GLOBE_FROM_PX) {
    put(fb, a.sx, a.sy, a.ink ?? a.fallback.lit, alpha)
    return
  }
  if (rig !== null && rig.ready && a.tier === 'disc' && a.r >= HANDOFF_GLOBE_MIN_PX) {
    disc(fb, Math.round(a.sx), Math.round(a.sy), a.r, rig.discA, rig.discB, rig.discT, alpha)
    return
  }
  const share = rig === null || a.flat === true ? 0 : rig.shown
  if (share < 1) {
    drawFlatWorld(fb, a.sx, a.sy, a.r, a.fallback, false, null, a.light, alpha)
    if (a.fallback === LOOK.lava) {
      drawLavaGlow(fb, a.sx, a.sy, a.r, alpha * (1 - share))
    }
  }
  if (rig !== null && share > 0) {
    drawWorld(fb, a.sx, a.sy, a.r, rig, a.light, a.time, alpha * share, a.draw)
  }
}

export function drawCloseScene(fb: Framebuffer, scene: CloseScene, ringAlpha: number, haze: CloudLayer | null = null, swarm: PlateLook | null = null): void {
  if (scene.self !== undefined) {
    drawSelf(fb, scene.self, haze, swarm)
  }
  drawSkySuns(fb, scene.suns, swarm)
  for (const ring of scene.rings) {
    drawMoonRing(fb, ring.cx, ring.cy, ring.r, ringAlpha * (ring.alpha ?? 1))
  }
  scene.actors.sort((a, b) => a.layer - b.layer)
  for (const a of scene.actors) {
    drawActor(fb, a)
  }
  if (scene.comet !== undefined) {
    drawCometBody(fb, scene.comet.cx, scene.comet.cy, scene.comet.r, scene.comet.look, scene.comet.light)
  }
  const { impact } = scene
  if (impact !== undefined) {
    const struck = scene.actors.find((a) => a.planetIndex === impact.planetIndex && a.moonIndex === null)
    if (struck !== undefined) {
      drawImpactFlash(fb, Math.round(struck.sx), Math.round(struck.sy), struck.r, impact)
    }
  }
}
