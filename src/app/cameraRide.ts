import type { GalaxyTracker } from '../galaxies/tracker'
import type { Camera, Point2 } from '../render/camera'
import type { BodyMarker } from '../render/sceneState'
import type { BodyView } from '../render/view'
import type { SelectionView } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { GalaxyWatch } from './galaxies'
import type { Focus } from './focus'
import type { FocusResolver } from './focusResolver'
import type { SelectionControl } from './selectionControl'
import type { ViewFit } from './viewFit'
import type { WorldLookup } from './worldLookup'
import { lostAt } from './planetResume'

const RIDE_MARK_MAX_FRACTION = 0.3

export interface CameraRideDeps {
  camera: Camera
  client: Pick<SimClient, 'latest'>
  selection: SelectionView
  selector: SelectionControl
  galaxyWatch: GalaxyWatch
  galaxies: Pick<GalaxyTracker, 'find'>
  lookup: WorldLookup
  focus: FocusResolver
  size: ViewFit
}

export interface RideStep {
  target: Focus
  lost: boolean
}

/* The ride: a flight to something alive ends attached to it, selected or not. It keeps what is ridden, whether its stop is marked, and the selection it began under; a follow, a galaxy follow or another selection ends it, and a planet that is lost meanwhile is ridden as its star. */
export class CameraRide {
  private ridden: Focus | null = null
  private rideMarked = false
  private rideSelection = ''
  private readonly rideBox: BodyMarker = { x: 0, y: 0, r: 0, px: 0 }
  private readonly markAt: Point2 = { x: 0, y: 0 }
  private readonly d: CameraRideDeps

  constructor(deps: CameraRideDeps) {
    this.d = deps
  }

  get target(): Focus | null {
    return this.ridden
  }

  start(to: Focus, marked: boolean): void {
    this.ridden = to
    this.rideMarked = marked
    this.rideSelection = this.selectionKey()
  }

  end(): void {
    this.ridden = null
  }

  /* Where the ridden target is this tick, written to `out`, or null once the ride has ended. */
  next(view: BodyView, systemTime: number, out: Point2): RideStep | null {
    const { selection, galaxyWatch, client, lookup } = this.d
    let target = this.ridden
    if (target === null) {
      return null
    }
    if (selection.following || galaxyWatch.sel?.following === true || this.selectionKey() !== this.rideSelection) {
      this.ridden = null
      return null
    }
    const frame = client.latest
    let lost = false
    if (target.kind === 'body' && target.body.planetIndex !== null && frame !== null && lostAt(lookup, target.body.starId, target.body.planetIndex, frame)) {
      target = { kind: 'star', id: target.body.starId }
      this.ridden = target
      lost = true
    }
    if (!this.d.focus.resolve(target, view, systemTime, out)) {
      this.ridden = null
      return null
    }
    return { target, lost }
  }

  marker(view: BodyView, systemTime: number): BodyMarker | null {
    const target = this.ridden
    if (target === null || !this.rideMarked || !this.d.focus.resolve(target, view, systemTime, this.markAt)) {
      return null
    }
    const box = this.rideBox
    box.x = this.markAt.x
    box.y = this.markAt.y
    box.px = target.kind === 'galaxy' ? Math.min((this.d.galaxies.find(target.uid)?.radius ?? 0) * this.d.camera.zoom, this.d.size.viewMinPx() * RIDE_MARK_MAX_FRACTION) : 0
    return box
  }

  private selectionKey(): string {
    return `${this.d.selection.id ?? ''}|${this.d.galaxyWatch.sel?.uid ?? ''}|${this.d.selector.planet?.index ?? ''}`
  }
}
