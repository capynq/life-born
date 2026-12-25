import type { SimEvent } from '../engine/events'
import { hostsSystem } from '../systems'
import type { SunIndex } from '../systems/pairStars'
import { indexOfId } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import type { Passing } from './pairBook'
import { pairDeaths } from './pairDeaths'
import type { SelectionControl } from './selectionControl'
import type { SystemWorlds } from './systemWorlds'

/* The body an event makes of `id`: -1 where it leaves none, null where it does not touch it. */
function madeOf(event: SimEvent, id: number): number | null {
  switch (event.type) {
    case 'starDied':
      return event.id === id && event.which === undefined ? event.remnantId : null
    case 'starCollision':
      return event.aId === id || event.bId === id ? event.remnantId : null
    case 'remnantCollapsed':
      return event.id === id ? event.newId : null
    case 'compactAbsorbed':
      return event.lostId === id ? event.keepId : null
    case 'blackHoleCapture':
      return event.starId === id ? event.holeId : null
    default:
      return null
  }
}

/* The body that the worlds of `id` go round after an event, null for none: of two stars that meet, the heavier keeps its own. */
function hostOf(event: SimEvent, id: number): number | null {
  return event.type === 'starDied' || (event.type === 'starCollision' && event.heavyId === id) ? madeOf(event, id) : null
}

export interface StarHeirsDeps {
  client: Pick<SimClient, 'latest'>
  intake: { readonly pairs: { readonly passing: Passing | null } }
  selector: Pick<SelectionControl, 'sun' | 'self' | 'snapshot' | 'passTo' | 'dropSun' | 'planet'>
  cam: Pick<CameraControl, 'passFocus'>
  closeUp: Pick<CloseUp, 'passGoal' | 'easeToCap'> & { readonly worlds: Pick<SystemWorlds, 'passAll'> }
}

/* Who the choice goes to when a star of the chosen pair dies (LB-137): what the dead star left, if it left a body of its own, else the star that lives on, which keeps the pair's id; and from both to the one body the sim makes of them at the last death or a collision, which the worlds go on with. The same for a star that was always alone, while a world of it or its own close-up is chosen (LB-144). Told of the events ahead of the view's step, right after PairBook, so the camera goes on from the place it held. */
export class StarHeirs {
  private left: { id: number; which: SunIndex; remnant: number } | null = null
  /* A choice on its way to a body that the same frame has already used up: a later event of the batch says what became of it. */
  private onward: Passing | null = null
  private readonly d: StarHeirsDeps

  constructor(deps: StarHeirsDeps) {
    this.d = deps
  }

  note(event: SimEvent): void {
    this.remember(event)
    this.follow(event)
    const { selector } = this.d
    const { passing } = this.d.intake.pairs
    if (passing !== null && passing.id === selector.snapshot().star) {
      this.passAll(passing, selector.planet !== null || selector.sun === passing.at)
      return
    }
    if (event.type === 'starDied' && event.which !== undefined && event.remnantId !== event.id) {
      this.left = { id: event.id, which: event.which, remnant: event.remnantId }
      return
    }
    if (event.type !== 'pairBroken') {
      this.passLone(event)
      return
    }
    const left = this.left
    this.left = null
    if (selector.snapshot().star === event.id && selector.planet === null) {
      this.pass(event.id, event.lost, left !== null && left.id === event.id && left.which === event.lost ? left.remnant : -1)
    }
  }

  private passLone(event: SimEvent): void {
    if (event.type !== 'starDied' && event.type !== 'starCollision') {
      return
    }
    const { selector } = this.d
    const { star } = selector.snapshot()
    if (star === null || (selector.planet === null && !selector.self)) {
      return
    }
    const to = this.heirIn(event, star)
    if (to !== null && to >= 0) {
      this.passAll({ id: star, to, at: 0 }, hostOf(event, star) !== null)
    }
  }

  private heirIn(event: SimEvent, id: number): number | null {
    return this.d.selector.planet === null ? madeOf(event, id) : hostOf(event, id)
  }

  private follow(event: SimEvent): void {
    const owed = this.onward
    const next = owed === null ? null : this.heirIn(event, owed.to)
    if (owed === null || next === null) {
      return
    }
    this.onward = null
    if (next >= 0) {
      this.passAll({ ...owed, to: next }, false)
    }
  }

  /* A dead A that stays in its pair is counted from here on, until the pair ends; a new universe forgets all. */
  private remember(event: SimEvent): void {
    if (event.type === 'bang') {
      pairDeaths.clear()
    } else if (event.type === 'pairBroken' || (event.type === 'starDied' && event.which === undefined)) {
      pairDeaths.forget(event.id)
    } else if (event.type === 'starDied' && event.which === 0 && event.remnantId === event.id) {
      const index = this.indexNow(event.id)
      const { latest } = this.d.client
      if (index >= 0 && latest !== null) {
        pairDeaths.note(event.id, Math.max(0, latest.age[index] - Math.max(0, latest.time - event.time)))
      }
    }
  }

  private indexNow(id: number): number {
    const { latest } = this.d.client
    return latest === null ? -1 : indexOfId(latest.id, latest.count, id)
  }

  private pass(id: number, lost: SunIndex, remnant: number): void {
    const { selector, cam, closeUp } = this.d
    const { sun } = selector
    if (sun === lost && this.indexNow(remnant) >= 0) {
      selector.passTo(remnant)
      cam.passFocus(id, sun, remnant)
      closeUp.passGoal(id, remnant)
    } else {
      selector.dropSun()
      /* The survivor was the one in view: the view stays on it. Else it goes over to it. */
      const stays = sun !== null && sun !== lost
      cam.passFocus(id, stays ? sun : null, id)
      closeUp.passGoal(id, id)
      closeUp.easeToCap(!stays)
      return
    }
    closeUp.easeToCap()
  }

  /* A world stays chosen where the new body has worlds; where it has none the sim has thrown them out. The view stays with `stays`; else, as over a chain, the new body is nowhere near the place held, and the follow goes over to it. */
  private passAll({ id, to, at }: Passing, stays: boolean): void {
    const { client, selector, cam, closeUp } = this.d
    const { planet } = selector
    const { latest } = client
    if (selector.snapshot().star !== id || latest === null) {
      return
    }
    const index = this.indexNow(to)
    if (index < 0) {
      this.onward = { id, to, at }
      return
    }
    if (planet !== null && !hostsSystem(latest.kind[index], latest.sysId[index])) {
      return
    }
    selector.passTo(to)
    cam.passFocus(id, stays ? at : null, to)
    closeUp.passGoal(id, to)
    closeUp.worlds.passAll(id, to)
    closeUp.easeToCap(!stays)
  }
}
