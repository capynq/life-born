import { imagedGalaxies } from '../../render/period'
import type { BodyView } from '../../render/view'
import { EMPTY_VIEW } from '../frameIntake'
import type { GalaxyTracker } from '../../galaxies/tracker'
import { ART_SCALE } from '../../config'
import { Camera, systemViewAlpha } from '../../render/camera'
import type { SceneRenderer } from '../../render/scene'
import type { GalaxyLabels } from '../../ui/galaxyLabels'
import type { SelectionView } from '../../ui/selection'
import type { FrameIntake } from '../frameIntake'
import type { GalaxyWatch } from '../galaxies'
import type { CameraControl } from '../cameraControl'
import type { CloseUp } from '../closeUp'
import type { PageFlags } from '../pageFlags'
import { reducedMotion } from '../../ui/motion'
import { VisualClock } from '../visualClock'
import { GalaxyReader } from '../galaxyReader'
import type { Naming } from '../naming'
import { RareReader } from '../rareReader'
import type { ImpactSlow } from '../impactSlow'
import type { TickContext } from '../tickContext'
import type { ViewRoom } from '../viewRoom'
import { stepStarTime } from '../../render/starTime'

export interface ViewPhaseDeps {
  intake: FrameIntake
  camera: Camera
  scene: SceneRenderer
  cam: CameraControl
  closeUp: CloseUp
  selection: SelectionView
  galaxies: GalaxyTracker
  galaxyWatch: GalaxyWatch
  galaxyLabels: GalaxyLabels
  flags: Pick<PageFlags, 'selectGas'>
  impacts: { slow: Pick<ImpactSlow, 'takeCut'> }
  room: Pick<ViewRoom, 'step'>
  params: { seed: number }
  naming: Pick<Naming, 'flung'>
}

/* Inside a system nothing of a galaxy is on screen (its body goes with systemViewAlpha), so its outline and its reading are brought up to date only this often. */
export const UNSEEN_GALAXY_MS = 250

export class ViewPhase {
  private readonly d: ViewPhaseDeps
  private readonly visual = new VisualClock()
  private rare: RareReader | null = null
  private reader: GalaxyReader | null = null
  private galaxiesAt = Number.NEGATIVE_INFINITY

  constructor(deps: ViewPhaseDeps) {
    this.d = deps
  }

  build(c: TickContext): void {
    const { intake, camera, cam, closeUp, selection, galaxyWatch, flags } = this.d
    const { at, frame } = c
    c.view = EMPTY_VIEW
    this.d.room.step(at)
    let view: BodyView = EMPTY_VIEW
    let systemTime = 0
    let renderAlpha = 1
    if (frame) {
      if (frame.period > 0 && !cam.glide.active && !closeUp.glide.active && !cam.riding && !selection.following && (galaxyWatch.sel === null || !galaxyWatch.sel.following)) {
        camera.wrapToBox(frame.originX, frame.originY, frame.period)
      }
      camera.setPeriod(frame.period)
      camera.holdPeriodFloor()
      const rendered = intake.render(frame, at, camera.x, camera.y)
      view = rendered.view
      if (this.d.impacts.slow.takeCut()) {
        this.visual.cut(at)
      }
      systemTime = this.visual.step(frame, rendered.epochTime, at, reducedMotion())
      renderAlpha = rendered.alpha
      c.worldYears = this.visual.years
      c.view = view
      c.systemTime = systemTime
      c.renderAlpha = renderAlpha
      const chosen = selection.id ?? -1
      intake.pairs.step(rendered.view, camera, { seed: this.d.params.seed, t: systemTime, wall: c.elapsedMs / 1000, still: reducedMotion(), chosen })
      intake.noteDrawn(view, frame, at, systemTime, flags.selectGas)
      cam.carry(view, systemTime, frame.period)
    }
    /* Ahead of the card, which reads the stars' clock before the scene is drawn. */
    stepStarTime(systemTime, c.realTime)
    c.view = view
    c.systemTime = systemTime
    c.spin = this.visual.spin
    c.renderAlpha = renderAlpha
  }

  settle(c: TickContext): void {
    const { camera, scene, galaxies, galaxyWatch, galaxyLabels } = this.d
    const { at, frame, view } = c
    if (frame) {
      this.rare ??= new RareReader({ seed: this.d.params.seed, flung: (id) => this.d.naming.flung(id), galaxies: () => galaxies.list })
      this.rare.step(frame, c.realTime)
    }
    const galaxiesImaged = imagedGalaxies(galaxies.list, camera.x, camera.y, frame ? frame.period : 0)
    if (frame && systemViewAlpha(camera.zoom * ART_SCALE) >= 1 && at - this.galaxiesAt < UNSEEN_GALAXY_MS) {
      scene.forms.hold()
      scene.borders.hold(view, frame.period)
    } else {
      this.galaxiesAt = at
      if (frame) {
        this.reader ??= new GalaxyReader(scene.forms, this.d.params.seed)
        this.reader.step(frame, galaxiesImaged, c.haloRows, c.systemTime, c.realTime, reducedMotion())
      }
      scene.borders.update(view, galaxiesImaged, galaxies.linkWorld, at, galaxyWatch.sel?.uid ?? galaxyLabels.hovered, frame ? frame.period : 0)
    }
    c.galaxiesImaged = galaxiesImaged
  }

  /* A step of its own: whatever else fails, a camera zoomed away from what it follows lets go. */
  release(): void {
    const { cam, selection, galaxyWatch, closeUp } = this.d
    const galaxyFollowing = galaxyWatch.sel !== null && galaxyWatch.sel.following
    cam.releaseFollow(selection.following, galaxyFollowing, closeUp.glide.active)
  }
}
