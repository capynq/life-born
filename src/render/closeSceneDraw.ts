import { type CloseDrawOptions, type CompanionLight } from './closeGlobe'
import { type ClosePoint } from './closeup'
import type { CloudLayer } from './cloudLayer'
import { drawSelf } from './closeSelfDraw'
import { Framebuffer } from './framebuffer'
import { ditherPick } from './dither'
import { disc, drawMoonRing, lookFor } from './planets'
import { type Offset } from '../systems'
import { companionStrength, pairPhase, type PairDisplay } from '../systems/pairDisplay'
import { drawStar, drawWhiteDwarf } from './stars'
import { habitabilityOf } from '../systems/habitability'
import { HANDOFF_GLOBE_MIN_PX, MOON_SEED_OFFSET, MOON_SEED_STRIDE, globeShare, pixelUsesGlobe, lightTowardStarInto, moonSpecAsPlanet } from './closeFrame'
import { CloseBodyRig, CloseRigs } from './closeRigs'
import type { Light } from './closeFrame'
import type { CloseDisc, CloseActor, CloseSun, CloseScene, CloseInput } from './closeTypes'

export const SUN_RADIUS_PX = 2

export const SUN_SKY_GAP_PX = 6

export const SUN_PAIR_SPACING_PX = 6

const SUN_COMPANION_SALT = 0x3b9a

export const scratchLight: Light = { x: 0, y: 0 }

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

export function companionLightFor(pair: PairDisplay | null, time: number): CompanionLight | null {
  if (pair === null || pair.regime === 'close') {
    return null
  }
  const phase = pairPhase(pair, time)
  return { x: Math.cos(phase), y: Math.sin(phase), strength: companionStrength(pair) }
}

export function sunsFor(input: CloseInput, cx: number, cy: number, focusR: number, light: Light): CloseSun[] {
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

export function pushMoonActor(
  actors: CloseActor[],
  rigs: CloseRigs,
  input: CloseInput,
  planetIndex: number,
  moonIndex: number,
  offset: Offset,
  at: ClosePoint,
  r: number,
  layer: number,
  alpha = 1,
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
    alpha,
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
  const alpha = a.alpha ?? 1
  if (alpha <= 0) {
    return
  }
  if (rig === null || !rig.ready) {
    disc(fb, cx, cy, a.r, a.fallback, a.fallback, 0, alpha)
    return
  }
  if (alpha < 1) {
    disc(fb, cx, cy, a.r, rig.discA, rig.discB, rig.discT, alpha)
    return
  }
  const share = a.tier === 'disc' && a.r >= HANDOFF_GLOBE_MIN_PX ? 0 : globeShare(a.r)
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

export function drawCloseScene(fb: Framebuffer, scene: CloseScene, ringAlpha: number, haze: CloudLayer | null = null): void {
  if (scene.self !== undefined) {
    drawSelf(fb, scene.self, haze)
  }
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
