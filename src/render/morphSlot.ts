import { hash32 } from '../sim/rng'
import { applyImpacts, generateClimate, generateSurface, planetSeed } from '../surface'
import { finish, isSettled, lookKeyOf, MORPH_STEPS, sameLook, shownLookOf, stepOf, type LookLatch, type WorldLook } from '../surface/morph'
import { mixAt } from '../surface/morphMix'
import { planSlices, type MorphPlan, type MorphSide } from '../surface/morphPlan'
import { NEUTRAL_LOOK, type PlanetLook } from '../surface/look'
import { whole, type Slices } from '../surface/slices'
import type { Climate, Surface } from '../surface/types'
import { worldSlices } from '../surface/worldSlices'
import type { PlanetClass, PlanetSpec } from '../systems/types'
import { morphBook, type MorphBook, type MorphView } from './morphBook'
import { PortraitSurface } from './surfaceSlot'

/* The splash runs on its own short day so it plays out in about a second and the molten patch fades over the change (applyImpacts ages both in days). */
const SPLASH_DAY_S = 2
const SPLASH_BUCKETS_PER_S = 8
const SPLASH_RADIUS_CELLS = 4
const SPLASH_LAT = 0.6

const NO_GROUND = new Set<PlanetClass>(['gas-giant', 'ice-giant', 'sub-neptune', 'hot-jupiter'])

export function worldLookOf(planet: PlanetSpec, cls: PlanetClass, look: PlanetLook, tempK?: number): WorldLook {
  const l: WorldLook = { cls, wet: planet.wet, bare: planet.bare === true }
  if (look.life !== undefined && !NO_GROUND.has(cls)) {
    l.life = look.life
    if (look.sown !== undefined) {
      l.sown = look.sown
    }
  }
  if (tempK !== undefined) {
    l.tempK = tempK
  }
  return l
}

function planetAs(planet: PlanetSpec, l: WorldLook): PlanetSpec {
  if (planet.wet === l.wet && (planet.bare === true) === l.bare) {
    return planet
  }
  return l.bare ? { ...planet, wet: l.wet, bare: true } : { ...planet, wet: l.wet, bare: undefined }
}

function lookAs(look: PlanetLook, l: WorldLook): PlanetLook {
  if ((look.life === l.life && look.sown === l.sown) || NO_GROUND.has(l.cls)) {
    return look
  }
  return { metals: look.metals, age: look.age, tone: look.tone, ...(look.lum === undefined ? {} : { lum: look.lum }), ...(look.civ === undefined ? {} : { civ: look.civ }), ...(l.life === undefined ? {} : { life: l.life }), ...(l.sown === undefined ? {} : { sown: l.sown }) }
}

function globeKey(seed: number): string {
  return `g:${seed}`
}

/* The book moves its latches on in place; a picture made over many frames keeps the one it was made for. */
function heldView(view: MorphView): MorphView {
  return { ...view, latch: { ...view.latch } }
}

function sameChange(a: LookLatch, b: LookLatch): boolean {
  return a.base === b.base && sameLook(a.from, b.from) && sameLook(a.to, b.to)
}

interface PlanCache {
  a: MorphSide
  b: MorphSide
  plan: MorphPlan
  steps: Map<number, MorphSide>
}

/* A planet's picture that changes in place (LB-125). The slot it extends always holds the look the world has now; while the world's latch in the morph book runs, this one shows the mix of the look it came from and that one, at the latch's step, with the impact splash at a seeded site when an impact started it. Settled, it is the plain slot, cell for cell. */
export class MorphSurface extends PortraitSurface {
  private readonly book: MorphBook
  private readonly sides = new Map<string, PortraitSurface>()
  private readonly plans: PlanCache[] = []
  private shown: MorphSide | null = null
  private splashed: MorphSide | null = null
  private splashKey = ''
  private viewNow: MorphView | null = null
  private stamp = 0
  private lastPicture: Surface | null = null
  private lastClimate: Climate | null = null

  constructor(book: MorphBook = morphBook) {
    super()
    this.book = book
  }

  override get current(): Surface | null {
    return this.splashed?.surface ?? this.shown?.surface ?? super.current
  }

  override get climateMap(): Climate | null {
    return this.shown?.climate ?? super.climateMap
  }

  /* The running change, or null when the picture is settled. */
  get morph(): MorphView | null {
    return this.viewNow !== null && this.viewNow.running ? this.viewNow : null
  }

  /* Moves on whenever the map or climate the picture is painted from changes (not for the splash, which is drawn over it). */
  get pictureStamp(): number {
    const surface = this.shown?.surface ?? super.current
    const climate = this.shown?.climate ?? super.climateMap
    if (surface !== this.lastPicture || climate !== this.lastClimate) {
      this.lastPicture = surface
      this.lastClimate = climate
      this.stamp++
    }
    return this.stamp
  }

  /* The class the picture reads as: the old one until the change is half done. */
  get shownClass(): PlanetClass | null {
    return this.viewNow === null ? null : shownLookOf(this.viewNow.latch).cls
  }

  override select(planet: PlanetSpec, cls: PlanetClass, starSeed: number, planetIndex: number, tempK: number, season = 0, axialTilt?: number, look: PlanetLook = NEUTRAL_LOOK): Surface {
    return this.show(this.follow(planet, cls, starSeed, planetIndex, tempK, look), planet, cls, starSeed, planetIndex, tempK, season, axialTilt, look)
  }

  /* Tells the book what the world is now, whatever the slot still shows. */
  follow(planet: PlanetSpec, cls: PlanetClass, starSeed: number, planetIndex: number, tempK: number, look: PlanetLook): MorphView {
    return this.book.track(globeKey(planetSeed(starSeed, planetIndex)), worldLookOf(planet, cls, look, tempK), look.lum ?? 1)
  }

  /* Names what a running change shows now: its step, and the moment of the splash of an impact. */
  phaseOf(view: MorphView | null): string {
    if (view === null || !view.running || isSettled(view.latch)) {
      return ''
    }
    return `${view.step}|${view.latch.cause === 'impact' && view.latch.aim === 1 ? this.splashMoment(view.latch) : ''}`
  }

  /* All that `show` needs for this world, made in slices while the slot goes on showing what it shows: both sides of a running change, its plan and its mix. Gives the view to show and the map it will show. The view is of the change the slices were made for: when a further look has come meanwhile it stays where this one stood, so that `show` finds everything made, and the new look is the next to be made. */
  *makeSlices(viewNow: () => MorphView, planet: PlanetSpec, cls: PlanetClass, starSeed: number, planetIndex: number, tempK: number, season: number, look: PlanetLook): Slices<{ view: MorphView; side: MorphSide }> {
    const begun = heldView(viewNow())
    const seed = planetSeed(starSeed, planetIndex)
    const facts = (l: WorldLook): Parameters<typeof worldSlices> => [planetAs(planet, l), l.cls, seed, l.tempK ?? tempK, season, lookAs(look, l)]
    const want = worldLookOf(planet, cls, look, tempK)
    const made = (l: WorldLook): MorphSide => {
      const [p, c, , k, , own] = sameLook(l, want) ? ([planet, cls, seed, tempK, season, look] as const) : facts(l)
      const surface = generateSurface(p, c, seed)
      return { surface, climate: generateClimate(surface, p, k, season, undefined, own) }
    }
    yield* worldSlices(planet, cls, seed, tempK, season, look)
    yield
    const { from, to, base } = begun.latch
    if (!begun.running) {
      return { view: begun, side: made(want) }
    }
    for (const l of base === null ? [from, to] : [base.from, base.to, to]) {
      if (!sameLook(l, want)) {
        yield* worldSlices(...facts(l))
        yield
      }
    }
    if (base !== null) {
      yield* this.plansOf(made(base.from), made(base.to))
      yield
    }
    const start = base === null ? made(from) : this.mixed(made(base.from), made(base.to), base.step)
    const end = made(to)
    yield
    if (start !== null) {
      yield* this.plansOf(start, end)
      yield
    }
    const now = viewNow()
    const view = sameChange(now.latch, begun.latch) ? heldView(now) : begun
    const side = this.mixed(start, end, view.step) ?? end
    yield
    return { view, side }
  }

  /* Shows the world as `view` has it. */
  show(view: MorphView, planet: PlanetSpec, cls: PlanetClass, starSeed: number, planetIndex: number, tempK: number, season: number, axialTilt: number | undefined, look: PlanetLook): Surface {
    const target = super.select(planet, cls, starSeed, planetIndex, tempK, season, axialTilt, look)
    const seed = planetSeed(starSeed, planetIndex)
    const want = worldLookOf(planet, cls, look, tempK)
    this.viewNow = view
    if (!view.running || isSettled(view.latch)) {
      this.viewNow = { ...view, running: false }
      this.settle()
      return target
    }
    const used = new Set<string>()
    const side = (l: WorldLook): MorphSide | null => this.sideOf(l, want, used, planet, starSeed, planetIndex, tempK, season, axialTilt, look)
    const latch = view.latch
    const to = side(latch.to)
    const from = latch.base === null ? side(latch.from) : this.mixed(side(latch.base.from), side(latch.base.to), latch.base.step)
    for (const key of [...this.sides.keys()]) {
      if (!used.has(key)) {
        this.sides.delete(key)
      }
    }
    if (latch.base === null && from !== null && to !== null && this.planOf(from, to).plan.changed === 0) {
      this.finishChange(seed, latch)
      this.viewNow = { ...view, running: false, step: stepOf(latch) }
      this.settle()
      return target
    }
    const shown = this.mixed(from, to, view.step)
    if (shown === null) {
      this.settle()
      return target
    }
    this.shown = shown
    this.splashed = latch.cause === 'impact' && latch.aim === 1 ? this.splash(shown, seed, latch) : null
    return this.current ?? target
  }

  override selectMoon(...args: Parameters<PortraitSurface['selectMoon']>): Surface {
    this.viewNow = null
    this.settle()
    return super.selectMoon(...args)
  }

  /* Ends a change that alters nothing, in the book too while the book is still on it. */
  private finishChange(seed: number, latch: LookLatch): void {
    const own = this.book.peek(globeKey(seed))
    if (own !== undefined && own !== latch && sameChange(own, latch)) {
      finish(own)
    }
    finish(latch)
  }

  private settle(): void {
    this.shown = null
    this.splashed = null
    this.sides.clear()
    this.plans.length = 0
  }

  private sideOf(l: WorldLook, want: WorldLook, used: Set<string>, planet: PlanetSpec, starSeed: number, planetIndex: number, tempK: number, season: number, axialTilt: number | undefined, look: PlanetLook): MorphSide | null {
    if (sameLook(l, want)) {
      const surface = super.current
      const climate = super.climateMap
      return surface === null || climate === null ? null : { surface, climate }
    }
    const key = lookKeyOf(l)
    used.add(key)
    let slot = this.sides.get(key)
    if (slot === undefined) {
      slot = new PortraitSurface()
      this.sides.set(key, slot)
    }
    const surface = slot.select(planetAs(planet, l), l.cls, starSeed, planetIndex, l.tempK ?? tempK, season, axialTilt, lookAs(look, l))
    const climate = slot.climateMap
    return climate === null ? null : { surface, climate }
  }

  private planOf(a: MorphSide, b: MorphSide): PlanCache {
    return whole(this.plansOf(a, b))
  }

  private *plansOf(a: MorphSide, b: MorphSide): Slices<PlanCache> {
    let cache = this.plans.find((p) => p.a.surface === a.surface && p.a.climate === a.climate && p.b.surface === b.surface && p.b.climate === b.climate)
    if (cache === undefined) {
      cache = { a, b, plan: yield* planSlices(a, b), steps: new Map() }
      this.plans.push(cache)
      if (this.plans.length > 4) {
        this.plans.shift()
      }
    }
    return cache
  }

  private mixed(a: MorphSide | null, b: MorphSide | null, step: number): MorphSide | null {
    if (a === null || b === null) {
      return null
    }
    const cache = this.planOf(a, b)
    if (cache.plan.changed === 0) {
      return b
    }
    const s = Math.min(MORPH_STEPS, Math.max(0, step))
    let hit = cache.steps.get(s)
    if (hit === undefined) {
      hit = mixAt(cache.plan, a, b, s)
      cache.steps.set(s, hit)
    }
    return hit
  }

  private splashMoment(latch: LookLatch): number {
    return Math.floor(((this.book.now - latch.since) / 1000) * SPLASH_BUCKETS_PER_S)
  }

  private splash(shown: MorphSide, seed: number, latch: LookLatch): MorphSide {
    const age = (this.book.now - latch.since) / 1000
    const key = `${this.splashMoment(latch)}`
    if (this.splashed !== null && this.splashKey === key && this.splashed.climate === shown.climate) {
      return this.splashed
    }
    this.splashKey = key
    const h = hash32(seed, Math.floor(latch.since))
    const impact = { lat: Math.asin((2 * ((h & 0xffff) / 65536) - 1) * SPLASH_LAT), lon: (h >>> 16) / 65536 * 2 * Math.PI - Math.PI, radiusCells: SPLASH_RADIUS_CELLS, time: 0 }
    const struck = applyImpacts(shown.surface, [impact], age * (1 - 1e-9), SPLASH_DAY_S)
    return { surface: { ...shown.surface, splash: struck.splash, glow: struck.glow }, climate: shown.climate }
  }
}
