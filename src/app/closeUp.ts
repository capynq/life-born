import type { Camera, Point2 } from '../render/camera'
import { flightMs, zoomPathLength } from '../render/camera'
import { CloseGlide, Z0, keyTurn, settledTurn, turnedViewLon, type CloseBody, type Stop, type WorldBody } from '../render/closeup'
import { type CloseScene } from '../render/closeScene'
import { type Point } from '../render/planets'
import { selectionMove, type SelectionMove } from '../render/selectionMove'
import type { BodyView } from '../render/view'
import { wrapDelta } from '../sim/period'
import { indexOfId, type SelectionView } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import type { FlightJob } from './focus'
import { sameBody } from './focus'
import type { FrameIntake } from './frameIntake'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'
import { CloseTargets } from './closeTargets'
import { FAR_SCREENS } from './closeUp.constants'
import { SelfClose } from './closeSelf'
import { CloseScenes, type CloseScenesDeps } from './closeScenes'
import { reachedSystemStop } from './systemStop'
import { CloseWheel } from './closeWheel'
import type { CitySurface } from './citySurface'

/* What the close-up asks of the camera: start a flight, drop the current one, hold an unselected body in view, or take the dive and back-out steps of the path. */
export interface FlightLink {
  startFlight(job: FlightJob): void
  cancelFlight(): void
  hold(body: CloseBody): void
  dive(): void
  backOut(): void
  remember(): void
  busy(): boolean
  keepZoomPoint(): void
}

export interface CloseUpDeps {
  seed: number
  client: Pick<SimClient, 'latest'>
  camera: Camera
  intake: Pick<FrameIntake, 'drawn'>
  selection: SelectionView
  selector: SelectionControl
  lookup: WorldLookup
  clouds: () => boolean
  world?: CloseScenesDeps['world']
  flight: FlightLink
  artW: () => number
  artH: () => number
  viewMinPx: () => number
  centres: () => readonly { cx: number; cy: number }[]
  blocked: () => void
  now: () => number
  /* The surface level past the globe (LB-133 step 5): CloseUp hands it the wheel, Esc and a click first. */
  city?: CitySurface
}

/* Seamless zoom past Z0: the body the wheel grows (the selected one, locked and followed, or an unselected one held under the pointer), the frame Enter flies to, the step Esc takes back to the system view, the close glide and the turn of the view. It owns the held body, the glide goal, the turn and the scene last drawn. */
export class CloseUp {
  readonly glide = new CloseGlide()
  private readonly scenes: CloseScenes
  private readonly wheel: CloseWheel
  private readonly self: SelfClose
  readonly targets: CloseTargets
  private readonly fixed: Point2 = { x: 0, y: 0 }
  private readonly focusAt: Point = { x: 0, y: 0 }
  private heldBody: CloseBody | null = null
  private heldUnder = ''
  private goalBody: CloseBody | null = null
  private family: CloseBody | null = null
  private turned = 0
  private drawnScene: CloseScene | null = null
  private goalStop: Stop = 'system'
  private parentOnArrival = false
  private travel: { to: CloseBody; close: boolean } | null = null
  private readonly d: CloseUpDeps

  constructor(deps: CloseUpDeps) {
    this.d = deps
    this.self = new SelfClose({ seed: deps.seed, client: deps.client, camera: deps.camera, selection: deps.selection, selector: deps.selector, lookup: deps.lookup, flying: () => deps.flight.busy(), centres: deps.centres })
    this.targets = new CloseTargets({ client: deps.client, camera: deps.camera, selector: deps.selector, lookup: deps.lookup, self: this.self, artW: deps.artW, artH: deps.artH })
    this.scenes = new CloseScenes({ seed: deps.seed, client: deps.client, camera: deps.camera, lookup: deps.lookup, self: this.self, clouds: deps.clouds, world: deps.world })
    this.wheel = new CloseWheel({ camera: deps.camera, intake: deps.intake, lookup: deps.lookup, selection: deps.selection, selector: deps.selector, targets: this.targets, self: this.self, flight: deps.flight, blocked: deps.blocked, close: this })
    deps.city?.bind(this)
  }

  get city(): CitySurface | null {
    return this.d.city ?? null
  }

  /* The surface level holds the view still on the globe while a city is shown. */
  holdTurn(rad: number): void {
    this.turned += rad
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
      camera.place(at.x, at.y)
    }
    this.enterLock()
    this.syncMaxZoom()
    camera.zoomTo(Math.min(camera.maxZoom, zoom))
  }

  noteShown(scene: CloseScene | null): void {
    this.drawnScene = scene
  }

  /* The system view's worlds, drawn from the close-up's own pictures. */
  get worldRig(): CloseScenes['worlds']['rig'] {
    return this.scenes.worlds.rig
  }

  beginFrame(): void {
    this.scenes.beginFrame()
    const s = this.subject()
    if (s !== null && s.planetIndex !== null) {
      this.family = s
    } else if (this.sceneSubject() === null) {
      this.family = null
    }
  }

  /* The body the close scene is built around: the subject, or while the camera flies from a planet or moon to its own star, the family it left, so a click on the sun keeps the scene (its globe, its moons, the sky sun fading as the star comes into view) instead of dropping it to the map (LB-122). The family is let go on the first frame it is not kept, so a later flight on the star never builds it. */
  sceneSubject(): CloseBody | null {
    const s = this.subject()
    const f = this.family
    if (s !== null || f === null) {
      return s
    }
    return this.d.selection.id === f.starId && this.d.flight.busy() && this.d.camera.zoom > Z0 ? f : null
  }

  endTravel(): void {
    this.travel = null
  }

  cancelMotion(): void {
    this.travel = null
    this.parentOnArrival = false
    this.glide.cancel()
  }

  settle(locked: boolean, moving: boolean): void {
    this.turned = settledTurn(this.turned, locked || this.heldBody !== null, moving)
    if (this.heldBody !== null && !moving && this.d.camera.zoom <= Z0) {
      this.release()
    }
    if (!locked && !moving && this.d.selector.self) {
      this.d.selector.dropSelf()
      this.d.selector.unlockBody()
    }
    if (this.parentOnArrival && !moving) {
      this.selectParentOfMoon()
    }
  }

  /* A moon is not drawn at the system stop or beyond, so leaving its close-up ends with its planet selected, as leaving a planet's does. */
  selectParentOfMoon(): void {
    this.parentOnArrival = false
    const b = this.d.selector.bodyOfSelection()
    if (b !== null && b.moonIndex !== null && b.planetIndex !== null) {
      this.selectPlanetOf(b.starId, b.planetIndex)
    }
  }

  private selectPlanetOf(starId: number, planetIndex: number): void {
    this.d.selector.selectPlanet(starId, planetIndex, this.d.lookup.systemAround(starId).planets[planetIndex].name)
  }

  turnBy(dx: number): void {
    if (this.d.city?.active === true) {
      return
    }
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

  /* A close-up is on screen: past Z0 and not resting at the system stop, which for a tight system lies past Z0 too. */
  closeShown(): boolean {
    return this.stop() === 'close' && !this.atSystemStop()
  }

  syncMaxZoom(): void {
    const { camera, selection } = this.d
    const b = this.heldBody ?? (selection.followsBody ? this.d.selector.bodyOfSelection() : null)
    camera.maxZoom = b !== null ? this.targets.maxOf(b) : Z0
    if (b !== null && b.planetIndex === null && !this.glide.active && camera.zoom > camera.maxZoom) {
      camera.zoomTo(camera.maxZoom)
    }
  }

  glideGoal(view: BodyView, systemTime: number): Point2 {
    return this.goalBody !== null && this.d.lookup.focusWorld(this.goalBody, view, systemTime, this.focusAt) ? this.focusAt : this.fixed
  }

  /* The body drawn in detail at the centre of the close scene: the held one, else the selected one. */
  subject(): CloseBody | null {
    return this.heldBody ?? this.d.selector.bodyOfSelection()
  }

  buildFocus(frame: FrameData, view: BodyView, systemTime: number, realTime: number, spin = 0): CloseScene | null {
    return this.scenes.build(this.sceneSubject(), frame, view, systemTime, realTime, this.turned, spin)
  }

  enterLock(): void {
    if (this.d.selector.bodyOfSelection() === null) {
      return
    }
    this.d.selector.lockBody()
    this.syncMaxZoom()
  }

  dropLock(): void {
    this.d.selector.unlockBody()
    this.d.selector.dropSelf()
    this.heldBody = null
    this.syncMaxZoom()
  }

  startClose(goal: CloseBody | null, toZoom: number, goalStop: Stop): void {
    const { camera, intake, lookup } = this.d
    this.d.flight.cancelFlight()
    this.glide.cancel()
    this.parentOnArrival = false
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
    const deep = this.deep
    this.travel = null
    this.heldBody = null
    if (b.planetIndex === null) {
      selector.chooseSelf()
      this.scenes.warm(b)
      this.d.flight.remember()
    }
    if (this.farOff(b)) {
      this.flyFar(b, zoom, deep)
      return
    }
    this.enterLock()
    this.startClose(b, zoom, 'close')
  }

  private farOff(b: CloseBody): boolean {
    const { camera, intake, lookup } = this.d
    if (intake.drawn === null || !lookup.focusWorld(b, intake.drawn.pick, intake.drawn.systemTime, this.focusAt)) {
      return false
    }
    const period = this.d.client.latest?.period ?? 0
    const off = (d: number): number => (period > 0 ? wrapDelta(d, period) : d)
    return Math.hypot(off(this.focusAt.x - camera.x), off(this.focusAt.y - camera.y)) * camera.zoom > FAR_SCREENS * this.d.viewMinPx()
  }

  /* As travelTo: the camera's own flight, which arrives in the close-up. */
  private flyFar(b: CloseBody, zoom: number, deep: boolean): void {
    this.glide.cancel()
    this.parentOnArrival = false
    this.travel = deep ? { to: b, close: true } : null
    this.d.flight.startFlight({ from: null, to: { kind: 'body', body: b }, zoom, arrive: 'close', swap: null })
  }

  frameZoomOf(b: CloseBody): number {
    return b.planetIndex === null ? this.targets.frameOf(b) : this.targets.familyZoomOf(b)
  }

  /* Esc and Backspace from past Z0: back to the system view of the body's star, or for a body with no system, back to where the view was before. */
  leave(): void {
    if (this.d.city?.leave() === true) {
      return
    }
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
    this.parentOnArrival = b.moonIndex !== null
  }

  /* A body with no system of its own (a rogue planet, a hole, a neutron star, a lone white dwarf) has no system view to step back to: it leaves to the map it was entered from. */
  leavesToMap(): boolean {
    const b = this.subject()
    return b !== null && b.planetIndex === null && !this.self.hosts(b.starId)
  }

  /* Esc and Backspace have no close-up to leave when the body's system stop is the stop the camera is at: that stop can lie past Z0 for a tight system. */
  atSystemStop(): boolean {
    const b = this.subject()
    return b !== null && !this.leavesToMap() && reachedSystemStop(this.d.camera.zoom, this.systemZoomOf(b), this.glide.active)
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

  /* A pick past Z0 is one flight from the body in view to the picked one, framed as Enter frames it. Within one system the pick selects at once: the scene is one layout, so only the camera moves (LB-122); a body of another system takes the selection at the widest point of the path, where both are smallest. Picking the held body itself selects it where it is. */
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
    this.parentOnArrival = false
    this.heldBody = null
    const inSystem = from.starId === target.starId
    if (inSystem && !sameBody(from, target)) {
      this.d.selector.applyBody(target)
    }
    this.d.flight.startFlight({
      from: { kind: 'body', body: from },
      to: { kind: 'body', body: target },
      zoom: this.frameZoomOf(target),
      arrive: 'close',
      swap: inSystem || sameBody(from, target) ? null : target,
      pivot: inSystem,
    })
    return true
  }

  toParent(): void {
    const b = this.d.selector.bodyOfSelection()
    if (b === null || b.moonIndex === null || b.planetIndex === null) {
      return
    }
    const parent: WorldBody = { starId: b.starId, planetIndex: b.planetIndex, moonIndex: null }
    if (this.travelTo(parent)) {
      return
    }
    this.selectPlanetOf(parent.starId, parent.planetIndex)
  }

  /* The wheel past Z0 and below it: see CloseWheel. */
  zoomBy(ax: number, ay: number, factor: number, pointed: CloseBody | null): void {
    if (this.d.city?.wheel(ax, ay, factor) === true) {
      return
    }
    this.wheel.zoomBy(ax, ay, factor, pointed)
  }

  /* An unselected body the wheel grows is held: the camera carries it and the zoom keeps it where it is on screen. */
  hold(b: CloseBody): void {
    this.heldBody = b
    this.heldUnder = this.selectionKey()
    this.d.flight.hold(b)
    this.syncMaxZoom()
  }

  warm(b: CloseBody): void {
    this.scenes.warm(b)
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
    if (this.d.city?.leave() === true) {
      return
    }
    if (this.stop() === 'close' && this.subject() !== null && !this.atSystemStop()) {
      this.leave()
      return
    }
    this.d.flight.backOut()
  }
}
