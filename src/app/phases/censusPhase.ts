import { ART_SCALE } from '../../config'
import { SINGULARITY_REACH_ART } from '../../render/bangFx'
import { systemViewAlpha } from '../../render/camera'
import { countPlanetsAndMoons, countRogues } from '../../systems'
import { ARRIVING_TICKS } from '../arrival.constants'
import { takeCensus } from '../../ui/census'
import type { FrameData } from '../../worker/protocol'
import type { Input } from '../input'
import { Camera } from '../../render/camera'
import type { HabitabilityCache, HabitableHold, WorldCandidate } from '../../render/planetOverlay'
import type { EventFeed } from '../../ui/eventFeed'
import type { Milestones } from '../../ui/milestones'
import type { Onboarding } from '../../ui/onboarding'
import type { ToastPolicy, ToastSink } from '../../ui/toastPolicy'
import type { Opening } from '../opening'
import type { GalaxyWatch } from '../galaxies'
import { beatGalaxies } from '../lateBeatInput'
import type { LateStory } from '../lateStory'
import type { LifeWatch } from '../lifeWatch'
import type { CivLayer } from '../civLayer'
import type { CivPage } from '../civWiring'
import type { SavedWorlds } from '../savedWorlds'
import type { TickContext } from '../tickContext'
import type { HandWiring } from '../handWiring'

const PLANET_COUNT_INTERVAL_MS = 1000

export interface CensusPhaseDeps {
  params: { seed: number }
  camera: Camera
  toasts: ToastSink
  feed: EventFeed
  opening: Opening
  lateStory: LateStory
  savedWorlds: Pick<SavedWorlds, 'observe'>
  lifeWatch: Pick<LifeWatch, 'observe'>
  civs: Pick<CivLayer, 'observe'>
  civPage: Pick<CivPage, 'observe'>
  hand: Pick<HandWiring, 'observe'>
  galaxyWatch: Pick<GalaxyWatch, 'tracker'>
  habitability: HabitabilityCache
  worldCandidates: WorldCandidate[]
  nextHold: HabitableHold
  milestones: Milestones
  onboarding: Onboarding
  toastPolicy: ToastPolicy
  input: Pick<Input, 'pointer'>
}

export class CensusPhase {
  private readonly d: CensusPhaseDeps

  constructor(deps: CensusPhaseDeps) {
    this.d = deps
  }

  take(c: TickContext): void {
    const { camera, opening, input } = this.d
    const pointer = input.pointer
    const { frame, epoch } = c
    c.selected = undefined
    c.hover = undefined
    c.hoverIndex = -1
    c.labelStarId = undefined
    c.focusFact = undefined
    const systemAlpha = systemViewAlpha(camera.zoom * ART_SCALE)
    const census = takeCensus(frame)
    const starCount = census.stars
    const overSingularity = pointer !== null && epoch === 'singularity' && !opening.bang.pressed && opening.singularityDistance(pointer.x, pointer.y) <= SINGULARITY_REACH_ART
    c.systemAlpha = systemAlpha
    c.census = census
    c.starCount = starCount
    c.overSingularity = overSingularity
    this.arrive(c)
  }

  /* A loaded universe arrives over three ticks; a new one, which starts at the singularity, has nothing to spread. */
  private arrive(c: TickContext): void {
    if (c.arriving > 0) {
      c.arriving--
    } else if (c.frame !== null && !c.landed && c.epoch !== 'singularity') {
      c.arriving = ARRIVING_TICKS
    }
    c.landed ||= c.frame !== null
  }

  systems(c: TickContext, frame: FrameData): void {
    const { params, toasts, feed, habitability, worldCandidates, nextHold, milestones, onboarding, toastPolicy, lateStory, savedWorlds, lifeWatch, opening, galaxyWatch } = this.d
    const { at, census, starCount } = c
    if (frame) {
      const ended = opening.finale.readout().ended
      lateStory.observe({ frame, births: c.feedBatch, habitable: habitability.habitableTotal, at, held: opening.finale.busy || ended, galaxies: () => beatGalaxies(frame, galaxyWatch.tracker.list, habitability) })
    }
    toasts.push(toastPolicy.onCensus(census, frame.time))
    if (starCount > 0) {
      onboarding.notify('firstStar', at)
      milestones.notify('star', at)
    }
    habitability.refresh(frame, at)
    if (habitability.habitableTotal > 0) {
      milestones.notify('habitable', at)
    } else if (!nextHold.update(habitability.habitableTotal, at)) {
      milestones.retract('habitable')
    }
    savedWorlds.observe(frame, at)
    lifeWatch.observe(frame, at)
    this.d.civs.observe(frame, c.realTime)
    this.d.civPage.observe(frame, c.at)
    this.d.hand.observe(frame, c.at)
    feed.noteMetals(frame, at, params.seed)
    feed.tick(at, () => habitability.candidates(frame, worldCandidates))
    if (frame && at >= c.nextPlanetCountMs) {
      const counts = countPlanetsAndMoons(frame, params.seed)
      c.planetCount = counts.planets
      c.moonCount = counts.moons
      c.rogueCount = countRogues(frame)
      c.nextPlanetCountMs = at + PLANET_COUNT_INTERVAL_MS
    }
  }
}
