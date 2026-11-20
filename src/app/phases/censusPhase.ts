import { ART_SCALE } from '../../config'
import { SINGULARITY_REACH_ART } from '../../render/bangFx'
import { systemViewAlpha } from '../../render/camera'
import { countMoons, countPlanets, countRogues } from '../../systems'
import { takeCensus } from '../../ui/census'
import type { FrameData } from '../../worker/protocol'
import type { LoopDeps } from '../loopDeps'
import type { LoopState } from '../loopState'
import type { TickContext } from '../tickContext'

const PLANET_COUNT_INTERVAL_MS = 1000

type CensusPhaseDeps = Pick<LoopDeps, 'params' | 'camera' | 'toasts' | 'feed' | 'opening' | 'habitability' | 'worldCandidates' | 'nextHold' | 'milestones' | 'onboarding' | 'toastPolicy'>

export class CensusPhase {
  private readonly d: CensusPhaseDeps
  private readonly ls: LoopState

  constructor(deps: CensusPhaseDeps, ls: LoopState) {
    this.d = deps
    this.ls = ls
  }

  take(c: TickContext): void {
    const { camera, opening } = this.d
    const ls = this.ls
    const { frame, epoch } = c
    c.selected = undefined
    c.hover = undefined
    c.labelStarId = undefined
    const systemAlpha = systemViewAlpha(camera.zoom * ART_SCALE)
    const census = takeCensus(frame)
    const starCount = census.stars
    const overSingularity = ls.pointer !== null && epoch === 'singularity' && opening.singularityDistance(ls.pointer.x, ls.pointer.y) <= SINGULARITY_REACH_ART
    c.systemAlpha = systemAlpha
    c.census = census
    c.starCount = starCount
    c.overSingularity = overSingularity
  }

  systems(c: TickContext, frame: FrameData): void {
    const { params, toasts, feed, habitability, worldCandidates, nextHold, milestones, onboarding, toastPolicy } = this.d
    const { at, census, starCount } = c
    toasts.push(toastPolicy.onCensus(census))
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
    feed.tick(at, () => habitability.candidates(frame, worldCandidates))
    if (frame && at >= c.nextPlanetCountMs) {
      c.planetCount = countPlanets(frame, params.seed)
      c.moonCount = countMoons(frame, params.seed)
      c.rogueCount = countRogues(frame)
      c.nextPlanetCountMs = at + PLANET_COUNT_INTERVAL_MS
    }
  }
}
