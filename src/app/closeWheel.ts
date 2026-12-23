import type { Camera, Point2 } from '../render/camera'
import { Z0, type CloseBody } from '../render/closeup'
import { type Point } from '../render/planets'
import type { SelectionView } from '../ui/selection'
import type { FlightLink } from './closeUp'
import type { SelfClose } from './closeSelf'
import type { FrameIntake } from './frameIntake'
import { starBody, type SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

/* What the wheel needs of the close-up. */
export interface WheelPort {
  warm(b: CloseBody): void
  enterLock(): void
  syncMaxZoom(): void
}

export interface CloseWheelDeps {
  camera: Camera
  intake: Pick<FrameIntake, 'drawn'>
  lookup: WorldLookup
  selection: SelectionView
  selector: SelectionControl
  self: Pick<SelfClose, 'subject'>
  flight: Pick<FlightLink, 'remember' | 'keepZoomPoint' | 'flyToSelection'>
  blocked: () => void
  close: WheelPort
}

/* The wheel zooms the selection, wherever the pointer is, and the follow brings it to the free centre; with nothing selected it zooms about the pointer. Going in past Z0 takes a body: the selected one, or with nothing selected the one under the pointer, selected then as a click would. */
export class CloseWheel {
  private readonly shift: Point2 = { x: 0, y: 0 }
  private readonly focusAt: Point = { x: 0, y: 0 }
  private readonly d: CloseWheelDeps

  constructor(deps: CloseWheelDeps) {
    this.d = deps
  }

  zoomBy(ax: number, ay: number, factor: number, pointed: CloseBody | null): void {
    const { camera, selector, selection, flight } = this.d
    const deeper = factor > 1 && camera.zoom >= Z0 * (1 - 1e-9)
    if (deeper && selection.id === null && selector.snapshot().galaxy === null && pointed !== null) {
      selector.applyBody(pointed)
    }
    const id = selection.id
    const body = id === null ? null : (selector.bodyOfSelection() ?? this.d.self.subject()?.body ?? null)
    if (deeper) {
      if (body === null) {
        this.d.blocked()
      } else {
        this.lock(body)
      }
    }
    if (id === null) {
      this.zoomAbout(ax, ay, factor)
      return
    }
    selector.setFollowing(true)
    this.d.close.syncMaxZoom()
    const placed = this.screenOf(selector.bodyOfSelection() ?? selector.starOfSelection() ?? starBody(id), this.shift)
    if (placed && !this.inView(this.shift)) {
      flight.flyToSelection(Math.min(camera.maxZoom, Math.max(camera.minZoom, camera.zoom * factor)))
      return
    }
    this.zoomAbout(placed ? this.shift.x : camera.viewW / 2, placed ? this.shift.y : camera.centreY, factor)
  }

  /* A star, a remnant, a hole or a rogue planet is chosen for itself on the way past Z0. */
  private lock(body: CloseBody): void {
    const { selector, close, flight } = this.d
    if (body.planetIndex === null && !selector.self) {
      close.warm(body)
      flight.remember()
      selector.chooseSelf()
    }
    close.enterLock()
  }

  /* The zoom keeps one screen point fixed: the selection where it is now, so a follow still easing goes on from there, else the pointer. */
  private zoomAbout(x: number, y: number, factor: number): void {
    this.d.camera.zoomAt(x, y, factor)
    this.d.flight.keepZoomPoint()
  }

  private inView(at: Point2): boolean {
    const { camera } = this.d
    return at.x >= 0 && at.y >= 0 && at.x <= camera.viewW && at.y <= camera.freeH
  }

  private screenOf(b: CloseBody, out: Point2): boolean {
    const { camera, intake, lookup } = this.d
    if (intake.drawn === null || !lookup.focusWorld(b, intake.drawn.pick, intake.drawn.systemTime, this.focusAt)) {
      return false
    }
    out.x = camera.worldToScreenX(this.focusAt.x)
    out.y = camera.worldToScreenY(this.focusAt.y)
    return true
  }
}
