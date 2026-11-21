import { imagedGalaxies } from '../../render/period'
import type { BodyView } from '../../render/view'
import { EMPTY_VIEW } from '../frameIntake'
import type { LoopDeps } from '../loopDeps'
import type { TickContext } from '../tickContext'

type ViewPhaseDeps = Pick<LoopDeps, 'intake' | 'camera' | 'scene' | 'cam' | 'closeUp' | 'selection' | 'galaxies' | 'galaxyWatch' | 'galaxyLabels' | 'selectGas'>

export class ViewPhase {
  private readonly d: ViewPhaseDeps

  constructor(deps: ViewPhaseDeps) {
    this.d = deps
  }

  build(c: TickContext): void {
    const { intake, camera, cam, closeUp, selection, galaxyWatch, selectGas } = this.d
    const { at, frame } = c
    let view: BodyView = EMPTY_VIEW
    let systemTime = 0
    let renderAlpha = 1
    if (frame) {
      if (frame.period > 0 && !cam.glide.active && !closeUp.glide.active && !selection.following && (galaxyWatch.sel === null || !galaxyWatch.sel.following)) {
        camera.wrapToBox(frame.originX, frame.originY, frame.period)
      }
      camera.setPeriod(frame.period)
      camera.holdPeriodFloor()
      const rendered = intake.render(frame, at, camera.x, camera.y)
      view = rendered.view
      systemTime = rendered.epochTime
      renderAlpha = rendered.alpha
      intake.noteDrawn(view, frame, at, systemTime, selectGas())
      cam.carry(view, systemTime, frame.period)
    }
    c.view = view
    c.systemTime = systemTime
    c.renderAlpha = renderAlpha
  }

  settle(c: TickContext): void {
    const { intake, camera, scene, cam, closeUp, selection, galaxies, galaxyWatch, galaxyLabels } = this.d
    const { at, frame, view } = c
    const galaxiesImaged = imagedGalaxies(galaxies.list, camera.x, camera.y, frame ? frame.period : 0)
    intake.rendered = view
    scene.borders.update(view, galaxiesImaged, galaxies.linkWorld, at, galaxyWatch.sel?.uid ?? galaxyLabels.hovered, frame ? frame.period : 0)
    const galaxyFollowing = galaxyWatch.sel !== null && galaxyWatch.sel.following
    cam.releaseFollow(selection.following, galaxyFollowing, closeUp.glide.active)
    c.galaxiesImaged = galaxiesImaged
  }
}
