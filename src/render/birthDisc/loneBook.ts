import { Flag, Kind } from '../../sim/bodies'
import { formsAt, hostsSystem, systemOfStar, type PlanetSpec } from '../../systems'
import { bornWithDisc, discPart, discReachAU, dwarfDiscPart } from '../../systems/birthDisc'
import { isBrownDwarf } from '../../systems/rareStars'
import { GAME_MASS_PER_SUN } from '../../systems/star'
import { pairAt } from '../../systems/pairDisplay'
import type { CloseTarget } from '../closeup'
import type { Framebuffer } from '../framebuffer'
import type { BodyView } from '../view'
import { DISC_CLEAR_PX, DISC_INNER, DISC_WIDTH_PX, HIT_DENSITY, LONE_FROST, LONE_RATIO_LEAST, LONE_SOFT, STAGE_STEPS } from './disc.constants'
import { discSeed, discSize, discWay, type DiscSize, type DiscWay } from './discBook'
import { KeptDisc } from './discDraw'
import { glowDisc, layDisc, type DiscHalf, type DiscScene } from './discPaint'
import { onDisc } from './discHit'
import type { DiscShape } from './discPicture'
import { over, stageOf, type DiscStage } from './discStage'
import type { DiscGap } from './discTable'
import { warmBall, warmthAt } from './ownWarmth'

/* The birth discs of those with no star (LB-144): a gas giant thrown out of its system while it still wore one, and a brown dwarf alone in the dark. Their own warmth is all that lights them. */
export interface LoneDisc extends DiscSize {
  way: DiscWay
  part: number
  step: number
  stage: DiscStage
  /* How much of its birth's warmth a giant still shows, 0 for a dwarf, which has a face of its own. */
  warmth: number
}

interface Held extends LoneDisc {
  kept: KeptDisc
  shape: DiscShape
  seen: number
}

/* A lost giant and the moment it formed, null where that is not known: then it wears no disc. */
interface Lost {
  planet: PlanetSpec
  from: number | null
  seen: number
}

const NO_GAPS: readonly DiscGap[] = []
const discs = new Map<number, Held>()
const lost = new Map<number, Lost>()
const scene: DiscScene = { light: { x: 0, y: 0 }, power: 1, alpha: 1, own: true, star: null }
let pass = 0
let seedNow = Number.NaN

/* When the system the lost world in row `at` came from was born, or null where nothing holds that any more: its own row says it, else the star it came from, which lives on after nearly every loss. */
function originBornAt(view: BodyView, at: number, sysId: number): number | null {
  const own = view.sysBornAt?.[at] ?? -1
  if (own >= 0) {
    return own
  }
  for (let i = 0; i < view.count; i++) {
    if (view.sysId?.[i] === sysId && hostsSystem(view.kind[i], sysId)) {
      const born = view.sysBornAt?.[i] ?? -1
      return born >= 0 ? born : null
    }
  }
  return null
}

function lostPart(view: BodyView, i: number, id: number, time: number, worldSeed: number): number | null {
  let held = lost.get(id)
  if (held === undefined) {
    const sysId = view.sysId?.[i] ?? -1
    const slot = view.rogueIdx?.[i] ?? -1
    const planet = systemOfStar(worldSeed, sysId).planets.find(({ index }) => index === slot)
    if (planet === undefined) {
      return null
    }
    const born = bornWithDisc(planet) ? originBornAt(view, i, sysId) : null
    held = { planet, from: born === null ? null : born + formsAt(worldSeed, sysId, planet), seen: pass }
    lost.set(id, held)
  }
  held.seen = pass
  return held.from === null ? null : discPart(held.planet, GAME_MASS_PER_SUN, time - held.from)
}

/* A lost giant's disc is as wide as it was round its star, and lasts as long, taken for a sun: which it was is not known any more. */
function sizeOf(giant: PlanetSpec | null): DiscSize {
  const size = giant === null ? { ratio: 0, great: 0 } : discSize(discReachAU(giant, GAME_MASS_PER_SUN))
  return { ...size, ratio: Math.max(LONE_RATIO_LEAST, size.ratio) }
}

function note(id: number, seed: number, part: number, giant: PlanetSpec | null): void {
  const step = Math.floor(part * STAGE_STEPS)
  let disc = discs.get(id)
  if (disc === undefined) {
    disc = { way: discWay(seed), ...sizeOf(giant), part, step: -1, stage: stageOf(0), warmth: 0, kept: new KeptDisc(), shape: { r: 0, inner: 0, outer: 0, flat: 1, lean: 0 }, seen: pass }
    discs.set(id, disc)
  }
  disc.seen = pass
  disc.part = part
  if (step !== disc.step) {
    disc.step = step
    disc.warmth = giant !== null ? warmthAt(part) : 0
    disc.stage = { ...stageOf(step / STAGE_STEPS), fade: LONE_SOFT, frost: LONE_FROST }
  }
}

function forgetUnseen(held: Map<number, { seen: number }>): void {
  for (const [id, { seen }] of held) {
    if (seen !== pass) {
      held.delete(id)
    }
  }
}

/* Reads off the frame who alone in the dark still wears a disc, once a drawn frame, before anything asks. */
export function fillLoneDiscs(view: BodyView, time: number | undefined, worldSeed: number): void {
  if (worldSeed !== seedNow) {
    seedNow = worldSeed
    lost.clear()
  }
  pass++
  if (time !== undefined && view.id !== undefined) {
    for (let i = 0; i < view.count; i++) {
      const id = view.id[i]
      if (view.kind[i] === Kind.Planet && ((view.flags?.[i] ?? 0) & Flag.Rogue) !== 0) {
        const part = lostPart(view, i, id, time, worldSeed)
        const planet = lost.get(id)?.planet
        if (part !== null && planet !== undefined) {
          note(id, discSeed(planet), part, planet)
        }
      } else if (view.kind[i] === Kind.Star && isBrownDwarf(view.mass?.[i] ?? 0)) {
        const part = dwarfDiscPart(view.mass?.[i] ?? 0, view.age?.[i] ?? Infinity, pairAt(worldSeed, view, i, id) === null)
        if (part !== null) {
          note(id, id, part, null)
        }
      }
    }
  }
  forgetUnseen(discs)
  forgetUnseen(lost)
}

/* The disc of the lone body with this id as of the last frame drawn. */
export function loneDiscOf(id: number): LoneDisc | null {
  return discs.get(id) ?? null
}

/* How much of its lasting ring has come out of the disc the lone body `id` was born in: all of it without one. */
export function loneRingShare(id: number): number {
  return discs.get(id)?.stage.ring ?? 1
}

/* How far a body of radius `r` px is drawn from its middle with its disc, 0 without one. */
export function loneReachPx(id: number, r: number): number {
  return (discs.get(id)?.ratio ?? 0) * r
}

/* The close-up of a body frames its disc with it. */
export function framedWithDisc(target: CloseTarget, id: number): CloseTarget {
  const disc = discs.get(id)
  return disc === undefined ? target : { ...target, ringOuter: Math.max(target.ringOuter, disc.ratio) }
}

/* The disc where its body is drawn `r` px wide; what comes back is the width it would have with no least one. */
function layShape({ shape, way, ratio }: Held, r: number): number {
  const outer = ratio * r
  shape.r = r
  shape.inner = Math.max(r + DISC_CLEAR_PX, DISC_INNER * r)
  shape.outer = Math.max(outer, shape.inner + 1)
  shape.flat = way.flat
  shape.lean = way.lean
  return outer - shape.inner
}

/* Whether the point (dx, dy) from the lone body `id`, drawn `r` px wide, lies on its disc. */
export function onLoneDisc(id: number, r: number, dx: number, dy: number): boolean {
  const disc = discs.get(id)
  return disc !== undefined && over(DISC_WIDTH_PX, layShape(disc, r)) * disc.stage.density >= HIT_DENSITY && onDisc(disc.shape, NO_GAPS, dx, dy)
}

/* One half of the disc of the lone body `id`, drawn `r` px wide at (x, y); nothing for one without. The far half goes before the body, the near one after it. */
export function drawLoneDisc(fb: Framebuffer, id: number, x: number, y: number, r: number, half: DiscHalf, alpha = 1): void {
  const disc = discs.get(id)
  if (disc === undefined) {
    return
  }
  const { shape, way, stage, kept } = disc
  const cx = Math.round(x)
  const cy = Math.round(y)
  const outer = disc.ratio * r
  if (half === 'near') {
    warmBall(fb, cx, cy, r, disc.warmth * alpha)
  }
  if (cx + outer < 0 || cy + outer < 0 || cx - outer > fb.width || cy - outer > fb.height) {
    return
  }
  scene.alpha = alpha * over(DISC_WIDTH_PX, layShape(disc, r))
  if (scene.alpha <= 0) {
    return
  }
  if (half === 'far') {
    kept.paint({ seed: way.seed, great: disc.great }, stage, shape, NO_GAPS, true, cx, cy, fb.width, fb.height)
  }
  scene.power = stage.power
  layDisc(fb, cx, cy, kept.picture, shape, scene, half)
  if (half === 'far') {
    glowDisc(fb, cx, cy, shape, stage.dusty * scene.alpha)
  }
}
