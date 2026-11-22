import type { Camera, Point2, ViewGlide } from '../render/camera'
import { flightMs, zoomPathLength } from '../render/camera'
import { CloseGlide, Z0, backStop, cardCloseStep, diveStop, dropsLock, keyTurn, settledTurn, stopOf, turnedViewLon, wheelLockAction, type CloseBody, type Stop, type WorldBody } from '../render/closeup'
import { buildCloseScene, CloseRigs, type CloseScene } from '../render/closeScene'
import { buildSelfScene } from '../render/closeSelfBuild'
import { warmSelf } from '../render/closeSelfDraw'
import { SelfRigs } from '../render/closeSelfRigs'
import { type Point } from '../render/planets'
import { selectionMove, type SelectionMove } from '../render/selectionMove'
import type { BodyView } from '../render/view'
import { starSystemSeed } from '../systems'
import type { HudBoxes } from '../ui/hudBoxes'
import { indexOfId, lockFollowBody, type Selection } from '../ui/selection'
import type { TipLayer } from '../ui/tooltip'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import type { FlightJob } from './focus'
import { sameBody } from './focus'
import type { FrameIntake } from './frameIntake'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'
import { CloseTargets } from './closeTargets'
import { SelfClose, type SelfSubject } from './closeSelf'
import { ParentMarker } from './parentMarker'

/* What the close-up asks of the camera: start a flight, drop the current one, or take the dive and back-out steps of the path. */
export interface FlightLink {
  startFlight(job: FlightJob): void
  cancelFlight(): void
  dive(): void
  backOut(): void
  remember(): void
  busy(): boolean
}

export interface CloseUpDeps {
  seed: number
  ui: HTMLElement
  tips: TipLayer
  client: Pick<SimClient, 'latest'>
  camera: Camera
  glide: Pick<ViewGlide, 'active'>
  intake: Pick<FrameIntake, 'drawn'>
  selection: Selection
  selector: SelectionControl
  lookup: WorldLookup
  clouds: () => boolean
  hudBoxes: Pick<HudBoxes, 'boxes'>
  flight: FlightLink
  artW: () => number
  artH: () => number
  viewMinPx: () => number
  centres: () => readonly { cx: number; cy: number }[]
  blocked: () => void
  now: () => number
}

/* The close-up of a planet or moon: the lock that pins the camera to the body, the stops of its dive (system, family, close), the close glide, the turn of the view and the parent edge marker. It owns the close body and goal, the turn and the scene last drawn. */
export class CloseUp {
  readonly glide = new CloseGlide()
  private readonly rigs = new CloseRigs()
  private readonly selfRigs = new SelfRigs()
  private readonly self: SelfClose
  readonly targets: CloseTargets
  private readonly parent: ParentMarker
  private readonly fixed: Point2 = { x: 0, y: 0 }
  private readonly focusAt: Point = { x: 0, y: 0 }
  private readonly shift: Point2 = { x: 0, y: 0 }
  private pinned: CloseBody | null = null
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
    this.parent = new ParentMarker({
      ui: deps.ui,
      tips: deps.tips,
      camera: deps.camera,
      lookup: deps.lookup,
      intake: deps.intake,
      hudBoxes: deps.hudBoxes,
      onClick: () => {
        this.toParent()
      },
      now: deps.now,
    })
  }

  get body(): CloseBody | null {
    return this.pinned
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
    return this.pinned !== null || this.travel !== null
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

  pin(body: CloseBody | null): void {
    this.pinned = body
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
    if (camera.zoom >= camera.maxZoom * (1 - 1e-9)) {
      this.pinned = body
    }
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
    this.turned = settledTurn(this.turned, locked, moving)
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
    return this.glide.active ? this.goalStop : stopOf(this.inLock(), this.pinned !== null)
  }

  syncMaxZoom(): void {
    const { camera, selection } = this.d
    const b = this.d.selector.bodyOfSelection()
    camera.maxZoom = b !== null && selection.followsBody ? this.targets.maxOf(b) : Z0
    if (b !== null && b.planetIndex === null && selection.followsBody && !this.glide.active && camera.zoom > camera.maxZoom) {
      camera.zoom = camera.maxZoom
    }
  }

  glideGoal(view: BodyView, systemTime: number): Point2 {
    return this.goalBody !== null && this.d.lookup.focusWorld(this.goalBody, view, systemTime, this.focusAt) ? this.focusAt : this.fixed
  }

  buildFocus(frame: FrameData, view: BodyView, systemTime: number, realTime: number): CloseScene | null {
    const { selector, selection, camera, lookup, seed } = this.d
    const planet = selector.planet
    if (selection.id === null || (planet === null && !selector.self)) {
      return null
    }
    const starId = selection.id
    const at = indexOfId(frame.id, frame.count, starId)
    if (at < 0) {
      return null
    }
    if (planet === null) {
      return this.buildSelf(frame, at, view, systemTime, realTime)
    }
    const placed = lookup.focusWorld({ starId, planetIndex: planet.index, moonIndex: planet.moon }, view, systemTime, this.shift)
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

  private enterSelf(subject: SelfSubject): void {
    const { client, selector } = this.d
    const frame = client.latest
    const focus = frame ? this.self.focusAt(frame, subject.index, frame.time) : null
    if (focus !== null) {
      warmSelf(this.selfRigs, focus)
    }
    this.d.flight.remember()
    selector.chooseSelf()
    this.closeInto(subject.body)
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
    this.pinned = null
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

  closeInto(b: CloseBody): void {
    this.travel = null
    this.enterLock()
    this.pinned = b
    this.startClose(b, this.targets.maxOf(b), 'close')
  }

  leaveTo(to: 'family' | 'system'): void {
    this.travel = null
    const b = this.d.selector.bodyOfSelection()
    if (b === null) {
      return
    }
    if (to === 'system' && this.leavesToMap()) {
      this.glide.cancel()
      this.dropLock()
      this.d.flight.backOut()
      return
    }
    this.pinned = null
    if (to === 'family') {
      this.startClose(b, this.targets.familyZoomOf(b), 'family')
    } else {
      this.startClose(b, this.systemZoomOf(b), 'system')
    }
  }

  /* A body with no system of its own (a rogue planet, a hole, a neutron star, a lone white dwarf) has no system view to step back to: its close-up leaves to the map it was entered from. */
  leavesToMap(): boolean {
    const b = this.d.selector.bodyOfSelection()
    return b !== null && b.planetIndex === null && !this.self.hosts(b.starId)
  }

  private systemZoomOf(b: CloseBody): number {
    const { camera, lookup } = this.d
    return b.planetIndex === null && !this.self.hosts(b.starId) ? camera.systemViewZoom() : camera.systemFrameZoom(lookup.systemAround(b.starId))
  }

  arrived(done: FlightJob): void {
    this.travel = null
    this.enterLock()
    this.pinned = done.arrive === 'close' ? this.d.selector.bodyOfSelection() : null
  }

  /* Deep (family or close) body switches keep their depth: one flight from the body in view to the next, the selection
     swapping at the widest point of the path where both bodies are smallest. */
  travelTo(target: CloseBody): boolean {
    const from = this.d.selector.bodyOfSelection()
    if (from === null || (this.pinned === null && this.travel === null && !this.inLock())) {
      return false
    }
    if (this.travel === null && sameBody(from, target)) {
      return false
    }
    const toClose = this.travel !== null ? this.travel.close : this.pinned !== null
    this.travel = { to: target, close: toClose }
    this.pinned = null
    this.d.flight.startFlight({
      from: { kind: 'body', body: from },
      to: { kind: 'body', body: target },
      zoom: toClose ? this.targets.maxOf(target) : this.targets.familyZoomOf(target),
      arrive: toClose ? 'close' : 'family',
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

  updateParentMarker(): void {
    const { selector, glide } = this.d
    this.parent.update(selector.bodyOfSelection(), this.pinned !== null, this.travel !== null || this.glide.active || glide.active)
  }

  zoomBy(ax: number, ay: number, factor: number): void {
    const { camera, selection, selector } = this.d
    const zoomBefore = camera.zoom
    const action = wheelLockAction({ factor, zoom: zoomBefore, hasBody: selector.bodyOfSelection() !== null, followsBody: selection.followsBody })
    if (action === 'enter') {
      this.enterLock()
    } else if (action === 'blocked') {
      this.d.blocked()
    }
    if (selector.bodyOfSelection() !== null && selection.followsBody) {
      camera.zoomAt(camera.viewW / 2, camera.viewH / 2, factor)
    } else {
      camera.zoomAt(ax, ay, factor)
    }
    if (dropsLock(zoomBefore, camera.zoom, selection.followsBody)) {
      this.dropLock()
    }
    const pinned = this.pinned
    if (pinned !== null && camera.zoom < this.targets.familyZoomOf(pinned)) {
      this.pinned = null
    } else if (pinned === null && this.inLock() && camera.zoom >= camera.maxZoom * (1 - 1e-9)) {
      this.pinned = selector.bodyOfSelection()
    }
  }

  diveIn(): void {
    const b = this.d.selector.bodyOfSelection()
    if (b === null) {
      const subject = this.self.subject()
      if (subject !== null && (!subject.hosts || this.self.dived(subject))) {
        this.enterSelf(subject)
      } else {
        this.d.flight.dive()
      }
      return
    }
    const stop = this.stop()
    const next = diveStop(stop, b.planetIndex === null)
    if (next === stop) {
      return
    }
    if (next === 'close') {
      this.closeInto(b)
      return
    }
    this.enterLock()
    this.startClose(b, this.targets.familyZoomOf(b), 'family')
  }

  backOutStep(): void {
    const b = this.d.selector.bodyOfSelection()
    const to = backStop(this.stop(), b !== null && b.planetIndex === null)
    if (to === null || b === null) {
      this.d.flight.backOut()
      return
    }
    this.leaveTo(to)
  }

  closeButtonPress(): void {
    const b = this.d.selector.bodyOfSelection()
    const step = cardCloseStep(this.stop(), b !== null)
    if (step === 'leave') {
      this.leaveTo('system')
    } else if (step === 'glide' && b !== null) {
      this.closeInto(b)
    } else {
      this.diveIn()
    }
  }
}
