import type { Camera } from '../render/camera'
import type { CloseBody } from '../render/closeup'
import { nearImage } from '../render/period'
import { NO_HABITABLE_NOW, NO_HABITABLE_WORLDS, ONLY_HABITABLE_WORLD, WorldCycle, habitabilityLostNote, isHabitable, worldKey, type HabitabilityCache, type WorldCandidate } from '../render/planetOverlay'
import { indexOfId } from '../ui/selection'
import { say } from '../ui/messages'
import type { ToastSink } from '../ui/toastPolicy'
import type { SimClient } from '../worker/client'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

export interface NextWorldDeps {
  client: Pick<SimClient, 'latest'>
  camera: Camera
  habitability: HabitabilityCache
  toasts: ToastSink
  selector: SelectionControl
  lookup: WorldLookup
  cam: CameraControl
  closeUp: CloseUp
  now: () => number
}

/* The Next world key: pick the nearest habitable world not visited yet and fly there, keeping the dive depth, then say so on arrival if it has stopped being habitable on the way. */
export class NextWorld {
  private readonly cycle = new WorldCycle()
  private readonly candidates: WorldCandidate[] = []
  private pending: CloseBody | null = null
  private readonly d: NextWorldDeps

  constructor(deps: NextWorldDeps) {
    this.d = deps
  }

  go(): void {
    const { client, camera, habitability, toasts, selector, lookup, cam, closeUp } = this.d
    const frame = client.latest
    if (!frame || frame.epoch !== 'cosmos') {
      toasts.hint(NO_HABITABLE_WORLDS)
      return
    }
    habitability.refresh(frame, this.d.now(), true)
    const candidates: WorldCandidate[] = habitability.worlds(frame, this.candidates)
    for (const c of candidates) {
      c.x = nearImage(c.x, camera.x, frame.period)
      c.y = nearImage(c.y, camera.y, frame.period)
    }
    const here = selector.bodyOfSelection()
    const pick = this.cycle.next(candidates, camera.x, camera.y, here === null ? null : worldKey(here.starId, here.planetIndex))
    if (pick === null) {
      toasts.hint(candidates.length > 0 ? ONLY_HABITABLE_WORLD : NO_HABITABLE_NOW)
      return
    }
    const world: CloseBody = { starId: pick.id, planetIndex: pick.bestIndex, moonIndex: null }
    this.pending = world
    if (closeUp.travelTo(world)) {
      return
    }
    const from = cam.attachedNow()
    selector.selectPlanet(pick.id, pick.bestIndex, lookup.systemAround(pick.id).planets[pick.bestIndex].name)
    cam.back.rememberOnce()
    cam.startFlight({ from, to: { kind: 'body', body: world }, zoom: closeUp.targets.familyZoomOf(world), arrive: 'family', swap: null })
  }

  reportArrival(): void {
    const world = this.pending
    if (world === null) {
      return
    }
    this.pending = null
    const { client, toasts, lookup } = this.d
    const frame = client.latest
    const index = frame ? indexOfId(frame.id, frame.count, world.starId) : -1
    const planet = lookup.systemAround(world.starId).planets[world.planetIndex]
    if (!frame || index < 0 || planet === undefined) {
      return
    }
    const state = lookup.worldStateOf(planet, frame, index)
    if (isHabitable(state)) {
      return
    }
    toasts.push([say('noLongerHabitable', planet.name, habitabilityLostNote(state, lookup.hostLightOf(frame, index)))])
  }
}
