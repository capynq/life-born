import type { NameBook } from '../names/book'
import { resolveSubject, type FeedWorld } from '../ui/feedPolicy'
import type { FocusTarget } from '../ui/feedTypes'
import type { CameraControl } from './cameraControl'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

export interface FeedFocusDeps {
  feedWorld: FeedWorld
  names: Pick<NameBook, 'record'>
  selector: SelectionControl
  lookup: WorldLookup
  cam: CameraControl
}

/* Going to the subject of a feed entry, a calendar entry or a Your Stars row: fly to it if it is still there, or to the place where it ended. */
export class FeedFocus {
  private readonly d: FeedFocusDeps

  constructor(deps: FeedFocusDeps) {
    this.d = deps
  }

  focusEntry(entry: FocusTarget): void {
    const { feedWorld, selector, lookup, cam } = this.d
    const subject = entry.subject
    const target = resolveSubject(subject, feedWorld)
    if (!target.present) {
      if (target.x !== undefined && target.y !== undefined) {
        cam.glideToPlace(target.x, target.y, 'feed-focus-gone', feedWorld.now())
        return
      }
      const x = entry.lastX ?? entry.x
      const y = entry.lastY ?? entry.y
      if (x === undefined || y === undefined) {
        return
      }
      cam.glideToPlace(x, y, 'feed-focus-gone', entry.lastT ?? entry.time)
      return
    }
    if (subject.kind === 'galaxy' && subject.uid !== undefined) {
      selector.selectGalaxy(subject.uid)
      cam.dive()
      return
    }
    if (target.starId === undefined) {
      return
    }
    const host = target.starId
    if (subject.kind === 'planet' && subject.planetIndex !== undefined) {
      const planet = lookup.systemAround(host).planets[subject.planetIndex]
      if (planet !== undefined) {
        selector.selectPlanet(host, subject.planetIndex, planet.name)
        cam.dive()
        return
      }
    }
    selector.selectStar(host)
    if (subject.kind === 'rogue' || selector.starIndex() < 0) {
      cam.back.rememberOnce()
      cam.flyToSelection()
      return
    }
    cam.dive()
  }

  jumpToStar(key: number): void {
    const { names, selector, cam } = this.d
    const body = names.record(key)?.body
    if (body === undefined || body === null) {
      return
    }
    selector.selectStar(body)
    if (!selector.model.following) {
      selector.model.toggleFollow()
    }
    cam.dive()
  }

  showPlaceOf(key: number): void {
    const ended = this.d.names.record(key)?.ended
    if (ended !== undefined) {
      this.d.cam.glideToPlace(ended.x, ended.y, 'show-place', ended.time)
    }
  }
}
