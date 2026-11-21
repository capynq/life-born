import type { Camera, Point2, ViewGlide } from '../render/camera'
import { flightMs, zoomPathLength } from '../render/camera'
import {
  CloseGlide,
  Z0,
  backStop,
  bodyRadiusPx,
  cardCloseStep,
  diveStop,
  dropsLock,
  familyZoom,
  keyTurn,
  lockedMaxZoom,
  moonBasePx,
  settledTurn,
  stopOf,
  turnedViewLon,
  wheelLockAction,
  type CloseBody,
  type CloseTarget,
  type Stop,
} from '../render/closeup'
import { buildCloseScene, CloseRigs, type CloseScene } from '../render/closeScene'
import { clampToFree } from '../render/edgeClamp'
import { edgeTargetOf } from '../render/pairs'
import { moonBoundPx, moonWorldOrbitsPx, planetRadiusPx, type Point } from '../render/planets'
import type { BodyView } from '../render/view'
import { ringSpecFor } from '../surface/rings'
import { starSystemSeed } from '../systems'
import { pairAt } from '../systems/pairDisplay'
import { EdgeMarker } from '../ui/edgeMarker'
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

const PARENT_MARK_INSET_PX = 14
const PARENT_MARK_CLEAR_PAD_PX = 10

/* What the close-up asks of the camera: start a flight, drop the current one, or take the dive and back-out steps of the path. */
export interface FlightLink {
  startFlight(job: FlightJob): void
  cancelFlight(): void
  dive(): void
  backOut(): void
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
  blocked: () => void
  now: () => number
}

/* The close-up of a planet or moon: the lock that pins the camera to the body, the stops of its dive (system, family, close), the close glide, the turn of the view and the parent edge marker. It owns the close body and goal, the turn and the scene last drawn. */
export class CloseUp {
  readonly glide = new CloseGlide()
  private readonly rigs = new CloseRigs()
  private readonly parentMarker: EdgeMarker
  private readonly fixed: Point2 = { x: 0, y: 0 }
  private readonly focusAt: Point = { x: 0, y: 0 }
  private readonly shift: Point2 = { x: 0, y: 0 }
  private readonly markOut: Point2 = { x: 0, y: 0 }
  private readonly moonOrbits: number[] = []
  private pinned: CloseBody | null = null
  private goalBody: CloseBody | null = null
  private turned = 0
  private drawnScene: CloseScene | null = null
  private goalStop: Stop = 'system'
  private travel: { to: CloseBody; close: boolean } | null = null
  private readonly d: CloseUpDeps

  constructor(deps: CloseUpDeps) {
    this.d = deps
    this.parentMarker = new EdgeMarker(deps.ui, deps.tips, () => {
      this.toParent()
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

  get traveling(): boolean {
    return this.travel !== null
  }

  pin(body: CloseBody | null): void {
    this.pinned = body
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
  }

  turnBy(dx: number): void {
    this.turned = turnedViewLon(this.turned, dx, this.radius())
  }

  turnKey(direction: 1 | -1): void {
    this.turned = keyTurn(this.turned, direction)
  }

  inLock(): boolean {
    return this.d.selector.planet !== null && this.d.selection.followsBody && this.d.camera.zoom > Z0
  }

  stop(): Stop {
    return this.glide.active ? this.goalStop : stopOf(this.inLock(), this.pinned !== null)
  }

  syncMaxZoom(): void {
    const b = this.d.selector.bodyOfSelection()
    this.d.camera.maxZoom = b !== null && this.d.selection.followsBody ? this.maxOf(b) : Z0
  }

  glideGoal(view: BodyView, systemTime: number): Point2 {
    return this.goalBody !== null && this.d.lookup.focusWorld(this.goalBody, view, systemTime, this.focusAt) ? this.focusAt : this.fixed
  }

  buildFocus(frame: FrameData, view: BodyView, systemTime: number): CloseScene | null {
    const { selector, selection, camera, lookup, seed } = this.d
    const planet = selector.planet
    if (planet === null || selection.id === null) {
      return null
    }
    const starId = selection.id
    const at = indexOfId(frame.id, frame.count, starId)
    if (at < 0) {
      return null
    }
    const placed = lookup.focusWorld({ starId, planetIndex: planet.index, moonIndex: planet.moon }, view, systemTime, this.shift)
    return buildCloseScene(this.rigs, {
      shiftX: placed ? (this.shift.x - camera.x) * camera.zoom : 0,
      shiftY: placed ? (this.shift.y - camera.y) * camera.zoom : 0,
      starId,
      spec: lookup.systemAround(starId),
      starSeed: starSystemSeed(seed, lookup.systemIdOfBody(starId)),
      planetIndex: planet.index,
      moonIndex: planet.moon ?? -1,
      mass: lookup.lightMassOf(frame, at),
      zoom: camera.zoom,
      time: systemTime,
      viewW: camera.viewW,
      viewH: camera.viewH,
      viewLon: this.turned,
      clouds: this.d.clouds(),
      pair: pairAt(seed, frame, at, starId),
    })
  }

  private targetOf(b: CloseBody): CloseTarget | null {
    const { client, lookup } = this.d
    const frame = client.latest
    const at = frame ? indexOfId(frame.id, frame.count, b.starId) : -1
    const planet = lookup.systemAround(b.starId).planets[b.planetIndex]
    if (!frame || at < 0 || planet === undefined) {
      return null
    }
    const base = planetRadiusPx(planet.radiusEarth)
    if (b.moonIndex !== null) {
      const moon = planet.moons[b.moonIndex]
      return moon === undefined ? null : { basePx: moonBasePx(base, moon.radiusEarth, planet.radiusEarth), ringOuter: 0 }
    }
    const ring = ringSpecFor(planet, lookup.worldStateOf(planet, frame, at).cls)
    return { basePx: base, ringOuter: ring?.outer ?? 0 }
  }

  private radius(): number {
    const b = this.d.selector.bodyOfSelection()
    const target = b === null ? null : this.targetOf(b)
    return target === null ? 0 : bodyRadiusPx(target.basePx, this.d.camera.zoom)
  }

  maxOf(b: CloseBody): number {
    return lockedMaxZoom(this.targetOf(b), this.d.artW(), this.d.artH())
  }

  familyZoomOf(b: CloseBody): number {
    const spec = this.d.lookup.systemAround(b.starId)
    const planet = spec.planets[b.planetIndex]
    if (planet === undefined) {
      return Z0
    }
    const base = planetRadiusPx(planet.radiusEarth)
    let outer = 0
    for (const o of moonWorldOrbitsPx(base, planet, moonBoundPx(spec, b.planetIndex, Z0), this.moonOrbits)) {
      outer = Math.max(outer, o)
    }
    return familyZoom(base, outer / Z0, this.d.artW(), this.d.artH())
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
    this.startClose(b, this.maxOf(b), 'close')
  }

  leaveTo(to: 'family' | 'system'): void {
    this.travel = null
    const b = this.d.selector.bodyOfSelection()
    if (b === null) {
      return
    }
    this.pinned = null
    if (to === 'family') {
      this.startClose(b, this.familyZoomOf(b), 'family')
    } else {
      this.startClose(b, this.d.camera.systemFrameZoom(this.d.lookup.systemAround(b.starId)), 'system')
    }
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
      zoom: toClose ? this.maxOf(target) : this.familyZoomOf(target),
      arrive: toClose ? 'close' : 'family',
      swap: sameBody(from, target) ? null : target,
    })
    return true
  }

  toParent(): void {
    const { selector, lookup } = this.d
    const b = selector.bodyOfSelection()
    if (b === null || b.moonIndex === null) {
      return
    }
    const parent: CloseBody = { starId: b.starId, planetIndex: b.planetIndex, moonIndex: null }
    if (this.travelTo(parent)) {
      return
    }
    selector.selectPlanet(parent.starId, parent.planetIndex, lookup.systemAround(parent.starId).planets[parent.planetIndex].name)
  }

  updateParentMarker(): void {
    const { selector, intake, camera, lookup, hudBoxes, glide } = this.d
    const b = selector.bodyOfSelection()
    if (intake.drawn === null || b === null || b.moonIndex === null || this.pinned === null || this.travel !== null || this.glide.active || glide.active) {
      this.parentMarker.hide()
      return
    }
    const out = this.markOut
    if (!lookup.focusWorld({ starId: b.starId, planetIndex: b.planetIndex, moonIndex: null }, intake.drawn.pick, intake.drawn.systemTime, out)) {
      this.parentMarker.hide()
      return
    }
    const hit = edgeTargetOf(camera.worldToScreenX(out.x), camera.worldToScreenY(out.y), camera.viewW, camera.viewH, PARENT_MARK_INSET_PX)
    if (hit === null) {
      this.parentMarker.hide()
      return
    }
    const free = clampToFree(hit.x, hit.y, { left: PARENT_MARK_INSET_PX, top: PARENT_MARK_INSET_PX, right: camera.viewW - PARENT_MARK_INSET_PX, bottom: camera.viewH - PARENT_MARK_INSET_PX }, hudBoxes.boxes(this.d.now()), PARENT_MARK_CLEAR_PAD_PX)
    if (free === null) {
      this.parentMarker.hide()
      return
    }
    const name = lookup.systemAround(b.starId).planets[b.planetIndex].name
    this.parentMarker.show(free.x, free.y, Math.atan2(hit.dy, hit.dx), name, `Up to ${name}`)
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
    if (selector.planet !== null && selection.followsBody) {
      camera.zoomAt(camera.viewW / 2, camera.viewH / 2, factor)
    } else {
      camera.zoomAt(ax, ay, factor)
    }
    if (dropsLock(zoomBefore, camera.zoom, selection.followsBody)) {
      this.dropLock()
    }
    const pinned = this.pinned
    if (pinned !== null && camera.zoom < this.familyZoomOf(pinned)) {
      this.pinned = null
    } else if (pinned === null && this.inLock() && camera.zoom >= camera.maxZoom * (1 - 1e-9)) {
      this.pinned = selector.bodyOfSelection()
    }
  }

  diveIn(): void {
    const b = this.d.selector.bodyOfSelection()
    if (b === null) {
      this.d.flight.dive()
      return
    }
    const stop = this.stop()
    const next = diveStop(stop)
    if (next === stop) {
      return
    }
    if (next === 'close') {
      this.closeInto(b)
      return
    }
    this.enterLock()
    this.startClose(b, this.familyZoomOf(b), 'family')
  }

  backOutStep(): void {
    const to = backStop(this.stop())
    if (to === null || this.d.selector.bodyOfSelection() === null) {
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
