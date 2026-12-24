import { CloseGlobe } from './closeGlobe'
import type { ColonyLook } from './colonies/colonyRule'
import { siteSlices } from './colonies/colonySites'
import { dayInksOf } from './dayInks'
import { LOOK, type Look } from './planetGeometry'
import { Framebuffer } from './framebuffer'
import { C } from './palette'
import { meanPaletteMix } from './paletteMix'
import type { MorphView } from './morphBook'
import { MorphSurface } from './morphSlot'
import { RinglessSlot } from './ringlessSlot'
import type { PlanetSpec } from '../systems'
import { seasonBucket } from '../surface'
import { moonClimate, rampInputsOf } from '../surface/climate'
import { heatStepOf, NEUTRAL_LOOK, type PlanetLook } from '../surface/look'
import { moonSlices } from '../surface/moons'
import type { MorphSide } from '../surface/morphPlan'
import { whole, type Slices } from '../surface/slices'
import type { Climate, Surface } from '../surface/types'
import type { MoonSpec, PlanetClass } from '../systems/types'
import { CLIMATE_BUCKET_K, lockFor, lookCode } from './surfaceSlot'
import { HANDOFF_GLOBE_MIN_PX, orbitSeasonOf } from './closeFrame'
import { groundWidthFor } from './relief/bakeBudget'
import { cloudWidthFor } from './relief/cloudView'
import { bakeSlice, bakeStep } from './relief/groundBake'
import { reliefLookOf } from './relief/reliefLook'
import type { Light } from './closeFrame'
import type { Around } from './living/around'
import { LivingLayer } from './living/livingLayer'
import type { WorldMap } from './worldMap'

/* A world made while the view shows it dissolves in over this many frames. */
const DISSOLVE_FRAMES = 10

/* A frame spends this long at most on making worlds, and the end of the slice it is in. */
const WORK_MS = 1

const SAMPLE_SIZE = 32

const SAMPLE_CENTRE = SAMPLE_SIZE / 2

const SAMPLE = { sample: true } as const

const sampleFb = new Framebuffer(SAMPLE_SIZE, SAMPLE_SIZE)

export interface MoonPrep {
  moon: MoonSpec
  parentCls: PlanetClass
  parentSeed: number
  index: number
}

export interface RigPrep {
  planet: PlanetSpec
  cls: PlanetClass
  starSeed: number
  seedIndex: number
  tempK: number
  look?: PlanetLook
  moon?: MoonPrep
  /* The world's map, where it is the home world the page watches. */
  home?: WorldMap | null
  /* What a people from elsewhere has built on it. */
  colony?: ColonyLook | null
  around?: Around
}

/* A world as a rig pictures it: its facts and its season. */
interface Shown {
  prep: RigPrep
  season: number
}

/* What a rig still has to make, the most pressing first. */
export const OWES = { begun: 0, first: 1, facts: 2, look: 3, season: 4, nothing: 5 } as const

export type Owes = (typeof OWES)[keyof typeof OWES]

/* What a world is, whatever its season: its class, its water and whether it was stripped bare. */
function factsKeyOf({ moon, cls, planet }: RigPrep): string {
  return moon === undefined ? `${cls}|${planet.wet ? 1 : 0}${planet.bare === true ? 1 : 0}` : `${moon.parentCls}|${moon.parentSeed}|${moon.index}`
}

/* What its picture is painted by besides: its warmth, its light, its life and people, and the step of a running change. */
function lookKeyOf({ planet, tempK, look = NEUTRAL_LOOK }: RigPrep, phase: string): string {
  return `${Math.round(tempK / CLIMATE_BUCKET_K)}|${lookCode(look)}|${lockFor(planet, look)}|${planet.name}|${planet.x}|${planet.massEarth}|${phase}`
}

export class CloseBodyRig {
  readonly slot = new MorphSurface()
  readonly globe = new CloseGlobe()
  /* The same world without its ring, for the sizes where smallRing.ts draws the ring. */
  readonly ringless = new RinglessSlot(this.slot)
  readonly small = new CloseGlobe()
  private readonly living = (this.globe.living = new LivingLayer())
  private readonly smallLiving = (this.small.living = new LivingLayer())
  private shownNow: Shown | null = null
  private shownLook = ''
  /* The world's change as the morph book has it now. */
  private view: MorphView | null = null
  private job: Slices<void> | null = null
  private frames = 0
  /* The next slice draws the picture, the one slice that cannot be cut: it gets a frame to itself. */
  private pictureNext = false
  private built = false
  private stamp = ''
  private owed: Owes = OWES.first
  /* The world's own two day inks and whether it glows, for the sizes too small for its surface. */
  day: Look = { lit: C.void, shade: C.void }
  glows = false
  discA: number = C.void
  discB: number = C.void
  discT = 0

  /* What it had still to make when it was last asked for. */
  get owes(): Owes {
    return this.owed
  }

  get ready(): boolean {
    return this.built
  }

  /* The world has left the view: its picture stays, what only makes the next one cheaper goes. */
  rest(): void {
    this.globe.shaded.free()
    this.small.shaded.free()
  }

  /* How much of the world is let through while it dissolves in, 0 to 1. */
  get shown(): number {
    return this.built ? Math.min(1, this.frames / DISSOLVE_FRAMES) : 0
  }

  /* Reads the world's facts again. An urgent world is made at once, whole and in its season. Any other goes on showing what it shows, whatever has changed, while the change is made beside it at WORK_MS a frame, in the frames in which it `mayWork`. What it still owes tells CloseRigs whose turn is next. True when something was made. */
  prepare(prep: RigPrep, light: Light, time: number, urgent = true, mayWork = true): boolean {
    this.frames = urgent ? DISSOLVE_FRAMES : Math.min(DISSOLVE_FRAMES, this.frames + (this.built ? 1 : 0))
    const want: Shown = { prep, season: orbitSeasonOf(prep.planet.period, prep.planet.m0, time) }
    this.globe.home = prep.home ?? null
    this.small.home = this.globe.home
    this.globe.colony = this.small.colony = prep.colony ?? null
    this.living.around = this.smallLiving.around = prep.around
    if (urgent) {
      this.job = null
      this.pictureNext = false
      this.owed = OWES.nothing
      return this.makeWhole(want, light, time)
    }
    this.view = prep.moon === undefined ? this.slot.follow(prep.planet, prep.cls, prep.starSeed, prep.seedIndex, prep.tempK, prep.look ?? NEUTRAL_LOOK) : null
    this.owed = this.owesNow(want)
    if (!mayWork || this.owed === OWES.nothing) {
      return false
    }
    this.job ??= this.makeSlices(this.owed === OWES.look && this.shownNow !== null ? { prep, season: this.shownNow.season } : want, light, time)
    this.work(this.job)
    this.owed = this.job === null ? OWES.nothing : OWES.begun
    return true
  }

  private owesNow(want: Shown): Owes {
    if (this.job !== null) {
      return OWES.begun
    }
    if (!this.built || this.shownNow === null) {
      return OWES.first
    }
    if (factsKeyOf(want.prep) !== factsKeyOf(this.shownNow.prep)) {
      return OWES.facts
    }
    if (lookKeyOf(want.prep, this.slot.phaseOf(this.view)) !== this.shownLook) {
      return OWES.look
    }
    return want.prep.moon === undefined && seasonBucket(want.season) !== seasonBucket(this.shownNow.season) ? OWES.season : OWES.nothing
  }

  private work(job: Slices<void>): void {
    const until = performance.now() + WORK_MS
    do {
      this.pictureNext = false
      if (job.next().done === true) {
        this.job = null
      }
    } while (this.job !== null && !this.pictureNext && performance.now() < until)
  }

  private makeWhole(want: Shown, light: Light, time: number): boolean {
    const { planet, cls, starSeed, seedIndex, tempK, look, moon } = want.prep
    if (moon === undefined) {
      this.slot.select(planet, cls, starSeed, seedIndex, tempK, want.season, undefined, look)
    } else {
      this.slot.selectMoon(moon.moon, planet, moon.parentCls, moon.parentSeed, moon.index, tempK, want.season, look)
    }
    this.nowShows(want)
    if (this.built && this.stampNow() === this.stamp) {
      return false
    }
    if (!this.built && this.slot.current !== null) {
      whole(this.colonySlices(want.prep, this.slot.current, this.slot.climateMap ?? undefined))
    }
    whole(this.pictureSlices(light, time))
    return true
  }

  private *makeSlices(want: Shown, light: Light, time: number): Slices<void> {
    const { planet, cls, starSeed, seedIndex, tempK, look = NEUTRAL_LOOK, moon } = want.prep
    if (moon === undefined) {
      const { view, side } = yield* this.slot.makeSlices(() => this.view ?? this.slot.follow(planet, cls, starSeed, seedIndex, tempK, look), planet, cls, starSeed, seedIndex, tempK, want.season, look)
      yield
      yield* this.groundSlices(side)
      yield
      yield* this.colonySlices(want.prep, side.surface, side.climate)
      yield
      this.slot.show(view, planet, cls, starSeed, seedIndex, tempK, want.season, undefined, look)
    } else {
      const surface = yield* moonSlices(moon.moon, moon.parentCls, moon.parentSeed, moon.index)
      yield
      yield* this.groundSlices({ surface, climate: moonClimate(surface, tempK, rampInputsOf(surface, planet, tempK, look)) })
      yield
      this.slot.selectMoon(moon.moon, planet, moon.parentCls, moon.parentSeed, moon.index, tempK, want.season, look)
    }
    this.nowShows(want)
    yield
    if (!this.built || this.stampNow() !== this.stamp) {
      yield* this.pictureSlices(light, time)
    }
  }

  private nowShows(shown: Shown): void {
    this.shownNow = shown
    this.shownLook = lookKeyOf(shown.prep, this.slot.phaseOf(this.slot.morph))
  }

  /* The relief the picture stands on, made before it is shown. */
  private *groundSlices({ surface: ground, climate }: MorphSide): Slices<void> {
    const { sides } = reliefLookOf(ground, climate)
    yield
    for (const { surface } of sides) {
      while (bakeSlice(surface, groundWidthFor(HANDOFF_GLOBE_MIN_PX))) {
        yield
      }
    }
  }

  /* Where a colony stands on it; one that comes later is laid out by the globe as it draws (colonies/colonyView.ts). */
  private *colonySlices(prep: RigPrep, surface: Surface, climate: Climate | undefined): Slices<void> {
    if (prep.colony) {
      yield* siteSlices(surface, climate, lockFor(prep.planet, prep.look ?? NEUTRAL_LOOK) === 'locked')
    }
  }

  /* Names the picture: another one is owed when it changes. */
  private stampNow(): string {
    const prep = this.shownNow?.prep
    if (prep === undefined) {
      return ''
    }
    return `${this.slot.lookStamp * 8 + heatStepOf(prep.tempK)}|${this.slot.shownClass ?? prep.cls}|${prep.planet.wet ? 1 : 0}${prep.planet.bare === true ? 1 : 0}|${this.slot.morph !== null ? this.slot.pictureStamp : -1}`
  }

  private *pictureSlices(light: Light, time: number): Slices<void> {
    const { slot } = this
    const prep = this.shownNow?.prep
    const sky = slot.current === null ? null : reliefLookOf(slot.current, slot.climateMap ?? undefined).sky
    yield
    while (sky !== null && bakeStep(sky.bake, cloudWidthFor(HANDOFF_GLOBE_MIN_PX))) {
      yield
    }
    this.pictureNext = true
    yield
    this.stamp = this.stampNow()
    this.globe.draw(sampleFb, SAMPLE_CENTRE, SAMPLE_CENTRE, HANDOFF_GLOBE_MIN_PX, slot, light, time, SAMPLE)
    const mix = meanPaletteMix(sampleFb.pixels, SAMPLE_SIZE, SAMPLE_CENTRE, SAMPLE_CENTRE, HANDOFF_GLOBE_MIN_PX)
    this.day = dayInksOf(sampleFb.pixels, SAMPLE_SIZE, SAMPLE_CENTRE, SAMPLE_CENTRE, HANDOFF_GLOBE_MIN_PX, light, LOOK[prep === undefined || prep.moon !== undefined ? 'barren' : prep.cls])
    this.glows = prep !== undefined && prep.moon === undefined && prep.cls === 'lava'
    this.discA = mix.a
    this.discB = mix.b
    this.discT = mix.t
    this.built = true
  }
}
