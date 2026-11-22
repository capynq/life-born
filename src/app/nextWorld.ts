import type { Camera } from '../render/camera'
import type { WorldBody } from '../render/closeup'
import { nearImage } from '../render/period'
import { isHabitable } from '../systems/habitability'
import { NO_HABITABLE_NOW, NO_HABITABLE_WORLDS, ONLY_HABITABLE_WORLD, WorldCycle, habitabilityLostNote, worldKey, type HabitabilityCache, type WorldCandidate } from '../render/planetOverlay'
import { indexOfId } from '../ui/selection'
import { say } from '../ui/messages'
import type { ToastSink } from '../ui/toastPolicy'
import type { SimClient } from '../worker/client'
import { planetClassLabel } from '../ui/describePlanet'
import type { TourTarget } from './idleTour'
import type { FrameData } from '../worker/protocol'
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

function nearestOf(candidates: readonly WorldCandidate[], x: number, y: number): WorldCandidate | null {
  let best: WorldCandidate | null = null
  let bestD = Number.POSITIVE_INFINITY
  for (const c of candidates) {
    const d = Math.hypot(c.x - x, c.y - y)
    if (d < bestD) {
      best = c
      bestD = d
    }
  }
  return best
}

/* The Next world key: pick the nearest habitable world not visited yet and fly there, keeping the dive depth, then say so on arrival if it has stopped being habitable on the way. */
export class NextWorld {
  private readonly cycle = new WorldCycle()
  private readonly candidates: WorldCandidate[] = []
  private pending: WorldBody | null = null
  private first: WorldBody | null = null
  private readonly d: NextWorldDeps

  constructor(deps: NextWorldDeps) {
    this.d = deps
  }

  noteFirst(): void {
    const frame = this.d.client.latest
    if (this.first !== null || !frame || frame.epoch !== 'cosmos') {
      return
    }
    const near = nearestOf(this.candidatesOf(frame), this.d.camera.x, this.d.camera.y)
    if (near !== null) {
      this.first = { starId: near.id, planetIndex: near.bestIndex, moonIndex: null }
    }
  }

  visitFirst(): void {
    const first = this.first
    const frame = this.d.client.latest
    if (first !== null && frame && frame.epoch === 'cosmos' && this.candidatesOf(frame).some((c) => c.id === first.starId && c.bestIndex === first.planetIndex)) {
      this.fly(first)
      return
    }
    this.go()
  }

  go(): void {
    const { client, toasts } = this.d
    const frame = client.latest
    if (!frame || frame.epoch !== 'cosmos') {
      toasts.hint(NO_HABITABLE_WORLDS)
      return
    }
    const candidates = this.candidatesOf(frame)
    const pick = this.choose(candidates)
    if (pick === null) {
      toasts.hint(candidates.length > 0 ? ONLY_HABITABLE_WORLD : NO_HABITABLE_NOW)
      return
    }
    this.fly({ starId: pick.id, planetIndex: pick.bestIndex, moonIndex: null })
  }

  private fly(world: WorldBody): void {
    const { closeUp, cam, selector, lookup } = this.d
    this.pending = world
    if (closeUp.travelTo(world)) {
      return
    }
    const from = cam.attachedNow()
    selector.selectPlanet(world.starId, world.planetIndex, lookup.systemAround(world.starId).planets[world.planetIndex].name)
    cam.back.rememberOnce()
    cam.startFlight({ from, to: { kind: 'body', body: world }, zoom: closeUp.targets.familyZoomOf(world), arrive: 'family', swap: null })
  }

  tour(): TourTarget | null {
    const { client, camera, cam, lookup } = this.d
    const frame = client.latest
    if (!frame || frame.epoch !== 'cosmos') {
      return null
    }
    const pick = this.choose(this.candidatesOf(frame))
    if (pick === null) {
      return null
    }
    const planet = lookup.systemAround(pick.id).planets[pick.bestIndex]
    const state = lookup.worldStateOf(planet, frame, indexOfId(frame.id, frame.count, pick.id))
    cam.rideTo({ kind: 'body', body: { starId: pick.id, planetIndex: pick.bestIndex, moonIndex: null } }, camera.systemViewZoom(), true)
    return { kind: 'world', key: `w${pick.id}.${pick.bestIndex}`, caption: `${planet.name} · ${planetClassLabel(state.cls, state.tempK).toLowerCase()}`, starId: pick.id, planetIndex: pick.bestIndex, name: planet.name }
  }

  private candidatesOf(frame: FrameData): WorldCandidate[] {
    const { camera, habitability } = this.d
    habitability.refresh(frame, this.d.now(), true)
    const candidates: WorldCandidate[] = habitability.worlds(frame, this.candidates)
    for (const c of candidates) {
      c.x = nearImage(c.x, camera.x, frame.period)
      c.y = nearImage(c.y, camera.y, frame.period)
    }
    return candidates
  }

  private choose(candidates: WorldCandidate[]): WorldCandidate | null {
    const { camera, selector } = this.d
    const here = selector.bodyOfSelection()
    return this.cycle.next(candidates, camera.x, camera.y, here === null || here.planetIndex === null ? null : worldKey(here.starId, here.planetIndex))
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
