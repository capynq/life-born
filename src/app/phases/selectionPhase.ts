import { findRogue, hostMask, hostSystemId, hostsSystem } from '../../systems'
import { planetLossMessage, say } from '../../ui/messages'
import { indexOfId } from '../../ui/selection'
import { yourStarRows } from '../../ui/yourStars'
import type { FrameData } from '../../worker/protocol'
import { MISS_GRACE_MS } from '../galaxies'
import type { LoopDeps } from '../loopDeps'
import type { LoopState } from '../loopState'
import type { TickContext } from '../tickContext'

const YOUR_STARS_REFRESH_MS = 500

type SelectionPhaseDeps = Pick<LoopDeps, 'selection' | 'toasts' | 'feed' | 'names' | 'naming' | 'yourStars' | 'rogueCauses' | 'selectStar' | 'clearSelection' | 'noteClear' | 'selectionSnapshot' | 'currentPlanetName' | 'systemIdOfBody' | 'stateOfStar'>

export class SelectionPhase {
  private planetMissingSince: number | null = null
  private nextStarsAt = Number.NEGATIVE_INFINITY
  private readonly d: SelectionPhaseDeps
  private readonly ls: LoopState

  constructor(deps: SelectionPhaseDeps, ls: LoopState) {
    this.d = deps
    this.ls = ls
  }

  resolve(c: TickContext, frame: FrameData): void {
    const { selection, toasts, names, rogueCauses, selectStar, clearSelection, currentPlanetName, systemIdOfBody } = this.d
    const ls = this.ls
    const { at } = c
    let index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
    if (index < 0 && selection.id !== null && ls.planetSel === null) {
      const successor = names.successorOf(selection.id)
      if (successor !== null && successor !== selection.id && indexOfId(frame.id, frame.count, successor) >= 0) {
        selectStar(successor)
        index = indexOfId(frame.id, frame.count, successor)
      }
    }
    if (ls.planetSel !== null && index >= 0 && hostsSystem(frame.kind[index], frame.sysId[index]) && ((hostMask(frame, index) >>> ls.planetSel.index) & 1) !== 0) {
      const name = currentPlanetName()
      const wasFollowing = selection.following
      const rogue = findRogue(frame, hostSystemId(frame, index), ls.planetSel.index)
      if (rogue >= 0) {
        selectStar(frame.id[rogue])
        if (wasFollowing) {
          selection.toggleFollow()
        }
        toasts.push([say('planetRogue', name)])
      } else {
        toasts.push([planetLossMessage(name, rogueCauses.get(hostSystemId(frame, index), ls.planetSel.index)?.cause)])
        clearSelection('planet-lost-mask')
      }
      index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
    }
    if (ls.planetSel !== null && (index < 0 || !hostsSystem(frame.kind[index], frame.sysId[index]))) {
      if (this.planetMissingSince === null) {
        this.planetMissingSince = at
      }
      index = -1
      if (at - this.planetMissingSince >= MISS_GRACE_MS) {
        const lostSys = selection.id === null ? -1 : systemIdOfBody(selection.id)
        toasts.push([planetLossMessage(currentPlanetName(), rogueCauses.get(lostSys, ls.planetSel.index)?.cause)])
        clearSelection('planet-missing-500ms')
        this.planetMissingSince = null
      }
    } else {
      this.planetMissingSince = null
    }
    c.index = index
  }

  observe(c: TickContext): void {
    const { selection, feed, names, naming, yourStars, noteClear, selectionSnapshot, stateOfStar } = this.d
    const ls = this.ls
    const { at, index } = c
    const beforeStatus = selectionSnapshot()
    const status = selection.observe(index >= 0, at)
    if (status === 'closed') {
      noteClear('subject-absent-2s', beforeStatus)
    }
    naming.noteStar(at)
    if (feed.isOpen && at >= this.nextStarsAt) {
      this.nextStarsAt = at + YOUR_STARS_REFRESH_MS
      yourStars.update(yourStarRows(names.adopted(), stateOfStar))
    }
    if (selection.id === null) {
      ls.planetSel = null
    }
    if (ls.planetSel === null || (ls.closeBody !== null && ls.closeBody.starId !== selection.id)) {
      ls.closeBody = null
    }
    c.status = status
  }
}
