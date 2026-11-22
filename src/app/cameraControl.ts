import type { Fate } from '../features/fate'
import type { GalaxyTracker } from '../galaxies/tracker'
import { AttachCarry, Camera, FLIGHT_MIN_MS, FollowCentre, FollowMemory, ViewGlide, ZOOM_STEP, flightMs, panPathLength, type Point2 } from '../render/camera'
import type { CloseBody } from '../render/closeup'
import { ViewFraming } from '../render/framing'
import { nearImage } from '../render/period'
import { type Point } from '../render/planets'
import type { BodyMarker } from '../render/sceneState'
import type { BodyView } from '../render/view'
import { systemOfStar } from '../systems'
import { type Selection } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { GalaxyWatch } from './galaxies'
import type { FlightLink } from './closeUp'
import { bodyKey, focusKeyOf, type FlightJob, type Focus, type FollowProbe } from './focus'
import type { FrameIntake } from './frameIntake'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'
import { ReturnPoint } from './returnPoint'
import { FocusResolver } from './focusResolver'
import { lostAt } from './planetResume'
import { ViewFit } from './viewFit'
import type { ProbeStats } from '../render/followProbe'

const RIDE_MARK_MAX_FRACTION = 0.3

/* What the camera needs to know of the close-up: the pinned body, whether its glide runs, and the three ways to stop or finish it. */
export interface CloseLink {
  body(): CloseBody | null
  glideActive(): boolean
  cancelGlide(): void
  cancelMotion(): void
  arrived(done: FlightJob): void
}

export interface CameraControlDeps {
  seed: number
  fate: Fate
  worldScale: number
  resumeSelected: boolean | null
  camera: Camera
  client: Pick<SimClient, 'latest'>
  intake: Pick<FrameIntake, 'drawn'>
  selection: Selection
  selector: SelectionControl
  galaxyWatch: GalaxyWatch
  galaxies: Pick<GalaxyTracker, 'find' | 'list'>
  lookup: WorldLookup
  close: CloseLink
  anchorOf: (uid: number) => Point2 | undefined
  familyArrived: () => void
  now: () => number
}

/* Everything that moves the view on purpose: flights and their arrival, the follow of a star, body or galaxy, the ride of a target nothing selects, the return point, focus resolution, the framing of the whole view and the fit to the art size. It owns the flight job, what the camera is attached to, the follow span and the probe that samples a follow. */
export class CameraControl implements FlightLink {
  readonly glide = new ViewGlide()
  private readonly followCentre = new FollowCentre()
  private readonly followMemory = new FollowMemory()
  private readonly attachCarry = new AttachCarry()
  readonly size: ViewFit
  private readonly focus: FocusResolver
  private readonly framing: ViewFraming
  private readonly flyGoal: Point2 = { x: 0, y: 0 }
  private readonly flyAnchor: Point2 = { x: 0, y: 0 }
  private readonly carryAt: Point2 = { x: 0, y: 0 }
  private readonly focusAt: Point = { x: 0, y: 0 }
  private fitted = false
  private current: FlightJob | null = null
  private anchored: Focus | null = null
  private span = FLIGHT_MIN_MS
  private transfer = 0
  private screenOfFocus: { x: number; y: number } | null = null
  private ridden: Focus | null = null
  private rideMarked = false
  private rideSelection = ''
  private readonly rideBox: BodyMarker = { x: 0, y: 0, r: 0, px: 0 }
  private touchedAt = Number.NEGATIVE_INFINITY
  private sampling: FollowProbe | null = null
  readonly back: ReturnPoint
  private readonly d: CameraControlDeps

  constructor(deps: CameraControlDeps) {
    this.d = deps
    this.back = new ReturnPoint(deps.camera, deps.client, deps.fate)
    this.size = new ViewFit({ camera: deps.camera, client: deps.client, worldScale: deps.worldScale })
    this.focus = new FocusResolver({ seed: deps.seed, camera: deps.camera, client: deps.client, selection: deps.selection, selector: deps.selector, galaxyWatch: deps.galaxyWatch, galaxies: deps.galaxies, lookup: deps.lookup, size: this.size, anchorOf: deps.anchorOf, closeBody: () => deps.close.body() })
    this.framing = new ViewFraming(deps.camera, () => deps.galaxies.list, () => this.size.fitZoom(), deps.resumeSelected)
  }

  get job(): FlightJob | null {
    return this.current
  }

  get attached(): Focus | null {
    return this.anchored
  }

  get riding(): boolean {
    return this.ridden !== null
  }

  get focusScreen(): { x: number; y: number } | null {
    return this.screenOfFocus
  }

  get lastTouchAt(): number {
    return this.touchedAt
  }

  get probe(): FollowProbe | null {
    return this.sampling
  }

  get followingKey(): string | null {
    return this.followMemory.key
  }

  resize(artW: number, artH: number): void {
    this.size.set(artW, artH)
    this.d.camera.setView(artW, artH)
    if (!this.fitted) {
      this.fitted = true
      this.frameHome()
    }
  }

  glidingToward(at: number): boolean {
    return (this.glide.active && this.current !== null && this.current.arrive !== 'return' && this.current.arrive !== 'place') || at < this.transfer
  }

  attachedKey(): string {
    return this.anchored === null ? '' : focusKeyOf(this.anchored)
  }

  attachedNow(): Focus | null {
    return this.current !== null ? (this.glide.pastWidest ? this.current.to : this.current.from) : this.anchored
  }

  touch(realTime: number): void {
    this.touchedAt = realTime
  }

  armProbe(wanted: number, mode: FollowProbe['mode'], from: number, resolve: (stats: ProbeStats) => void): void {
    this.sampling = { wanted, mode, from, samples: [], resolve }
  }

  endProbe(): void {
    this.sampling = null
  }

  cancelFlight(): void {
    this.glide.cancel()
    this.current = null
  }

  cancelMotion(): void {
    this.framing.release()
    this.d.close.cancelMotion()
    this.current = null
    this.ridden = null
    this.glide.cancel()
  }

  stepFraming(at: number, epoch: string | null, dolly: number | null, busy: boolean): void {
    this.framing.step(at, epoch, dolly, busy || this.ridden !== null)
  }

  releaseFollow(selectionFollowing: boolean, galaxyFollowing: boolean, closeActive: boolean): void {
    const holding = selectionFollowing || galaxyFollowing || this.ridden !== null
    if (!holding || this.glide.active) {
      this.followCentre.release()
    }
    if (!holding && !this.glide.active && !closeActive) {
      this.anchored = null
      this.followMemory.forget()
    }
  }

  carry(view: BodyView, systemTime: number, period: number): void {
    this.attachCarry.carry(this.d.camera, this.attachedKey(), this.anchored !== null && this.focus.resolve(this.anchored, view, systemTime, this.carryAt) ? this.carryAt : null, period)
  }

  mark(view: BodyView, systemTime: number, focusBody: CloseBody | null): void {
    const camera = this.d.camera
    this.attachCarry.mark(this.attachedKey(), this.anchored !== null && this.focus.resolve(this.anchored, view, systemTime, this.carryAt) ? this.carryAt : null)
    this.screenOfFocus =
      focusBody !== null && this.d.lookup.focusWorld(focusBody, view, systemTime, this.focusAt)
        ? { x: camera.worldToScreenX(this.focusAt.x), y: camera.worldToScreenY(this.focusAt.y) }
        : null
  }

  rideClose(goal: CloseBody | null): void {
    if (goal !== null) {
      this.followCentre.adopt(bodyKey(goal))
    } else {
      this.followCentre.release()
    }
  }

  attachClose(goal: CloseBody | null): void {
    this.ridden = null
    this.anchored = goal === null ? null : { kind: 'body', body: goal }
  }

  exitLostBody(view: BodyView, systemTime: number): boolean {
    const target = this.focus.followed()
    if (target !== null && this.focus.resolve(target, view, systemTime, this.flyGoal)) {
      this.followMemory.set(focusKeyOf(target))
      this.startFlight({ from: this.anchored, to: target, zoom: this.focus.diveZoomOf(target), arrive: 'follow', swap: null })
      return true
    }
    return false
  }

  stepJob(at: number, view: BodyView, systemTime: number): boolean {
    const camera = this.d.camera
    const flying = this.current
    if (flying === null) {
      return false
    }
    if (!this.focus.resolve(flying.to, view, systemTime, this.flyGoal)) {
      this.cancelMotion()
      return false
    }
    const anchored = flying.from !== null && this.focus.resolve(flying.from, view, systemTime, this.flyAnchor)
    const pose = this.glide.step(at, { x: this.flyGoal.x, y: this.flyGoal.y, zoom: flying.zoom }, this.size.flyEnv(), anchored ? this.flyAnchor : null)
    if (pose) {
      camera.x = pose.x
      camera.y = pose.y
      camera.zoom = Math.max(camera.minZoom, pose.zoom)
    }
    if (flying.swap !== null && this.glide.active && this.glide.pastWidest) {
      this.d.selector.applyBody(flying.swap)
      flying.swap = null
    }
    if (!this.glide.active) {
      this.arrive(flying)
    }
    return true
  }

  /* The ride: a flight to something alive ends attached to it, selected or not. Each tick the camera is put on the target's live position until another flight, a camera move, a follow, a new selection or the target's loss ends it. A planet that is lost meanwhile is ridden as its star. */
  stepRide(at: number, view: BodyView, systemTime: number): void {
    const { camera, selection, galaxyWatch, client, lookup } = this.d
    let target = this.ridden
    if (target === null || this.glide.active || this.d.close.glideActive()) {
      return
    }
    if (selection.following || galaxyWatch.sel?.following === true || this.selectionKey() !== this.rideSelection) {
      this.ridden = null
      return
    }
    const frame = client.latest
    if (target.kind === 'body' && target.body.planetIndex !== null && frame !== null && lostAt(lookup, target.body.starId, target.body.planetIndex, frame)) {
      target = { kind: 'star', id: target.body.starId }
      this.ridden = target
      this.anchored = target
    }
    if (!this.focus.resolve(target, view, systemTime, this.flyGoal)) {
      this.ridden = null
      return
    }
    this.followCentre.follow(focusKeyOf(target), this.flyGoal.x, this.flyGoal.y, camera, at, this.span)
  }

  endRide(): void {
    this.ridden = null
  }

  rideMarker(view: BodyView, systemTime: number): BodyMarker | null {
    const target = this.ridden
    if (target === null || !this.rideMarked || !this.focus.resolve(target, view, systemTime, this.focusAt)) {
      return null
    }
    const box = this.rideBox
    box.x = this.focusAt.x
    box.y = this.focusAt.y
    box.px = target.kind === 'galaxy' ? Math.min((this.d.galaxies.find(target.uid)?.radius ?? 0) * this.d.camera.zoom, this.size.viewMinPx() * RIDE_MARK_MAX_FRACTION) : 0
    return box
  }

  private selectionKey(): string {
    return `${this.d.selection.id ?? ''}|${this.d.galaxyWatch.sel?.uid ?? ''}|${this.d.selector.planet?.index ?? ''}`
  }

  followStar(at: number, view: BodyView, index: number, starId: number, systemTime: number): void {
    const { camera, selection, selector, lookup, close } = this.d
    if (!selection.following || this.glide.active || close.glideActive()) {
      return
    }
    let tx = view.x[index]
    let ty = view.y[index]
    let key = `s${selection.id}`
    let focus: Focus = { kind: 'star', id: starId }
    const body = selection.followsBody ? (close.body() ?? selector.bodyOfSelection()) : null
    if (body !== null && lookup.focusWorld(body, view, systemTime, this.focusAt)) {
      tx = this.focusAt.x
      ty = this.focusAt.y
      key = bodyKey(body)
      focus = { kind: 'body', body }
    }
    if (this.followMemory.fresh(key) && this.size.offScreenAt(tx, ty)) {
      this.followMemory.set(key)
      this.startFlight({ from: this.anchored, to: focus, zoom: this.focus.diveZoomOf(focus), arrive: 'follow', swap: null })
    } else {
      if (this.followMemory.fresh(key)) {
        this.span = flightMs(panPathLength((Math.hypot(tx - camera.x, ty - camera.y) * camera.zoom) / this.size.viewMinPx()))
        this.transfer = at + this.span
      }
      this.followMemory.set(key)
      this.followCentre.follow(key, tx, ty, camera, at, this.span)
      this.anchored = focus
    }
  }

  followGalaxy(at: number, uid: number, x: number, y: number, period: number): void {
    const camera = this.d.camera
    if (this.glide.active) {
      return
    }
    const anchor = this.d.anchorOf(uid)
    const gx = anchor?.x ?? nearImage(x, camera.x, period)
    const gy = anchor?.y ?? nearImage(y, camera.y, period)
    const gKey = `g${uid}`
    const focus: Focus = { kind: 'galaxy', uid }
    if (this.followCentre.following !== gKey && this.size.offScreenAt(gx, gy)) {
      this.startFlight({ from: this.anchored, to: focus, zoom: this.focus.diveZoomOf(focus), arrive: 'follow', swap: null })
    } else {
      if (this.followCentre.following !== gKey) {
        this.span = flightMs(panPathLength((Math.hypot(gx - camera.x, gy - camera.y) * camera.zoom) / this.size.viewMinPx()))
      }
      this.followCentre.follow(gKey, gx, gy, camera, at, this.span)
      this.anchored = focus
    }
  }

  /* Every camera jump is one flight: the start view rides the body it was on, the goal is re-resolved each frame,
     and the camera adopts the follow on arrival so nothing re-blends afterwards. */
  startFlight(next: FlightJob): void {
    const { camera, intake, close } = this.d
    close.cancelGlide()
    this.ridden = null
    const anchored = next.from !== null && intake.drawn !== null && this.focus.resolve(next.from, intake.drawn.pick, intake.drawn.systemTime, this.flyAnchor)
    this.current = { ...next, from: anchored ? next.from : null }
    this.glide.start(camera.pose(), this.d.now(), anchored ? { x: this.flyAnchor.x, y: this.flyAnchor.y } : null)
  }

  arrive(done: FlightJob): void {
    const { selection, selector, galaxyWatch, close } = this.d
    this.current = null
    if (done.arrive === 'family') {
      this.d.familyArrived()
    }
    if (done.arrive === 'return') {
      this.back.clear()
      this.anchored = null
      return
    }
    if (done.arrive === 'place') {
      this.anchored = null
      return
    }
    if (done.arrive === 'ride') {
      const key = focusKeyOf(done.to)
      this.ridden = done.to
      this.rideMarked = done.mark === true
      this.rideSelection = this.selectionKey()
      this.followCentre.adopt(key)
      this.followMemory.set(key)
      this.anchored = done.to
      return
    }
    if (done.swap !== null) {
      selector.applyBody(done.swap)
    }
    if (done.arrive === 'close' || done.arrive === 'family') {
      close.arrived(done)
    } else if (galaxyWatch.sel !== null) {
      galaxyWatch.sel.following = true
    } else if (selection.following) {
      selection.setFollowBody(selector.bodyOfSelection() !== null)
    } else {
      selection.toggleFollow(selector.bodyOfSelection() !== null)
    }
    const key = focusKeyOf(done.to)
    this.followCentre.adopt(key)
    this.followMemory.set(key)
    this.anchored = done.to
  }

  userCancel(): void {
    const { camera, intake, selector } = this.d
    const flying = this.current
    this.cancelMotion()
    if (flying === null) {
      return
    }
    const target = this.focus.followed()
    if (target === null) {
      return
    }
    if (intake.drawn === null || !this.focus.resolve(target, intake.drawn.pick, intake.drawn.systemTime, this.flyGoal) || this.size.offScreenAt(this.flyGoal.x, this.flyGoal.y)) {
      selector.stopFollowing('flight-cancel')
      return
    }
    this.span = flightMs(panPathLength((Math.hypot(this.flyGoal.x - camera.x, this.flyGoal.y - camera.y) * camera.zoom) / this.size.viewMinPx()))
    this.followMemory.set(target.kind === 'galaxy' ? this.followMemory.key : focusKeyOf(target))
  }

  rideTo(to: Focus, zoom: number = this.focus.diveZoomOf(to), mark = false): void {
    this.startFlight({ from: this.attachedNow(), to, zoom, arrive: 'ride', swap: null, mark })
  }

  flyToSelection(zoom?: number): void {
    const to = this.d.selector.focusOf()
    if (to === null) {
      return
    }
    this.startFlight({ from: this.attachedNow(), to, zoom: zoom ?? this.focus.diveZoomOf(to), arrive: 'follow', swap: null })
  }

  glideToPlanet(revealZoom = 0): void {
    const { camera, selection, lookup, seed } = this.d
    const zoom = camera.stripZoom(selection.id === null ? undefined : systemOfStar(seed, lookup.systemIdOfBody(selection.id)))
    this.flyToSelection(Math.min(camera.maxZoom, Math.max(zoom, revealZoom)))
  }

  remember(): void {
    this.back.rememberOnce()
  }

  busy(): boolean {
    return this.glide.active
  }

  dive(): void {
    const { galaxyWatch, selector } = this.d
    const diveable = galaxyWatch.sel !== null ? galaxyWatch.selected() !== undefined : selector.starIndex() >= 0
    if (!diveable) {
      return
    }
    this.back.rememberOnce()
    this.flyToSelection()
  }

  backOut(): void {
    const camera = this.d.camera
    this.d.selector.stopFollowing('back-out')
    const home = this.back.pose
    if (home === null) {
      this.cancelMotion()
      camera.zoomAt(camera.viewW / 2, camera.viewH / 2, 1 / ZOOM_STEP)
      return
    }
    this.startFlight({ from: this.attachedNow(), to: { kind: 'place', x: home.x, y: home.y, scale: this.back.scale }, zoom: home.zoom, arrive: 'return', swap: null })
  }

  frameHome(): void {
    this.cancelMotion()
    this.back.clear()
    this.framing.home()
  }

  resetView(): void {
    const { selection, galaxyWatch, selector } = this.d
    this.frameHome()
    if (selection.id !== null || galaxyWatch.sel !== null) {
      selector.clear('reset-view')
    }
  }

  glideToPlace(x: number, y: number, reason: string, time?: number): void {
    this.flyPlace(x, y, reason, time, this.d.camera.systemViewZoom())
  }

  /* A place is only for what is gone: given a thing that is still there, the flight rides it instead. */
  flyPlace(x: number, y: number, reason: string, time: number | undefined, zoom: number, alive?: Focus): void {
    const { intake, selector } = this.d
    const from = this.attachedNow()
    selector.clear(reason)
    this.back.rememberOnce()
    const there = alive !== undefined && intake.drawn !== null && this.focus.resolve(alive, intake.drawn.pick, intake.drawn.systemTime, this.flyGoal)
    if (alive !== undefined && there) {
      this.startFlight({ from, to: alive, zoom, arrive: 'ride', swap: null })
      return
    }
    this.startFlight({ from, to: { kind: 'place', x, y, scale: this.back.scaleAtTime(time) }, zoom, arrive: 'place', swap: null })
  }
}
