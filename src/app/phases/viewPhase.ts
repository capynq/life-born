import type { Point2 } from '../../render/camera'
import { imagedGalaxies } from '../../render/period'
import type { BodyView } from '../../render/view'
import { EMPTY_VIEW } from '../frameIntake'
import type { LoopDeps } from '../loopDeps'
import type { LoopState } from '../loopState'
import type { TickContext } from '../tickContext'

type ViewPhaseDeps = Pick<LoopDeps, 'intake' | 'camera' | 'scene' | 'glide' | 'closeGlide' | 'followCentre' | 'followMemory' | 'attachCarry' | 'selection' | 'galaxies' | 'galaxyWatch' | 'galaxyLabels' | 'selectGas' | 'attachedKey' | 'resolveFocus'>

export class ViewPhase {
  private readonly carryAt: Point2 = { x: 0, y: 0 }
  private readonly d: ViewPhaseDeps
  private readonly ls: LoopState

  constructor(deps: ViewPhaseDeps, ls: LoopState) {
    this.d = deps
    this.ls = ls
  }

  build(c: TickContext): void {
    const { intake, camera, glide, closeGlide, attachCarry, selection, galaxyWatch, selectGas, attachedKey, resolveFocus } = this.d
    const ls = this.ls
    const { at, frame } = c
    let view: BodyView = EMPTY_VIEW
    let systemTime = 0
    let renderAlpha = 1
    if (frame) {
      if (frame.period > 0 && !glide.active && !closeGlide.active && !selection.following && (galaxyWatch.sel === null || !galaxyWatch.sel.following)) {
        camera.wrapToBox(frame.originX, frame.originY, frame.period)
      }
      camera.setPeriod(frame.period)
      camera.holdPeriodFloor()
      const rendered = intake.render(frame, at, camera.x, camera.y)
      view = rendered.view
      systemTime = rendered.epochTime
      renderAlpha = rendered.alpha
      intake.noteDrawn(view, frame, at, systemTime, selectGas())
      attachCarry.carry(camera, attachedKey(), ls.attached !== null && resolveFocus(ls.attached, view, systemTime, this.carryAt) ? this.carryAt : null, frame.period)
    }
    c.view = view
    c.systemTime = systemTime
    c.renderAlpha = renderAlpha
  }

  settle(c: TickContext): void {
    const { intake, camera, scene, glide, closeGlide, followCentre, followMemory, selection, galaxies, galaxyWatch, galaxyLabels } = this.d
    const ls = this.ls
    const { at, frame, view } = c
    const galaxiesImaged = imagedGalaxies(galaxies.list, camera.x, camera.y, frame ? frame.period : 0)
    intake.rendered = view
    scene.borders.update(view, galaxiesImaged, galaxies.linkWorld, at, galaxyWatch.sel?.uid ?? galaxyLabels.hovered, frame ? frame.period : 0)
    const galaxyFollowing = galaxyWatch.sel !== null && galaxyWatch.sel.following
    if ((!selection.following && !galaxyFollowing) || glide.active) {
      followCentre.release()
    }
    if (!selection.following && !galaxyFollowing && !glide.active && !closeGlide.active) {
      ls.attached = null
      followMemory.forget()
    }
    c.galaxiesImaged = galaxiesImaged
  }
}
