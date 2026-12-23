import type { Point2 } from '../render/camera'
import { Z0, type CloseBody } from '../render/closeup'
import { nearImage } from '../render/period'
import type { PageState } from '../save/format'
import { selfKindOf } from '../render/selfKind'
import { isPresent } from '../systems'
import { leadSunOf } from '../systems/pairStars'
import type { FrameData } from '../worker/protocol'
import { indexOfId } from '../ui/selection'
import type { CloseUp } from './closeUp'
import { starBody, type SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

export type SavedPlanet = NonNullable<PageState['view']['planet']>

export function savedPlanetOf(selector: Pick<SelectionControl, 'planet'>, starId: number | null): SavedPlanet | undefined {
  const planet = selector.planet
  if (planet === null || starId === null) {
    return undefined
  }
  return { index: planet.index, moon: planet.moon }
}

export function lostAt(lookup: Pick<WorldLookup, 'slotAt'>, starId: number, planetIndex: number, frame: FrameData): boolean {
  const at = indexOfId(frame.id, frame.count, starId)
  return at < 0 || !isPresent(lookup.slotAt(frame, at, planetIndex))
}

export interface PlanetResumeDeps {
  closeUp: Pick<CloseUp, 'resumeAt'>
  lookup: Pick<WorldLookup, 'systemAround' | 'focusWorld' | 'pairOf'>
  lost: (starId: number, planetIndex: number, frame: FrameData) => boolean
}

/* A saved planet or moon, put back once its star is selected. A planet that is lost by now, or gone, falls back to the star alone. */
export class PlanetResume {
  private saved: PageState['view'] | null
  private readonly d: PlanetResumeDeps

  constructor(saved: PageState['view'] | null, deps: PlanetResumeDeps) {
    this.saved = saved
    this.d = deps
  }

  restore(starId: number, frame: FrameData): void {
    const saved = this.saved
    this.saved = null
    if (saved !== null && saved.self === true) {
      this.restoreSelf(starId, saved, frame)
      return
    }
    const planet = saved?.planet
    if (saved === null || planet === undefined) {
      return
    }
    const spec = this.d.lookup.systemAround(starId).planets[planet.index]
    if (spec === undefined || (planet.moon !== null && spec.moons[planet.moon] === undefined) || this.d.lost(starId, planet.index, frame)) {
      return
    }
    const body = { starId, planetIndex: planet.index, moonIndex: planet.moon }
    const locked = saved.following && saved.zoom > Z0
    this.d.closeUp.resumeAt(body, saved.zoom, locked, locked ? this.placeOn(body, saved, frame) : null)
  }

  /* A saved close-up of a body itself comes back only while that body is still there to look at, and only when it was locked; otherwise it stays the selected body at the system view. */
  private restoreSelf(starId: number, saved: PageState['view'], frame: FrameData): void {
    const index = indexOfId(frame.id, frame.count, starId)
    const locked = saved.following && saved.zoom > Z0
    if (!locked || index < 0 || selfKindOf(frame.kind[index], frame.flags[index]) === null) {
      return
    }
    const body = { starId, planetIndex: null, moonIndex: null }
    /* A save names no star of a pair: it comes back on the one that shines (LB-137). */
    const pair = this.d.lookup.pairOf(starId)
    this.d.closeUp.resumeAt(body, saved.zoom, locked, this.placeOn(starBody(starId, pair === null ? null : leadSunOf(pair)), saved, frame))
  }

  private placeOn(body: CloseBody, saved: PageState['view'], frame: FrameData): Point2 | null {
    const out = { x: 0, y: 0 }
    if (!this.d.lookup.focusWorld(body, frame, frame.epochTime, out, saved.zoom)) {
      return null
    }
    return { x: nearImage(out.x, saved.x, frame.period), y: nearImage(out.y, saved.y, frame.period) }
  }
}
