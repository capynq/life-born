import type { Fate } from '../features/fate'
import type { GalaxyTracker } from '../galaxies/tracker'
import { AttachCarry, Camera, FLIGHT_MIN_MS, FollowCentre, FollowMemory, ViewGlide, ZOOM_STEP, flightMs, panPathLength, type Point2 } from '../render/camera'
import type { CloseBody } from '../render/closeup'
import { ViewFraming, type FramingGuide } from '../render/framing'
import { nearImage } from '../render/period'
import type { Point } from '../render/planets'
import type { BodyMarker } from '../render/sceneState'
import type { BodyView } from '../render/view'
import type { SelectionView } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { GalaxyWatch } from './galaxies'
import type { SunIndex } from '../systems/pairStars'
import type { FlightLink } from './closeUp'
import { bodyKey, focusKeyOf, type FlightJob, type Focus } from './focus'
import type { FrameIntake } from './frameIntake'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'
import { ReturnPoint } from './returnPoint'
import { FocusResolver } from './focusResolver'
import { CameraRide } from './cameraRide'
import { ViewFit } from './viewFit'
import { FollowSampler } from './followSampler'
import { heirOf } from './focus'

/* What the camera needs to know of the close-up: whether its glide runs, and the three ways to stop or finish it. */
export interface CloseLink {
  glideActive(): boolean
  cancelGlide(): void
  cancelMotion(): void
  arrived(done: FlightJob): void
}

export interface CameraControlDeps {
  fate: Fate
  worldScale: number
  resumeSelected: boolean | null
  camera: Camera
  client: Pick<SimClient, 'latest'>
  intake: Pick<FrameIntake, 'drawn'>
  selection: SelectionView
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
  private readonly ride: CameraRide
  private touchedAt = Number.NEGATIVE_INFINITY
  readonly sampler = new FollowSampler()
  readonly back: ReturnPoint
  private readonly d: CameraControlDeps

  constructor(deps: CameraControlDeps) {
    this.d = deps
    this.back = new ReturnPoint(deps.camera, deps.client, deps.fate)
    this.size = new ViewFit({ camera: deps.camera, client: deps.client, worldScale: deps.worldScale })
    this.focus = new FocusResolver({ camera: deps.camera, client: deps.client, selection: deps.selection, selector: deps.selector, galaxyWatch: deps.galaxyWatch, galaxies: deps.galaxies, lookup: deps.lookup, size: this.size, anchorOf: deps.anchorOf })
    this.framing = new ViewFraming(deps.camera, () => deps.galaxies.list, (covered) => this.size.fitZoom(covered), deps.resumeSelected)
    this.ride = new CameraRide({ camera: deps.camera, client: deps.client, selection: deps.selection, selector: deps.selector, galaxyWatch: deps.galaxyWatch, galaxies: deps.galaxies, lookup: deps.lookup, focus: this.focus, size: this.size })
  }

  get job(): FlightJob | null {
    return this.current
  }

  get attached(): Focus | null {
    return this.anchored
  }

  get riding(): boolean {
    return this.ride.target !== null
  }

  get focusScreen(): { x: number; y: number } | null {
    return this.screenOfFocus
  }

  get lastTouchAt(): number {
    return this.touchedAt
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

  cancelFlight(): void {
    this.glide.cancel()
    this.current = null
  }

  cancelMotion(): void {
    this.framing.release()
    this.d.close.cancelMotion()
    this.current = null
    this.ride.end()
    this.glide.cancel()
  }

  get framingAuto(): boolean {
    return this.framing.tracking
  }

  setFramingGuide(guide: FramingGuide | null): void {
    this.framing.setGuide(guide)
  }

  stepFraming(at: number, epoch: string | null, busy: boolean): void {
    this.framing.step(at, epoch, busy || this.ride.target !== null)
  }

  /* The star at the focus is another body now, or the one left of its pair. With `sun` it is where that star was, so the view stays on it; without, the follow goes over to it. With `planet` it is only that world of the star, gone on alone. */
  passFocus(id: number, sun: SunIndex | null, to: number, planet?: number): void {
    const was = this.attachedKey()
    const next = this.anchored === null ? null : heirOf(this.anchored, id, to, planet)
    this.anchored = sun === null && next !== this.anchored ? null : next
    if (this.current !== null) {
      this.current = { ...this.current, from: this.current.from === null ? null : heirOf(this.current.from, id, to, planet), to: heirOf(this.current.to, id, to, planet) }
    }
    if (sun !== null && was !== '') {
      const key = this.attachedKey()
      this.attachCarry.rename(was, key)
      this.followMemory.rename(was, key)
      this.followCentre.rename(was, key)
    }
  }

  releaseFollow(selectionFollowing: boolean, galaxyFollowing: boolean, closeActive: boolean): void {
    const holding = selectionFollowing || galaxyFollowing || this.ride.target !== null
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
    this.ride.end()
    this.anchored = goal === null ? null : { kind: 'body', body: goal }
  }

  exitLostBody(view: BodyView, systemTime: number): boolean {
    const target = this.focus.followed()
    if (target !== null && this.focus.resolve(target, view, systemTime, this.flyGoal)) {
      this.followMemory.set(focusKeyOf(target))
      this.startFlight({ from: this.anchored, to: target, zoom: this.focus.diveZoomOf(target), arrive: 'follow', swap: null, pivot: this.focus.sameSystem(this.anchored, target) })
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
    if (!this.focus.resolve(flying.to, view, systemTime, this.flyGoal, flying.zoom * this.glide.wheelScale)) {
      this.cancelMotion()
      return false
    }
    const anchored = flying.from !== null && this.focus.resolve(flying.from, view, systemTime, this.flyAnchor)
    const pose = this.glide.step(at, { x: this.flyGoal.x, y: this.flyGoal.y, zoom: flying.zoom }, this.size.flyEnv(), anchored ? this.flyAnchor : null)
    if (pose) {
      camera.place(pose.x, pose.y, Math.max(camera.minZoom, pose.zoom))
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

  /* The ride: each tick the camera is put on the target's live position until another flight, a camera move, a follow, a new selection or the target's loss ends it. */
  stepRide(at: number, view: BodyView, systemTime: number): void {
    if (this.ride.target === null || this.glide.active || this.d.close.glideActive()) {
      return
    }
    const step = this.ride.next(view, systemTime, this.flyGoal)
    if (step === null) {
      return
    }
    if (step.lost) {
      this.anchored = step.target
    }
    this.followCentre.follow(focusKeyOf(step.target), this.flyGoal.x, this.flyGoal.y, this.d.camera, at, this.span)
  }

  keepZoomPoint(): void {
    this.followCentre.keepOffset(this.d.camera)
    this.back.forgetIfBeyond()
  }

  endRide(): void {
    this.ride.end()
  }

  rideMarker(view: BodyView, systemTime: number): BodyMarker | null {
    return this.ride.marker(view, systemTime)
  }

  followStar(at: number, view: BodyView, index: number, starId: number, systemTime: number): void {
    const { camera, selection, selector, close } = this.d
    if (!selection.following || this.glide.active || close.glideActive()) {
      return
    }
    const star: Focus = selector.starFocus() ?? { kind: 'star', id: starId }
    const wanted = this.focus.followed() ?? star
    const focus = this.focus.resolve(wanted, view, systemTime, this.focusAt) ? wanted : star
    if (focus !== wanted && !this.focus.resolve(star, view, systemTime, this.focusAt)) {
      this.focusAt.x = view.x[index]
      this.focusAt.y = view.y[index]
    }
    const { x: tx, y: ty } = this.focusAt
    const key = focusKeyOf(focus)
    if (this.followMemory.fresh(key) && this.size.offScreenAt(tx, ty)) {
      this.followMemory.set(key)
      this.startFlight({ from: this.anchored, to: focus, zoom: this.size.inViewAt(tx, ty) ? camera.zoom : this.focus.diveZoomOf(focus), arrive: 'follow', swap: null })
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
     and the camera adopts the follow on arrival so nothing re-blends afterwards. A redirect, a flight started while
     another is in the air, rides its new target from the start, and the glide carries the camera's speed into that frame. */
  startFlight(next: FlightJob): void {
    const { camera, close } = this.d
    close.cancelGlide()
    this.ride.end()
    const redirect = this.glide.active && this.current !== null && this.drawnAt(next.to)
    const from = redirect ? next.to : next.from
    const anchored = redirect || (from !== null && this.drawnAt(from))
    this.current = { ...next, from: anchored ? from : null }
    this.glide.start(camera.pose(), this.d.now(), anchored ? { x: this.flyAnchor.x, y: this.flyAnchor.y } : null, next.pivot === true)
  }

  private drawnAt(f: Focus, out: Point2 = this.flyAnchor): boolean {
    const drawn = this.d.intake.drawn
    return drawn !== null && this.focus.resolve(f, drawn.pick, drawn.systemTime, out)
  }

  arrive(done: FlightJob): void {
    const { selector, close } = this.d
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
      this.ride.start(done.to, done.mark === true)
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
    } else {
      selector.setFollowing(true)
    }
    const key = focusKeyOf(done.to)
    this.followCentre.adopt(key)
    this.followMemory.set(key)
    this.anchored = done.to
  }

  userCancel(): void {
    const { camera, selector } = this.d
    const flying = this.current
    this.cancelMotion()
    if (flying === null) {
      return
    }
    const target = this.focus.followed()
    if (target === null) {
      return
    }
    if (!this.drawnAt(target, this.flyGoal) || this.size.offScreenAt(this.flyGoal.x, this.flyGoal.y)) {
      selector.stopFollowing('flight-cancel')
      return
    }
    this.span = flightMs(panPathLength((Math.hypot(this.flyGoal.x - camera.x, this.flyGoal.y - camera.y) * camera.zoom) / this.size.viewMinPx()))
    this.followMemory.set(target.kind === 'galaxy' ? this.followMemory.key : focusKeyOf(target))
  }

  rideTo(to: Focus, zoom: number = this.focus.diveZoomOf(to), mark = false, maxZoom = Number.POSITIVE_INFINITY): void {
    this.startFlight({ from: this.attachedNow(), to, zoom: Math.min(zoom, maxZoom), arrive: 'ride', swap: null, mark })
  }

  flyToSelection(zoom?: number): void {
    const to = this.d.selector.focusOf()
    if (to === null) {
      return
    }
    this.startFlight({ from: this.attachedNow(), to, zoom: zoom ?? this.focus.diveZoomOf(to), arrive: 'follow', swap: null })
  }

  glideToPlanet(revealZoom = 0): void {
    const { camera, selection, lookup } = this.d
    const zoom = camera.stripZoom(selection.id === null ? undefined : lookup.systemAround(selection.id))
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
      camera.zoomAt(camera.viewW / 2, camera.centreY, 1 / ZOOM_STEP)
      return
    }
    this.startFlight({ from: this.attachedNow(), to: { kind: 'place', x: home.x, y: home.y, scale: this.back.scale }, zoom: home.zoom, arrive: 'return', swap: null })
  }

  returning(): boolean {
    return this.glide.active && this.current?.arrive === 'return'
  }

  /* Esc at the system stop or deeper: the step Backspace takes back to the view before the dive, or with none remembered the home view. */
  stepOut(): void {
    if (this.back.pose !== null) {
      this.backOut()
      return
    }
    this.resetView()
  }

  frameHome(covered?: number): void {
    this.cancelMotion()
    this.back.clear()
    this.framing.home(covered)
  }

  resetView(): void {
    const { selection, galaxyWatch, selector } = this.d
    /* The reset closes the card. */
    this.frameHome(0)
    if (selection.id !== null || galaxyWatch.sel !== null) {
      selector.clear('reset-view')
    }
  }

  glideToPlace(x: number, y: number, reason: string, time?: number): void {
    this.flyPlace(x, y, reason, time, this.d.camera.systemViewZoom())
  }

  /* A place is only for what is gone: given a thing that is still there, the flight rides it instead. */
  flyPlace(x: number, y: number, reason: string, time: number | undefined, zoom: number, alive?: Focus): void {
    const { selector } = this.d
    const from = this.attachedNow()
    selector.clear(reason)
    this.back.rememberOnce()
    const there = alive !== undefined && this.drawnAt(alive, this.flyGoal)
    if (alive !== undefined && there) {
      this.startFlight({ from, to: alive, zoom, arrive: 'ride', swap: null })
      return
    }
    this.startFlight({ from, to: { kind: 'place', x, y, scale: this.back.scaleAtTime(time) }, zoom, arrive: 'place', swap: null })
  }
}
