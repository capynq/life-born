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
import { inFollowBox } from './viewFit'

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
  flight: Pick<FlightLink, 'remember' | 'keepZoomPoint' | 'hold'>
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

  /* The selected body seen as itself (a star, a remnant, a hole, a rogue planet, chosen for itself or not): the one the camera follows when the selection is followed and not as a planet or moon. */
  private selectedSelf(): CloseBody | null {
    const { selection, selector } = this.d
    const body = selector.bodyOfSelection()
    if (body !== null) {
      return body.planetIndex === null ? body : null
    }
    return selection.id === null ? null : { starId: selection.id, planetIndex: null, moonIndex: null }
  }

  /* A selected star or other body not followed takes the follow on the first wheel tick, in or out, when it is on screen inside the box a fresh follow blends to (past it the follow would fly), as a planet does: the camera then carries it as time runs, so it stays where it is on screen instead of sliding away between ticks while the zoom grows its motion (LB-130). Below the system zoom a neighbour under the pointer does not keep the wheel (in a crowded core one nearly always is); from the system zoom on, a wheel-in over a different body is deliberate and goes to it. */
  private takesSelfFollow(factor: number, pointed: CloseBody | null): boolean {
    const self = this.selectedSelf()
    if (self === null || this.d.selection.following || this.d.close.held !== null) {
      return false
    }
    const other = pointed !== null && !sameBody(pointed, self)
    if ((factor > 1 && other && this.d.camera.zoom >= Z0 * (1 - 1e-9)) || !this.screenOf(self, this.shift)) {
      return false
    }
    return inFollowBox(this.d.camera, this.shift.x, this.shift.y)
  }

  /* The camera rides the body from the frame it was drawn on, so the follow starts where it is on screen even when it moves far in one frame. */
  private takeSelfFollow(): void {
    const self = this.selectedSelf()
    this.d.selector.followStar()
    if (self !== null) {
      this.d.flight.hold(self)
    }
  }

  /* What the follow keeps in place: the selected planet or moon it rides as a body, else the selected star or body itself. */
  private followed(): CloseBody | null {
    const { selection, selector } = this.d
    if (!selection.following) {
      return null
    }
    return (selection.followsBody ? selector.bodyOfSelection() : null) ?? this.selectedSelf()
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
    } else if (this.takesSelfFollow(factor, pointed)) {
      this.takeSelfFollow()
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

  /* The zoom keeps one screen point fixed: the held body or the followed one, at its live place on screen now (it moves with its galaxy between ticks), else the pointer. The viewport centre stands in only when the body's place is unknown. */
  private anchorOnScreen(ax: number, ay: number): Point2 {
    const { camera, close } = this.d
    const target = close.held ?? this.followed()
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
