import type { Camera, Point2 } from '../render/camera'
import { Z0, bodyRadiusPx, dropsLock, wheelHandoff, wheelSubject, type CloseBody } from '../render/closeup'
import { type Point } from '../render/planets'
import type { SelectionView } from '../ui/selection'
import type { FlightLink } from './closeUp'
import type { CloseTargets } from './closeTargets'
import type { SelfClose } from './closeSelf'
import { sameBody } from './focus'
import type { FrameIntake } from './frameIntake'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

/* What the wheel needs of the close-up that owns the held body and the lock. */
export interface WheelPort {
  readonly held: CloseBody | null
  subject(): CloseBody | null
  hold(b: CloseBody): void
  warm(b: CloseBody): void
  enterLock(): void
  dropLock(): void
}

export interface CloseWheelDeps {
  camera: Camera
  intake: Pick<FrameIntake, 'drawn'>
  lookup: WorldLookup
  selection: SelectionView
  selector: SelectionControl
  targets: Pick<CloseTargets, 'maxOf' | 'targetOf'>
  self: Pick<SelfClose, 'subject'>
  flight: Pick<FlightLink, 'remember' | 'keepZoomPoint'>
  blocked: () => void
  close: WheelPort
}

/* The wheel: which body it grows, where the zoom is anchored and when it takes or drops the follow. The selected planet or moon is the wheel's target at every zoom, in and out (LB-102, LB-122). */
export class CloseWheel {
  private readonly shift: Point2 = { x: 0, y: 0 }
  private readonly focusAt: Point = { x: 0, y: 0 }
  private readonly d: CloseWheelDeps

  constructor(deps: CloseWheelDeps) {
    this.d = deps
  }

  /* The wheel already has its body: a held one, or a selected one the camera follows as a body. */
  private engaged(): boolean {
    return this.d.close.held !== null || (this.d.selector.bodyOfSelection() !== null && this.d.selection.followsBody)
  }

  /* A selected planet or moon takes the follow on the first wheel tick, in or out, when the camera follows its star, the pointer is on it or it is on screen: it stays where it is and nothing else is pulled to the centre. Only a pointed star keeps a wheel-in on the star. */
  private takesFollow(factor: number, pointed: CloseBody | null): boolean {
    const { selection, selector } = this.d
    const body = selector.bodyOfSelection()
    if (body === null || body.planetIndex === null || selection.followsBody || this.d.close.held !== null || (factor > 1 && this.isStar(pointed))) {
      return false
    }
    return selection.following || (pointed !== null && sameBody(pointed, body)) || this.onScreen(body)
  }

  private isStar(b: CloseBody | null): boolean {
    return b !== null && b.planetIndex === null
  }

  /* The pointer is on the subject's own disc: a moon whose pick reach overlaps the planet does not take the wheel from it. */
  private pointerOn(b: CloseBody | null, ax: number, ay: number): boolean {
    const target = b === null ? null : this.d.targets.targetOf(b)
    if (b === null || target === null || !this.screenOf(b, this.shift)) {
      return false
    }
    return Math.hypot(this.shift.x - ax, this.shift.y - ay) <= Math.max(1, bodyRadiusPx(target.basePx, this.d.camera.zoom))
  }

  private onScreen(b: CloseBody): boolean {
    const { camera } = this.d
    return this.screenOf(b, this.shift) && this.shift.x >= 0 && this.shift.y >= 0 && this.shift.x <= camera.viewW && this.shift.y <= camera.viewH
  }

  /* The wheel past Z0 grows one body: the selected one when the camera follows it (it is at the centre), else the one under the pointer, else the selected one. A pointed body that is not the selection is held, not selected: the camera carries it, and the zoom keeps it where it is on screen. Deep in, the wheel over another drawn body hands it the subject, if it still has room to grow. */
  zoomBy(ax: number, ay: number, factor: number, pointed: CloseBody | null): void {
    const { camera, selector, selection, close } = this.d
    const zoomBefore = camera.zoom
    if (this.takesFollow(factor, pointed)) {
      close.enterLock()
    }
    const engaged = this.engaged()
    const selected = selector.bodyOfSelection() ?? this.d.self.subject()?.body ?? null
    const current = close.subject()
    const handoff = engaged && !this.pointerOn(current, ax, ay) && wheelHandoff({ factor, zoom: zoomBefore, pointed, current, roomOf: (b) => this.d.targets.maxOf(b) })
    const starWins = selection.following && this.isStar(pointed) && selected !== null && selected.planetIndex !== null
    const subject = handoff ? pointed : wheelSubject({ factor, zoom: zoomBefore, deep: engaged, selected, pointed: selected !== null && selection.following && !starWins ? null : pointed })
    if (subject !== null) {
      this.grow(subject, handoff ? null : selected)
    } else if (!engaged && factor > 1 && zoomBefore >= Z0 * (1 - 1e-9)) {
      this.d.blocked()
    }
    const at = this.anchorOnScreen(ax, ay)
    camera.zoomAt(at.x, at.y, factor)
    this.d.flight.keepZoomPoint()
    if (dropsLock(zoomBefore, camera.zoom, this.engaged()) && !this.keepsBodyFollow()) {
      close.dropLock()
    }
  }

  /* The wheel never takes the follow off a selected planet or moon: leaving the close-up by the wheel keeps it on the body, and only Esc, Backspace or the parent step it out. */
  private keepsBodyFollow(): boolean {
    const body = this.d.selector.bodyOfSelection()
    return this.d.close.held === null && body !== null && body.planetIndex !== null && this.d.selection.followsBody
  }

  private grow(b: CloseBody, selected: CloseBody | null): void {
    const { selector, close } = this.d
    if (b.planetIndex === null) {
      close.warm(b)
      this.d.flight.remember()
    }
    if (selected !== null && sameBody(selected, b)) {
      if (b.planetIndex === null) {
        selector.chooseSelf()
      }
      close.enterLock()
      return
    }
    selector.stopFollowing('hold')
    close.hold(b)
  }

  /* The zoom keeps one screen point fixed: the held body or the selected body the camera follows, wherever it is on screen now, else the pointer. The viewport centre stands in only when the body's place is unknown. */
  private anchorOnScreen(ax: number, ay: number): Point2 {
    const { camera, selection, selector, close } = this.d
    const target = close.held ?? (selection.followsBody ? selector.bodyOfSelection() : null)
    if (target === null) {
      this.shift.x = ax
      this.shift.y = ay
    } else if (!this.screenOf(target, this.shift)) {
      this.shift.x = close.held === null ? camera.viewW / 2 : ax
      this.shift.y = close.held === null ? camera.viewH / 2 : ay
    }
    return this.shift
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
