import { findRogue, hostMask, hostSystemId, hostsSystem } from '../../systems'
import { planetLossMessage, say } from '../../ui/messages'
import { indexOfId } from '../../ui/selection'
import { yourStarRows } from '../../ui/yourStars'
import type { FrameData } from '../../worker/protocol'
import { MISS_GRACE_MS } from '../galaxies'
import type { NameBook } from '../../names/book'
import type { EventFeed } from '../../ui/eventFeed'
import type { RogueCauses } from '../../ui/rogueCauses'
import type { Selection } from '../../ui/selection'
import type { ToastSink } from '../../ui/toastPolicy'
import type { YourStars } from '../../ui/yourStars'
import type { Naming } from '../naming'
import type { CloseUp } from '../closeUp'
import type { SelectionControl } from '../selectionControl'
import type { WorldLookup } from '../worldLookup'
import type { TickContext } from '../tickContext'

const YOUR_STARS_REFRESH_MS = 500

export interface SelectionPhaseDeps {
  selection: Selection
  toasts: ToastSink
  feed: EventFeed
  names: NameBook
  naming: Naming
  yourStars: YourStars
  rogueCauses: RogueCauses
  selector: SelectionControl
  lookup: WorldLookup
  closeUp: CloseUp
}

export class SelectionPhase {
  private planetMissingSince: number | null = null
  private nextStarsAt = Number.NEGATIVE_INFINITY
  private readonly d: SelectionPhaseDeps

  constructor(deps: SelectionPhaseDeps) {
    this.d = deps
  }

  resolve(c: TickContext, frame: FrameData): void {
    const { selection, toasts, names, rogueCauses, selector, lookup } = this.d
    const { at } = c
    let index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
    if (index < 0 && selection.id !== null && selector.planet === null) {
      const successor = names.successorOf(selection.id)
      if (successor !== null && successor !== selection.id && indexOfId(frame.id, frame.count, successor) >= 0) {
        selector.selectStar(successor)
        index = indexOfId(frame.id, frame.count, successor)
      }
    }
    if (selector.planet !== null && index >= 0 && hostsSystem(frame.kind[index], frame.sysId[index]) && ((hostMask(frame, index) >>> selector.planet.index) & 1) !== 0) {
      const name = selector.planetName()
      const wasFollowing = selection.following
      const rogue = findRogue(frame, hostSystemId(frame, index), selector.planet.index)
      if (rogue >= 0) {
        selector.selectStar(frame.id[rogue])
        if (wasFollowing) {
          selection.toggleFollow()
        }
        toasts.push([say('planetRogue', name)])
      } else {
        toasts.push([planetLossMessage(name, rogueCauses.get(hostSystemId(frame, index), selector.planet.index)?.cause)])
        selector.clear('planet-lost-mask')
      }
      index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
    }
    if (selector.planet !== null && (index < 0 || !hostsSystem(frame.kind[index], frame.sysId[index]))) {
      if (this.planetMissingSince === null) {
        this.planetMissingSince = at
      }
      index = -1
      if (at - this.planetMissingSince >= MISS_GRACE_MS) {
        const lostSys = selection.id === null ? -1 : lookup.systemIdOfBody(selection.id)
        toasts.push([planetLossMessage(selector.planetName(), rogueCauses.get(lostSys, selector.planet.index)?.cause)])
        selector.clear('planet-missing-500ms')
        this.planetMissingSince = null
      }
    } else {
      this.planetMissingSince = null
    }
    c.index = index
  }

  observe(c: TickContext): void {
    const { selection, feed, names, naming, yourStars, selector, lookup, closeUp } = this.d
    const { at, index } = c
    const beforeStatus = selector.snapshot()
    const status = selection.observe(index >= 0, at)
    if (status === 'closed') {
      selector.noteClear('subject-absent-2s', beforeStatus)
    }
    naming.noteStar(at)
    if (feed.isOpen && at >= this.nextStarsAt) {
      this.nextStarsAt = at + YOUR_STARS_REFRESH_MS
      yourStars.update(yourStarRows(names.adopted(), lookup.stateOfStar))
    }
    if (selection.id === null) {
      selector.dropPlanet()
    }
    if (selector.planet === null || (closeUp.body !== null && closeUp.body.starId !== selection.id)) {
      closeUp.pin(null)
    }
    c.status = status
  }
}
