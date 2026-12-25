import type { PlateLook } from './plateShell'
import type { CloseDrawOptions, CompanionLight } from './closeGlobe'
import type { CloudLayer } from './cloudLayer'
import { drawSelf } from './closeSelfDraw'
import { drawCometBody } from './cometBody'
import { drawImpactFlash } from './impactFlash'
import { Framebuffer } from './framebuffer'
import { LOOK } from './planetGeometry'
import { disc, drawMoonRing, put } from './planets'
import { drawFlatWorld, drawLavaGlow, drawWorld } from './smallWorld'
import { MOON_GLOBE_FROM_PX } from './smallWorld.constants'
import type { SelfScene } from './closeSelfTypes'
import { AU_PER_X } from '../systems/constants'
import { companionStrength, type PairDisplay } from '../systems/pairDisplay'
import { drawnShapeOf, emptyPlaces, pairAnomaly, pairDistanceAU, pairPlacesInto } from '../systems/pairOrbit'
import type { Offset, PlanetSpec } from '../systems/types'
import { drawBirthDisc } from './birthDisc/discDraw'
import type { StarBehind } from './birthDisc/discCrossing'
import type { DiscHalf } from './birthDisc/discPaint'
import { drawLoneDisc } from './birthDisc/loneDraw'
import { ringShareOf } from './birthDisc/discPlace'
import { drawWearTail, drawWorn } from './worldWear/wearDraw'
import { ballShare } from './worldWear/wornSize'
import { aroundOf, type Around } from './living/around'
import type { PairNow } from './pairNow'
import { starTone } from './stars'
import { habitabilityLight } from '../systems/habitability'
import { planetSeed } from '../surface'
import { NEUTRAL_LOOK, type PlanetLook } from '../surface/look'
import { HANDOFF_GLOBE_MIN_PX, MOON_SEED_OFFSET, MOON_SEED_STRIDE, moonSpecAsPlanet } from './closeFrame'
import type { MoonPrep, RigPrep } from './closeBodyRig'
import type { Light } from './closeFrame'
import type { CloseActor, CloseScene, CloseInput } from './closeTypes'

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

/* What lies about a planet of the scene's system. */
export function aroundIn(input: CloseInput, planet: PlanetSpec): Around {
  return aroundOf(input.starId, input.dead !== true, input.spec, planet)
}

export function moonPrep(input: CloseInput, planetIndex: number, moonIndex: number, tempK: number, parentCls: MoonPrep['parentCls']): RigPrep {
  const { index, moons } = input.spec.planets[planetIndex]
  const m = moons[moonIndex]
  return {
    planet: moonSpecAsPlanet(m),
    cls: 'barren',
    starSeed: input.starSeed,
    seedIndex: MOON_SEED_OFFSET + planetIndex * MOON_SEED_STRIDE + moonIndex,
    tempK,
    look: lookOf(input),
    colony: input.moonBase?.(index, moonIndex) ?? null,
    moon: { moon: m, parentCls, parentSeed: planetSeed(input.starSeed, planetIndex), index: moonIndex },
  }
}

/* What the keys of all the worlds and moons of a star begin with. */
export function systemKey(starId: number): string {
  return `s${starId}:`
}

export function planetKey(starId: number, planetIndex: number): string {
  return `${systemKey(starId)}p${planetIndex}`
}

export function moonKey(starId: number, planetIndex: number, moonIndex: number): string {
  return `${planetKey(starId, planetIndex)}:m${moonIndex}`
}

/* `at`: the planet's offset from the middle of its paths. */
export function focusDrawOptions(input: CloseInput, time: number, at: Offset): CloseDrawOptions {
  const companion = companionLightFor(input.pair ?? null, time, input.now, at)
  const base = { viewLon: input.viewLon ?? 0, clouds: input.clouds ?? true }
  return companion === null ? base : { ...base, companion }
}

const CLOSE_COMPANION_SHARE = 0.03
const CENTRE: Offset = { dx: 0, dy: 0 }
const places = emptyPlaces()

/* The light of B on a world at `at`: from where B is drawn, and as strong as its true distance from A makes it now. */
export function companionLightFor(pair: PairDisplay | null, time: number, now?: PairNow, at = CENTRE): CompanionLight | null {
  if (pair === null) {
    return null
  }
  const mean = now?.motion.mean ?? pairAnomaly(pair, time)
  const { bx, by, cx, cy } = now === undefined || Number.isNaN(now.at) ? pairPlacesInto(places, drawnShapeOf(pair), mean, pair.regime !== 'close') : now.places
  const x = bx - cx - at.dx
  const y = by - cy - at.dy
  const far = Math.hypot(x, y) || 1
  const total = pair.mA + pair.mB
  const strength = pair.regime === 'close' ? (total > 0 ? (CLOSE_COMPANION_SHARE * pair.mB) / total : 0) : companionStrength(pair) * ((pair.a0 * AU_PER_X) / pairDistanceAU(pair, mean)) ** 2
  return { x: x / far, y: y / far, strength }
}

function drawActor(fb: Framebuffer, a: CloseActor): void {
  const alpha = a.alpha ?? 1
  if (alpha <= 0) {
    return
  }
  if (a.wear && a.m0 !== undefined) {
    drawWorn(fb, { m0: a.m0 }, a.wear, a.sx, a.sy, a.r, a.light, alpha, (r) => drawBody(fb, a, r, alpha))
  } else {
    drawBody(fb, a, a.r, alpha)
  }
}

function drawBody(fb: Framebuffer, a: CloseActor, r: number, alpha: number): void {
  const { rig } = a
  if (a.moonIndex !== null && r < MOON_GLOBE_FROM_PX) {
    put(fb, a.sx, a.sy, a.ink ?? a.fallback.lit, alpha)
    return
  }
  if (rig !== null && rig.ready && a.tier === 'disc' && r >= HANDOFF_GLOBE_MIN_PX) {
    disc(fb, Math.round(a.sx), Math.round(a.sy), r, rig.discA, rig.discB, rig.discT, alpha)
    return
  }
  const share = rig === null || a.flat === true ? 0 : rig.shown
  if (share < 1) {
    drawFlatWorld(fb, a.sx, a.sy, r, a.fallback, false, null, a.light, alpha)
    if (a.fallback === LOOK.lava) {
      drawLavaGlow(fb, a.sx, a.sy, r, alpha * (1 - share))
    }
  }
  if (rig !== null && share > 0) {
    drawWorld(fb, a.sx, a.sy, r, rig, a.light, a.time, alpha * share, a.draw, a.ringShare ?? ringShareOf(a.disc))
  }
}

/* The birth disc of a body with no star; one whose worlds are still forming shows the disc they form in. */
function drawOwnDisc(fb: Framebuffer, { focus, cx, cy, r }: SelfScene, zoom: number, half: DiscHalf): void {
  if (focus.disc === null) {
    drawLoneDisc(fb, focus.id, { x: cx, y: cy, r, zoom }, half)
  }
}

export function drawCloseScene(fb: Framebuffer, scene: CloseScene, ringAlpha: number, haze: CloudLayer | null = null, swarm: PlateLook | null = null, star: StarBehind | null = null): void {
  const lost = scene.self?.focus.rogue != null
  if (scene.self !== undefined) {
    drawOwnDisc(fb, scene.self, scene.frame.zoom, 'far')
    drawSelf(fb, scene.self, haze, swarm)
    if (!lost) {
      drawOwnDisc(fb, scene.self, scene.frame.zoom, 'near')
    }
  }
  for (const ring of scene.rings) {
    drawMoonRing(fb, ring.cx, ring.cy, ring.r, ringAlpha * (ring.alpha ?? 1), ring.plane)
  }
  scene.actors.sort((a, b) => a.layer - b.layer)
  for (const { wear, m0, r, sx, sy, light, alpha } of scene.actors) {
    if (wear && m0 !== undefined) {
      drawWearTail(fb, { m0 }, wear, sx, sy, r, light, alpha ?? 1)
    }
  }
  for (const { disc, sx, sy, light, alpha } of scene.actors) {
    if (disc) {
      drawBirthDisc(fb, disc, sx, sy, light, alpha ?? 1, 'far', star)
    }
  }
  for (const a of scene.actors) {
    drawActor(fb, a)
    if (a.disc) {
      drawBirthDisc(fb, a.disc, a.sx, a.sy, a.light, a.alpha ?? 1, 'near', star)
    }
  }
  if (scene.self !== undefined && lost) {
    drawOwnDisc(fb, scene.self, scene.frame.zoom, 'near')
  }
  if (scene.comet !== undefined) {
    drawCometBody(fb, scene.comet.cx, scene.comet.cy, scene.comet.r, scene.comet.look, scene.comet.light)
  }
  const { impact } = scene
  if (impact !== undefined) {
    const struck = scene.actors.find((a) => a.planetIndex === impact.planetIndex && a.moonIndex === null)
    if (struck !== undefined) {
      drawImpactFlash(fb, Math.round(struck.sx), Math.round(struck.sy), struck.r * ballShare(struck.wear), impact)
    }
  }
}
