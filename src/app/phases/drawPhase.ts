import { layoutGalaxyLabels } from '../../galaxies/labels'
import { Z0 } from '../../render/closeup'
import { darkAgesLine } from '../../render/opening'
import { cloudClock } from '../../render/relief/cloudClock'
import { wayClock } from '../../render/way/wayClock'
import { driftClock } from '../../render/relief/deckDrift'
import { type SceneState, farZoomOf, starLodAlpha } from '../../render/scene'
import type { GalaxyTracker } from '../../galaxies/tracker'
import { Camera } from '../../render/camera'
import type { HabitabilityCache, OverlayPrefs } from '../../render/planetOverlay'
import type { Presenter } from '../../render/present'
import type { SceneRenderer } from '../../render/scene'
import type { FateDirector } from '../../ui/fate'
import type { GalaxyLabels } from '../../ui/galaxyLabels'
import type { Milestones } from '../../ui/milestones'
import type { SelectionView } from '../../ui/selection'
import type { SystemLabels } from '../../ui/systemLabels'
import type { PlanetToasts, ToastPolicy, ToastSink } from '../../ui/toastPolicy'
import type { SimClient } from '../../worker/client'
import type { GalaxyWatch } from '../galaxies'
import type { Opening } from '../opening'
import type { CameraControl } from '../cameraControl'
import type { CloseUp } from '../closeUp'
import type { Input } from '../input'
import type { PaceControl } from '../paceControl'
import type { SelectionControl } from '../selectionControl'
import type { WorldLookup } from '../worldLookup'
import type { PageFlags } from '../pageFlags'
import type { TickContext } from '../tickContext'
import type { GalaxyFinder } from '../galaxyFinder'
import type { LateStory } from '../lateStory'
import { combineGrade } from '../../render/starlight'
import type { CivLayer } from '../civLayer'
import { civBands, civSceneOf } from '../civScene'
import type { CivPage } from '../civWiring'
import type { Markers } from '../markers'
import type { ImpactWiring } from '../impactWiring'
import { LABEL_BOX_PX } from '../../galaxies/labels'
import { reducedMotion } from '../../ui/motion'
import { ART_SCALE } from '../../config'
import { ARRIVING_TICKS } from '../arrival.constants'

const DRAW_SAMPLE_LIMIT = 600

export interface DrawPhaseDeps {
  canvas: HTMLCanvasElement
  client: SimClient
  camera: Camera
  scene: SceneRenderer
  presenter: Presenter
  cam: CameraControl
  selection: SelectionView
  toasts: ToastSink
  opening: Opening
  pace: Pick<PaceControl, 'rate'>
  input: Pick<Input, 'pointer'>
  fateDirector: FateDirector
  galaxies: GalaxyTracker
  galaxyWatch: GalaxyWatch
  galaxyLabels: GalaxyLabels
  systemLabels: SystemLabels
  habitability: HabitabilityCache
  overlayPrefs: OverlayPrefs
  milestones: Milestones
  toastPolicy: ToastPolicy
  planetToasts: PlanetToasts
  selector: SelectionControl
  lookup: WorldLookup
  markers: Markers
  closeUp: CloseUp
  flags: Pick<PageFlags, 'darkMatter'>
  finder: Pick<GalaxyFinder, 'refresh'>
  lateStory: LateStory
  civs: Pick<CivLayer, 'scene' | 'seen' | 'noteDrawn'>
  civPage: Pick<CivPage, 'view' | 'presence'>
  impacts: Pick<ImpactWiring, 'look'>
}

export class DrawPhase {
  readonly drawSamples: number[] = []
  private lastCameraSig = ''
  private readonly d: DrawPhaseDeps

  constructor(deps: DrawPhaseDeps) {
    this.d = deps
  }

  steer(c: TickContext): void {
    const { canvas, cam, selection, galaxyWatch, closeUp } = this.d
    const { at, frame, overSingularity } = c
    canvas.style.cursor = overSingularity ? 'pointer' : ''
    const was = this.poseKey()
    cam.stepFraming(at, frame === null ? null : frame.epoch, cam.glide.active || closeUp.glide.active || selection.following || (galaxyWatch.sel !== null && galaxyWatch.sel.following))
    this.adoptFraming(was)
  }

  private poseKey(): string {
    const { camera, cam } = this.d
    return cam.riding ? 'ride' : `${camera.x}|${camera.y}|${camera.zoom}`
  }

  /* The default framing follows the galaxies every tick as space expands. Its own motion is not the player's touch (H18): it moves the signature's pose along, so only a pose set by something else, such as input between ticks, differs from the last one and counts. */
  private adoptFraming(was: string): void {
    const now = this.poseKey()
    if (now !== was && this.lastCameraSig.startsWith(`${was}|`)) {
      this.lastCameraSig = `${now}${this.lastCameraSig.slice(was.length)}`
    }
  }

  compose(c: TickContext): void {
    const { camera, cam, selection, opening, fateDirector, galaxyWatch, habitability, overlayPrefs, milestones, flags, closeUp } = this.d
    const { at, realTime, frame, epoch, haloRows, view, systemTime, galaxiesImaged, selected, hover, labelStarId, overSingularity } = c
    const showDarkMatter = flags.darkMatter
    const still = reducedMotion()
    driftClock.step(systemTime, realTime, still)
    cloudClock.step(systemTime, realTime, still)
    wayClock.step(systemTime, realTime, still, this.d.pace.rate)
    opening.stage.step(frame, realTime, this.d.pace.rate)
    closeUp.beginFrame()
    const closeScene = frame !== null && closeUp.sceneSubject() !== null && (closeUp.deep || closeUp.glide.active || (cam.glide.active && camera.zoom > Z0)) ? closeUp.buildFocus(frame, view, systemTime, realTime, c.spin) : null
    const cosmicOn = epoch === 'cosmos'
    const cameraSig = `${this.poseKey()}|${selection.id}|${galaxyWatch.sel?.uid ?? ''}`
    if (cameraSig !== this.lastCameraSig) {
      this.lastCameraSig = cameraSig
      cam.touch(realTime)
    }
    const cosmicAge = frame ? frame.epochTime : 0
    const darkLine = cosmicOn ? darkAgesLine(cosmicAge, milestones.has('star')) : null
    const firstLightNow = cosmicOn ? opening.firstLightAt(realTime, view, frame?.period ?? 0, camera.x, camera.y) : null
    const state: SceneState = {
      epoch,
      close: closeScene ?? undefined,
      time: frame ? frame.epochTime : 0,
      realTime,
      showDarkMatter,
      halos: haloRows.length > 0 ? frame?.halos : undefined,
      simTime: frame?.time,
      paused: this.d.pace.rate === 0,
      systemTime,
      labelStarId,
      focusStarId: selection.id ?? undefined,
      selected,
      hover,
      ride: cam.rideMarker(view, systemTime) ?? undefined,
      planetMarks: habitability,
      planetHighlight: overlayPrefs.enabled,
      singularity: epoch === 'singularity' ? opening.stage.point(at, overSingularity, this.d.input.pointer, camera, c.elapsedMs / 1000, still) : undefined,
      galaxies: galaxiesImaged,
      opening: cosmicOn ? opening.stage.scene(camera, still) : undefined,
      firstLight: firstLightNow ?? undefined,
      darkAges: cosmicOn && !milestones.has('star'),
      redshift: cosmicOn && frame ? frame.hubble * frame.scale : undefined,
      borderFade: cosmicOn ? fateDirector.borderFade(cosmicAge, at) : undefined,
      streaks: opening.finale.streakLook(frame),
      twinkle: opening.finale.twinkle(realTime),
      civ: civSceneOf(this.d.civs, c, camera, { view: this.d.civPage.view, still, lookup: this.d.lookup, rigAt: closeUp.worlds.peek }),
      impacts: this.d.impacts.look.set,
      worldRig: closeUp.worlds.rig,
      loneRig: closeUp.worlds.lone,
      ghz: c.index < 0 && c.trackedGalaxy !== undefined && galaxyWatch.sel !== null && c.galaxyNow !== null ? galaxyWatch.ghzRing(c.trackedGalaxy.uid, c.galaxyNow, frame?.period ?? 0) : undefined,
    }
    if (this.d.civs.seen) {
      milestones.notify('civ', at)
    }
    c.closeScene = closeScene
    c.cosmicOn = cosmicOn
    c.darkLine = darkLine
    c.sceneState = state
  }

  mark(c: TickContext): void {
    const { cam, selection, selector } = this.d
    const { frame, view, systemTime } = c
    cam.mark(view, systemTime, selection.followsBody && frame ? selector.bodyOfSelection() : null)
  }

  draw(c: TickContext): void {
    const { camera, scene, closeUp, opening } = this.d
    const { view, closeScene } = c
    const state = c.sceneState
    const drawBegin = import.meta.env.DEV ? performance.now() : 0
    opening.finale.noteStreaks(scene.draw(view, camera, state))
    this.d.markers.plates = scene.plates
    this.d.markers.hidden = scene.hidden
    if (state.civ !== undefined) {
      this.d.civs.noteDrawn(scene.civMs)
    }
    closeUp.noteShown(closeScene)
    closeUp.city?.draw(c.at)
    closeUp.city?.warm()
    if (import.meta.env.DEV) {
      this.drawSamples.push(performance.now() - drawBegin)
      if (this.drawSamples.length > DRAW_SAMPLE_LIMIT) {
        this.drawSamples.shift()
      }
    }
  }

  labels(c: TickContext): void {
    const { client, camera, scene, toasts, galaxies, galaxyWatch, galaxyLabels, systemLabels, toastPolicy, planetToasts, finder } = this.d
    const { at, galaxiesImaged, frame } = c
    finder.refresh(at, frame)
    const farGlows = starLodAlpha(camera.zoom, farZoomOf(galaxies.list)) < 1
    const panels = galaxyWatch.avoid(at)
    const laid = layoutGalaxyLabels(galaxiesImaged, camera, galaxyWatch.labelList, scene.borders, galaxyWatch.sel?.uid ?? null, panels, farGlows)
    galaxyLabels.update(laid, galaxyWatch.sel?.uid ?? null)
    const bands = civBands(camera, galaxiesImaged)
    const boxes = [...panels, ...laid.map((l) => ({ x: l.x - LABEL_BOX_PX.w / 2, y: l.y - LABEL_BOX_PX.h / 2, w: LABEL_BOX_PX.w, h: LABEL_BOX_PX.h }))]
    const strip = this.d.civPage.presence.shareStrip(c.realTime, laid, galaxiesImaged, galaxyWatch.sel?.uid ?? null, galaxyLabels.hovered)
    if (strip !== null) {
      boxes.push(strip)
    }
    /* The rail, the banners and the system names are not part of an arriving universe's first tick. */
    if (c.arriving < ARRIVING_TICKS) {
      systemLabels.update(this.d.civPage.presence.labels(frame, c.realTime, { ...bands, surface: this.d.closeUp.city?.depth ?? 0 }, boxes, camera.viewW * ART_SCALE, camera.freeH * ART_SCALE, scene.tags))
    }
    toasts.push(planetToasts.observe(scene.systemVisibility, client.latest?.time ?? 0))
    if (client.latest) {
      toasts.push(toastPolicy.onPairs(client.latest))
    }
  }

  present(): void {
    const { scene, presenter, opening, lateStory } = this.d
    presenter.present(scene.fb, scene.bloom, scene.activeClouds(), combineGrade(opening.finale.look(), lateStory.tint()), scene.gas)
  }
}
