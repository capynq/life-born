import { lostBodyExit } from '../../render/closeup'
import { indexOfId } from '../../ui/selection'
import type { FrameData } from '../../worker/protocol'
import type { LoopDeps } from '../loopDeps'
import type { LoopState } from '../loopState'
import { bodyKey, focusKeyOf } from '../focus'
import type { TickContext } from '../tickContext'

type CameraPhaseDeps = Pick<LoopDeps, 'camera' | 'glide' | 'followCentre' | 'followMemory' | 'selection' | 'focusAt' | 'flyGoal' | 'flyAnchor' | 'flyEnv' | 'cancelMotion' | 'startFlight' | 'arrive' | 'resolveFocus' | 'followedFocus' | 'diveZoomOf' | 'offScreenAt' | 'selector' | 'lookup' | 'closeUp'>

export class CameraPhase {
  private lockWas = false
  private readonly d: CameraPhaseDeps
  private readonly ls: LoopState

  constructor(deps: CameraPhaseDeps, ls: LoopState) {
    this.d = deps
    this.ls = ls
  }

  syncZoom(): void {
    const { closeUp } = this.d
    closeUp.syncMaxZoom()
  }

  step(c: TickContext, frame: FrameData): void {
    const { camera, glide, followCentre, followMemory, selection, flyGoal, flyAnchor, flyEnv, cancelMotion, startFlight, arrive, resolveFocus, followedFocus, diveZoomOf, offScreenAt, selector, closeUp } = this.d
    const ls = this.ls
    const { at, view, systemTime } = c
    let index = c.index
    const lockNow = closeUp.inLock()
    if (!closeUp.glide.active && !glide.active && lostBodyExit(this.lockWas, lockNow, camera.zoom)) {
      const target = followedFocus()
      if (target !== null && resolveFocus(target, view, systemTime, flyGoal) && offScreenAt(flyGoal.x, flyGoal.y)) {
        followMemory.set(focusKeyOf(target))
        startFlight({ from: ls.attached, to: target, zoom: diveZoomOf(target), arrive: 'follow', swap: null })
      } else {
        closeUp.startClose(null, camera.systemViewZoom(), 'system')
      }
    }
    this.lockWas = lockNow
    closeUp.settle(lockNow, closeUp.glide.active || glide.active)
    if (closeUp.glide.active) {
      if (closeUp.goal !== null) {
        followCentre.adopt(bodyKey(closeUp.goal))
      } else {
        followCentre.release()
      }
      const goalAt = closeUp.glideGoal(view, systemTime)
      const pose = closeUp.glide.step(at, goalAt.x, goalAt.y, camera)
      if (pose) {
        camera.x = pose.x
        camera.y = pose.y
        camera.zoom = pose.zoom
      }
      ls.attached = closeUp.goal === null ? null : { kind: 'body', body: closeUp.goal }
    } else if (glide.active && ls.job !== null) {
      const flying = ls.job
      if (!resolveFocus(flying.to, view, systemTime, flyGoal)) {
        cancelMotion()
      } else {
        const anchored = flying.from !== null && resolveFocus(flying.from, view, systemTime, flyAnchor)
        const pose = glide.step(at, { x: flyGoal.x, y: flyGoal.y, zoom: flying.zoom }, flyEnv(), anchored ? flyAnchor : null)
        if (pose) {
          camera.x = pose.x
          camera.y = pose.y
          camera.zoom = Math.max(camera.minZoom, pose.zoom)
        }
        if (flying.swap !== null && glide.active && glide.pastWidest) {
          selector.applyBody(flying.swap)
          flying.swap = null
        }
        if (!glide.active) {
          arrive(flying)
        }
        index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
      }
    } else if (glide.active) {
      glide.cancel()
    }
    camera.holdPeriodFloor()
    c.index = index
  }
}
