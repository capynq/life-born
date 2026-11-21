import { lostBodyExit, settledTurn } from '../../render/closeup'
import { indexOfId } from '../../ui/selection'
import type { FrameData } from '../../worker/protocol'
import type { LoopDeps } from '../loopDeps'
import type { LoopState } from '../loopState'
import { bodyKey, focusKeyOf } from '../focus'
import type { TickContext } from '../tickContext'

type CameraPhaseDeps = Pick<LoopDeps, 'camera' | 'glide' | 'closeGlide' | 'followCentre' | 'followMemory' | 'selection' | 'closeFixed' | 'focusAt' | 'flyGoal' | 'flyAnchor' | 'flyEnv' | 'inCloseLock' | 'syncMaxZoom' | 'cancelMotion' | 'startFlight' | 'startClose' | 'arrive' | 'resolveFocus' | 'followedFocus' | 'diveZoomOf' | 'offScreenAt' | 'selector' | 'lookup'>

export class CameraPhase {
  private lockWas = false
  private readonly d: CameraPhaseDeps
  private readonly ls: LoopState

  constructor(deps: CameraPhaseDeps, ls: LoopState) {
    this.d = deps
    this.ls = ls
  }

  syncZoom(): void {
    const { syncMaxZoom } = this.d
    syncMaxZoom()
  }

  step(c: TickContext, frame: FrameData): void {
    const { camera, glide, closeGlide, followCentre, followMemory, selection, closeFixed, focusAt, flyGoal, flyAnchor, flyEnv, inCloseLock, cancelMotion, startFlight, startClose, arrive, resolveFocus, followedFocus, diveZoomOf, offScreenAt, selector, lookup } = this.d
    const ls = this.ls
    const { at, view, systemTime } = c
    let index = c.index
    const lockNow = inCloseLock()
    if (!closeGlide.active && !glide.active && lostBodyExit(this.lockWas, lockNow, camera.zoom)) {
      const target = followedFocus()
      if (target !== null && resolveFocus(target, view, systemTime, flyGoal) && offScreenAt(flyGoal.x, flyGoal.y)) {
        followMemory.set(focusKeyOf(target))
        startFlight({ from: ls.attached, to: target, zoom: diveZoomOf(target), arrive: 'follow', swap: null })
      } else {
        startClose(null, camera.systemViewZoom(), 'system')
      }
    }
    this.lockWas = lockNow
    ls.closeTurn = settledTurn(ls.closeTurn, lockNow, closeGlide.active || glide.active)
    if (closeGlide.active) {
      if (ls.closeGoal !== null) {
        followCentre.adopt(bodyKey(ls.closeGoal))
      } else {
        followCentre.release()
      }
      const goalAt = ls.closeGoal !== null && lookup.focusWorld(ls.closeGoal, view, systemTime, focusAt) ? focusAt : closeFixed
      const pose = closeGlide.step(at, goalAt.x, goalAt.y, camera)
      if (pose) {
        camera.x = pose.x
        camera.y = pose.y
        camera.zoom = pose.zoom
      }
      ls.attached = ls.closeGoal === null ? null : { kind: 'body', body: ls.closeGoal }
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
