import { pickMoonPlane } from '../../render/moonPlane'
import { findRogue, hostSystemId, hostsSystem } from '../../systems'
import { planetLossMessage, say } from '../../ui/messages'
import { indexOfId } from '../../ui/selection'
import type { FrameData } from '../../worker/protocol'
import { MISS_GRACE_MS } from '../galaxies'
import type { NameBook } from '../../names/book'
import type { RogueCauses } from '../../ui/rogueCauses'
import type { SelectionView } from '../../ui/selection'
import type { ToastSink } from '../../ui/toastPolicy'
import type { CameraControl } from '../cameraControl'
import type { CloseUp } from '../closeUp'
import type { Naming } from '../naming'
import type { ImpactWiring } from '../impactWiring'
import type { EndedStar } from '../endedStar'
import type { SelectionControl } from '../selectionControl'
import type { WorldLookup } from '../worldLookup'
import type { TickContext } from '../tickContext'


export interface SelectionPhaseDeps {
  selection: SelectionView
  toasts: ToastSink
  names: NameBook
  naming: Naming
  rogueCauses: RogueCauses
  selector: SelectionControl
  lookup: WorldLookup
  ended: EndedStar
  impacts: Pick<ImpactWiring, 'step'>
  cam: Pick<CameraControl, 'passFocus'>
  closeUp: Pick<CloseUp, 'passGoal' | 'easeToCap'>
}

export class SelectionPhase {
  private planetMissingSince: number | null = null
  /* The star of the chosen world and its system, by the last frame it was in. */
  private home = { star: -1, sysId: -1 }
  private readonly d: SelectionPhaseDeps

  constructor(deps: SelectionPhaseDeps) {
    this.d = deps
  }

  resolve(c: TickContext, frame: FrameData): void {
    const { selection, toasts, names, rogueCauses, selector, lookup } = this.d
    this.d.impacts.step(c, frame)
    const { at } = c
    let index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
    if (index < 0 && selection.id !== null && selector.planet === null) {
      const successor = names.successorOf(selection.id)
      if (successor !== null && successor !== selection.id && indexOfId(frame.id, frame.count, successor) >= 0) {
        selector.goOn(successor)
        index = indexOfId(frame.id, frame.count, successor)
      }
    }
    if (index >= 0 && selector.sun !== null && !(frame.pairStage[index] > 0)) {
      selector.dropSun()
    }
    const reading = selector.planet === null || index < 0 ? null : lookup.slotAt(frame, index, selector.planet.index)
    if (selector.planet !== null && reading !== null && reading.state !== 'present' && reading.state !== 'absent') {
      const name = selector.planetName()
      const rogue = reading.state === 'rogue' ? findRogue(frame, hostSystemId(frame, index), selector.planet.index) : -1
      if (rogue >= 0) {
        this.goAlone(frame.id[index], selector.planet.index, frame.id[rogue], selector.planet.moon === null)
        toasts.log([say('planetRogue', name)])
      } else {
        const cause = reading.state === 'engulfed' ? 'engulfed' : rogueCauses.get(hostSystemId(frame, index), selector.planet.index)?.cause
        toasts.log([planetLossMessage(name, cause)])
        selector.clear('planet-lost-mask')
      }
      index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
    }
    const hosted = index >= 0 && hostsSystem(frame.kind[index], frame.sysId[index])
    index = this.withThrown(frame, index, hosted)
    if (selector.planet !== null && !hosted) {
      if (this.planetMissingSince === null) {
        this.planetMissingSince = at
      }
      index = -1
      if (at - this.planetMissingSince >= MISS_GRACE_MS) {
        const lostSys = selection.id === null ? -1 : lookup.systemIdOfBody(selection.id)
        toasts.log([planetLossMessage(selector.planetName(), rogueCauses.get(lostSys, selector.planet.index)?.cause)])
        selector.clear('planet-missing-500ms')
        this.planetMissingSince = null
      }
    } else {
      this.planetMissingSince = null
    }
    c.index = index
  }

  /* Where the choice is once a chosen world whose star has ended was found again: it may have been thrown out, and lives on. */
  private withThrown(frame: FrameData, index: number, hosted: boolean): number {
    const { selection, selector, toasts } = this.d
    const { planet } = selector
    if (planet === null) {
      return index
    }
    if (hosted) {
      this.home = { star: frame.id[index], sysId: hostSystemId(frame, index) }
      return index
    }
    const thrown = selection.id === this.home.star ? findRogue(frame, this.home.sysId, planet.index) : -1
    if (thrown < 0) {
      return index
    }
    toasts.log([say('planetRogue', selector.planetName())])
    this.goAlone(this.home.star, planet.index, frame.id[thrown], planet.moon === null)
    return thrown
  }

  /* The view stays on a world torn away, however near it is; from a moon, which is no more, it goes over to it. A follow that rode the world rides it on, one of its star ends. */
  private goAlone(star: number, planet: number, rogue: number, stays: boolean): void {
    const { selection, selector, cam, closeUp } = this.d
    const { following, followsBody } = selection
    selector.goOn(rogue)
    if (followsBody) {
      selector.chooseSelf()
      selector.lockBody()
    } else if (following) {
      selector.dropFollow()
    }
    cam.passFocus(star, stays ? 0 : null, rogue, planet)
    closeUp.passGoal(star, rogue, planet)
    closeUp.easeToCap(!stays)
  }

  observe(c: TickContext): void {
    const { selection, naming, selector, ended, lookup } = this.d
    const { at, index } = c
    const status = selection.observe(index >= 0)
    ended.observe(status, at)
    naming.noteStar(at)
    if (selection.id === null) {
      selector.dropPlanet()
    }
    const body = selector.bodyOfSelection()
    pickMoonPlane(body === null || body.planetIndex === null || body.moonIndex === null ? null : (lookup.systemAround(body.starId).planets.find((p) => p.index === body.planetIndex)?.moons[body.moonIndex] ?? null))
    c.status = status
  }
}
