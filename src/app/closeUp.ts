import type { Camera, Point2 } from '../render/camera'
import { flightMs, zoomPathLength } from '../render/camera'
import { CloseGlide, Z0, dropsLock, keyTurn, settledTurn, turnedViewLon, wheelSubject, type CloseBody, type Stop, type WorldBody } from '../render/closeup'
import { buildCloseScene, CloseRigs, type CloseScene } from '../render/closeScene'
import { buildSelfScene } from '../render/closeSelfBuild'
import { warmSelf } from '../render/closeSelfDraw'
import { SelfRigs } from '../render/closeSelfRigs'
import { type Point } from '../render/planets'
import { selectionMove, type SelectionMove } from '../render/selectionMove'
import type { BodyView } from '../render/view'
import { hostCut, hostForming, hostMask, starSystemSeed } from '../systems'
import { indexOfId, lockFollowBody, type Selection } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import type { FlightJob } from './focus'
import { sameBody } from './focus'
import type { FrameIntake } from './frameIntake'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'
import { CloseTargets } from './closeTargets'
import { SelfClose } from './closeSelf'

/* What the close-up asks of the camera: start a flight, drop the current one, hold an unselected body in view, or take the dive and back-out steps of the path. */
export interface FlightLink {
  startFlight(job: FlightJob): void
  cancelFlight(): void
  hold(body: CloseBody): void
  dive(): void
  backOut(): void
  remember(): void
  busy(): boolean
}

export interface CloseUpDeps {
  seed: number
  client: Pick<SimClient, 'latest'>
  camera: Camera
  intake: Pick<FrameIntake, 'drawn'>
  selection: Selection
  selector: SelectionControl
  lookup: WorldLookup
  clouds: () => boolean
  flight: FlightLink
  artW: () => number
  artH: () => number
  viewMinPx: () => number
  centres: () => readonly { cx: number; cy: number }[]
  blocked: () => void
  now: () => number
}

/* Seamless zoom past Z0: the body the wheel grows (the selected one, locked and followed, or an unselected one held under the pointer), the frame Enter flies to, the step Esc takes back to the system view, the close glide and the turn of the view. It owns the held body, the glide goal, the turn and the scene last drawn. */
export class CloseUp {
  readonly glide = new CloseGlide()
  private readonly rigs = new CloseRigs()
  private readonly selfRigs = new SelfRigs()
  private readonly self: SelfClose
  readonly targets: CloseTargets
  private readonly fixed: Point2 = { x: 0, y: 0 }
  private readonly focusAt: Point = { x: 0, y: 0 }
  private readonly shift: Point2 = { x: 0, y: 0 }
  private heldBody: CloseBody | null = null
  private heldUnder = ''
  private goalBody: CloseBody | null = null
  private turned = 0
  private drawnScene: CloseScene | null = null
  private goalStop: Stop = 'system'
  private travel: { to: CloseBody; close: boolean } | null = null
  private readonly d: CloseUpDeps

  constructor(deps: CloseUpDeps) {
    this.d = deps
    this.self = new SelfClose({ seed: deps.seed, client: deps.client, camera: deps.camera, selection: deps.selection, selector: deps.selector, lookup: deps.lookup, flying: () => deps.flight.busy(), centres: deps.centres })
    this.targets = new CloseTargets({ client: deps.client, camera: deps.camera, selector: deps.selector, lookup: deps.lookup, self: this.self, artW: deps.artW, artH: deps.artH })
  }

  /* The body grown past Z0: the held one, else the locked selection. */
  get body(): CloseBody | null {
    return this.heldBody ?? (this.inLock() ? this.d.selector.bodyOfSelection() : null)
  }

  get held(): CloseBody | null {
    return this.heldBody
  }

  get goal(): CloseBody | null {
    return this.goalBody
  }

  get turn(): number {
    return this.turned
  }

  get shown(): CloseScene | null {
    return this.drawnScene
  }

  get deep(): boolean {
    return this.inLock() || (this.heldBody !== null && this.d.camera.zoom > Z0) || this.travel !== null
  }

  /* The wheel already has its body: a held one, or a selected one the camera follows as a body. */
  private engaged(): boolean {
    return this.heldBody !== null || (this.d.selector.bodyOfSelection() !== null && this.d.selection.followsBody)
  }

  moveTo(starId: number): SelectionMove {
    const { selection, lookup } = this.d
    return selectionMove({
      sameSystem: selection.id !== null && lookup.systemIdOfBody(selection.id) === lookup.systemIdOfBody(starId),
      following: selection.following,
      followsBody: selection.followsBody,
      closeUp: this.deep,
    })
  }

  get traveling(): boolean {
    return this.travel !== null
  }

  /* A selection made while a body is held takes over from it; the one there when the hold began does not. */
  observeSelection(): void {
    const frame = this.d.client.latest
    const gone = this.heldBody !== null && frame !== null && indexOfId(frame.id, frame.count, this.heldBody.starId) < 0
    if (this.heldBody !== null && this.travel === null && (gone || this.selectionKey() !== this.heldUnder)) {
      this.release()
    }
  }

  private selectionKey(): string {
    const planet = this.d.selector.planet
    return `${this.d.selection.id ?? ''}|${planet?.index ?? ''}|${planet?.moon ?? ''}`
  }

  private release(): void {
    this.heldBody = null
    this.syncMaxZoom()
  }

  resumeAt(body: CloseBody, zoom: number, locked: boolean, at: Point2 | null): void {
    const { camera } = this.d
    this.d.selector.applyBody(body)
    if (!locked) {
      return
    }
    if (at !== null) {
      camera.x = at.x
      camera.y = at.y
    }
    this.enterLock()
    this.syncMaxZoom()
    camera.zoom = Math.min(camera.maxZoom, zoom)
  }

  noteShown(scene: CloseScene | null): void {
    this.drawnScene = scene
  }

  beginFrame(): void {
    this.rigs.beginFrame()
  }

  endTravel(): void {
    this.travel = null
  }

  cancelMotion(): void {
    this.travel = null
    this.glide.cancel()
  }

  settle(locked: boolean, moving: boolean): void {
    this.turned = settledTurn(this.turned, locked || this.heldBody !== null, moving)
    if (this.heldBody !== null && !moving && this.d.camera.zoom <= Z0) {
      this.release()
    }
    if (!locked && !moving && this.d.selector.self) {
      this.d.selector.dropSelf()
      this.d.selection.setFollowBody(false)
    }
  }

  turnBy(dx: number): void {
    this.turned = turnedViewLon(this.turned, dx, this.targets.radius())
  }

  turnKey(direction: 1 | -1): void {
    this.turned = keyTurn(this.turned, direction)
  }

  inLock(): boolean {
    return this.d.selector.bodyOfSelection() !== null && this.d.selection.followsBody && this.d.camera.zoom > Z0
  }

  stop(): Stop {
    return this.glide.active ? this.goalStop : this.deep ? 'close' : 'system'
  }

  syncMaxZoom(): void {
    const { camera, selection } = this.d
    const b = this.heldBody ?? (selection.followsBody ? this.d.selector.bodyOfSelection() : null)
    camera.maxZoom = b !== null ? this.targets.maxOf(b) : Z0
    if (b !== null && b.planetIndex === null && !this.glide.active && camera.zoom > camera.maxZoom) {
      camera.zoom = camera.maxZoom
    }
  }

  glideGoal(view: BodyView, systemTime: number): Point2 {
    return this.goalBody !== null && this.d.lookup.focusWorld(this.goalBody, view, systemTime, this.focusAt) ? this.focusAt : this.fixed
  }

  /* The body drawn in detail at the centre of the close scene: the held one, else the selected one. */
  subject(): CloseBody | null {
    return this.heldBody ?? this.d.selector.bodyOfSelection()
  }

  buildFocus(frame: FrameData, view: BodyView, systemTime: number, realTime: number): CloseScene | null {
    const { camera, lookup, seed } = this.d
    const b = this.subject()
    if (b === null) {
      return null
    }
    const starId = b.starId
    const at = indexOfId(frame.id, frame.count, starId)
    if (at < 0) {
      return null
    }
    if (b.planetIndex === null) {
      return this.buildSelf(frame, at, view, systemTime, realTime)
    }
    const planet = { index: b.planetIndex, moon: b.moonIndex }
    const placed = lookup.focusWorld(b, view, systemTime, this.shift)
    const aged = lookup.hostAged(frame, at)
    return buildCloseScene(this.rigs, {
      shiftX: placed ? (this.shift.x - camera.x) * camera.zoom : 0,
      shiftY: placed ? (this.shift.y - camera.y) * camera.zoom : 0,
      starId,
      spec: lookup.systemAround(starId),
      starSeed: starSystemSeed(seed, lookup.systemIdOfBody(starId)),
      planetIndex: planet.index,
      moonIndex: planet.moon ?? -1,
      mass: aged.pair === null ? aged.mass : aged.pair.lightMass,
      zoom: camera.zoom,
      time: systemTime,
      viewW: camera.viewW,
      viewH: camera.viewH,
      viewLon: this.turned,
      clouds: this.d.clouds(),
      pair: aged.pair,
      slots: { mask: hostMask(frame, at), cut: hostCut(frame, at), forming: hostForming(frame, at) },
    })
  }

  private buildSelf(frame: FrameData, at: number, view: BodyView, systemTime: number, realTime: number): CloseScene | null {
    const { camera, lookup } = this.d
    const focus = this.self.focusAt(frame, at, systemTime)
    if (focus === null) {
      return null
    }
    const placed = lookup.focusWorld({ starId: frame.id[at], planetIndex: null, moonIndex: null }, view, systemTime, this.shift)
    return buildSelfScene({
      focus,
      starId: frame.id[at],
      zoom: camera.zoom,
      viewW: camera.viewW,
      viewH: camera.viewH,
      shiftX: placed ? (this.shift.x - camera.x) * camera.zoom : 0,
      shiftY: placed ? (this.shift.y - camera.y) * camera.zoom : 0,
      realTime,
      time: systemTime,
      rigs: this.selfRigs,
      globes: this.rigs,
      viewLon: this.turned,
    })
  }

  private warm(b: CloseBody): void {
    const frame = this.d.client.latest
    const index = frame !== null && b.planetIndex === null ? indexOfId(frame.id, frame.count, b.starId) : -1
    const focus = frame !== null && index >= 0 ? this.self.focusAt(frame, index, frame.time) : null
    if (focus !== null) {
      warmSelf(this.selfRigs, focus)
    }
  }

  enterLock(): void {
    if (this.d.selector.bodyOfSelection() === null) {
      return
    }
    lockFollowBody(this.d.selection)
    this.syncMaxZoom()
  }

  dropLock(): void {
    this.d.selection.setFollowBody(false)
    this.d.selector.dropSelf()
    this.heldBody = null
    this.syncMaxZoom()
  }

  startClose(goal: CloseBody | null, toZoom: number, goalStop: Stop): void {
    const { camera, intake, lookup } = this.d
    this.d.flight.cancelFlight()
    this.glide.cancel()
    this.goalBody = goal
    this.goalStop = goalStop
    if (goal !== null && intake.drawn !== null && lookup.focusWorld(goal, intake.drawn.pick, intake.drawn.systemTime, this.focusAt)) {
      this.fixed.x = this.focusAt.x
      this.fixed.y = this.focusAt.y
    } else {
      this.fixed.x = camera.x
      this.fixed.y = camera.y
    }
    const offScreens = (Math.hypot(this.fixed.x - camera.x, this.fixed.y - camera.y) * camera.zoom) / this.d.viewMinPx()
    this.glide.start(camera.pose(), this.fixed.x, this.fixed.y, toZoom, this.d.now(), flightMs(zoomPathLength(camera.zoom, toZoom, offScreens)), true)
  }

  /* Enter: fly to the body and frame it, a planet or moon with its moons around it, a body with no system at its own end size. Nothing happens once the camera is already as close. */
  frame(b: CloseBody): void {
    const { camera, selector } = this.d
    const zoom = this.frameZoomOf(b)
    const selected = selector.bodyOfSelection()
    if (this.inLock() && selected !== null && sameBody(selected, b) && camera.zoom >= zoom * (1 - 0.02)) {
      return
    }
    this.travel = null
    this.heldBody = null
    if (b.planetIndex === null) {
      selector.chooseSelf()
      this.warm(b)
      this.d.flight.remember()
    }
    this.enterLock()
    this.startClose(b, zoom, 'close')
  }

  frameZoomOf(b: CloseBody): number {
    return b.planetIndex === null ? this.targets.maxOf(b) : this.targets.familyZoomOf(b)
  }

  /* Esc and Backspace from past Z0: back to the system view of the body's star, or for a body with no system, back to where the view was before. */
  leave(): void {
    this.travel = null
    const b = this.subject()
    if (b === null) {
      return
    }
    if (this.leavesToMap()) {
      this.glide.cancel()
      this.dropLock()
      this.d.flight.backOut()
      return
    }
    this.startClose(b, this.systemZoomOf(b), 'system')
  }

  /* A body with no system of its own (a rogue planet, a hole, a neutron star, a lone white dwarf) has no system view to step back to: it leaves to the map it was entered from. */
  leavesToMap(): boolean {
    const b = this.subject()
    return b !== null && b.planetIndex === null && !this.self.hosts(b.starId)
  }

  private systemZoomOf(b: CloseBody): number {
    const { camera, lookup } = this.d
    return b.planetIndex === null && !this.self.hosts(b.starId) ? camera.systemViewZoom() : camera.systemFrameZoom(lookup.systemAround(b.starId))
  }

  arrived(_done: FlightJob): void {
    this.travel = null
    this.heldBody = null
    this.enterLock()
  }

  /* A pick past Z0 is one flight from the body in view to the picked one, framed as Enter frames it, the selection swapping at the widest point of the path where both bodies are smallest. Picking the held body itself selects it where it is. */
  travelTo(target: CloseBody): boolean {
    const held = this.heldBody
    const from = this.d.selector.bodyOfSelection() ?? held
    if (from === null || (this.travel === null && !this.deep)) {
      return false
    }
    if (this.travel === null && sameBody(from, target)) {
      if (held === null || !sameBody(held, target)) {
        return false
      }
      this.heldBody = null
      this.d.selector.applyBody(target)
      this.enterLock()
      return true
    }
    this.travel = { to: target, close: true }
    this.heldBody = null
    this.d.flight.startFlight({
      from: { kind: 'body', body: from },
      to: { kind: 'body', body: target },
      zoom: this.frameZoomOf(target),
      arrive: 'close',
      swap: sameBody(from, target) ? null : target,
    })
    return true
  }

  toParent(): void {
    const { selector, lookup } = this.d
    const b = selector.bodyOfSelection()
    if (b === null || b.moonIndex === null || b.planetIndex === null) {
      return
    }
    const parent: WorldBody = { starId: b.starId, planetIndex: b.planetIndex, moonIndex: null }
    if (this.travelTo(parent)) {
      return
    }
    selector.selectPlanet(parent.starId, parent.planetIndex, lookup.systemAround(parent.starId).planets[parent.planetIndex].name)
  }

  /* The wheel past Z0 grows one body: the selected one when the camera follows it (it is at the centre), else the one under the pointer, else the selected one. A pointed body that is not the selection is held, not selected: the camera carries it, and the zoom keeps it where it is on screen. */
  zoomBy(ax: number, ay: number, factor: number, pointed: CloseBody | null): void {
    const { camera, selector } = this.d
    const zoomBefore = camera.zoom
    const engaged = this.engaged()
    const selected = selector.bodyOfSelection() ?? this.self.subject()?.body ?? null
    const subject = wheelSubject({ factor, zoom: zoomBefore, deep: engaged, selected, pointed: selected !== null && this.d.selection.following ? null : pointed })
    if (subject !== null) {
      this.grow(subject, selected)
    } else if (!engaged && factor > 1 && zoomBefore >= Z0 * (1 - 1e-9)) {
      this.d.blocked()
    }
    const at = this.anchorOnScreen(ax, ay)
    camera.zoomAt(at.x, at.y, factor)
    if (dropsLock(zoomBefore, camera.zoom, this.engaged())) {
      this.dropLock()
    }
  }

  private grow(b: CloseBody, selected: CloseBody | null): void {
    const { selector } = this.d
    if (b.planetIndex === null) {
      this.warm(b)
      this.d.flight.remember()
    }
    if (selected !== null && sameBody(selected, b)) {
      if (b.planetIndex === null) {
        selector.chooseSelf()
      }
      this.enterLock()
      return
    }
    selector.stopFollowing('hold')
    this.heldBody = b
    this.heldUnder = this.selectionKey()
    this.d.flight.hold(b)
    this.syncMaxZoom()
  }

  private anchorOnScreen(ax: number, ay: number): Point2 {
    const { camera, selection, selector, intake, lookup } = this.d
    const held = this.heldBody
    if (held !== null && intake.drawn !== null && lookup.focusWorld(held, intake.drawn.pick, intake.drawn.systemTime, this.focusAt)) {
      this.shift.x = camera.worldToScreenX(this.focusAt.x)
      this.shift.y = camera.worldToScreenY(this.focusAt.y)
      return this.shift
    }
    if (held === null && selector.bodyOfSelection() !== null && selection.followsBody) {
      this.shift.x = camera.viewW / 2
      this.shift.y = camera.viewH / 2
      return this.shift
    }
    this.shift.x = ax
    this.shift.y = ay
    return this.shift
  }

  /* Enter: the selected planet, moon or body without a system is framed; a star with a system dives to its system view. */
  diveIn(): void {
    const b = this.d.selector.bodyOfSelection()
    if (b !== null) {
      this.frame(b)
      return
    }
    const subject = this.self.subject()
    if (subject !== null && !subject.hosts) {
      this.frame(subject.body)
      return
    }
    this.d.flight.dive()
  }

  /* Backspace: from past Z0 the same step back as Esc, else the old back-out to the view before the last dive. */
  backOutStep(): void {
    if (this.stop() === 'close' && this.subject() !== null) {
      this.leave()
      return
    }
    this.d.flight.backOut()
  }
}
