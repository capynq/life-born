import { lostBodyExit } from '../../render/closeup'
import { indexOfId } from '../../ui/selection'
import type { FrameData } from '../../worker/protocol'
import { Camera } from '../../render/camera'
import { LongFrame } from '../../render/longFrame'
import type { SelectionView } from '../../ui/selection'
import type { CameraControl } from '../cameraControl'
import type { CloseUp } from '../closeUp'
import type { TickContext } from '../tickContext'

export interface CameraPhaseDeps {
  camera: Camera
  cam: CameraControl
  selection: SelectionView
  closeUp: CloseUp
}

export class CameraPhase {
  private lockWas = false
  private readonly long = new LongFrame()
  private readonly d: CameraPhaseDeps

  constructor(deps: CameraPhaseDeps) {
    this.d = deps
  }

  syncZoom(): void {
    this.d.closeUp.syncMaxZoom()
  }

  step(c: TickContext, frame: FrameData): void {
    const { camera, cam, selection, closeUp } = this.d
    const { at, view, systemTime } = c
    let index = c.index
    const lockNow = closeUp.inLock()
    if (!closeUp.glide.active && !cam.glide.active && lostBodyExit(this.lockWas, lockNow, camera.zoom) && (selection.following || !closeUp.atSystemStop())) {
      if (!cam.exitLostBody(view, systemTime)) {
        closeUp.startClose(null, camera.systemViewZoom(), 'system')
      }
    }
    this.lockWas = lockNow
    const over = this.long.excess(c.elapsedMs)
    if (over > 0) {
      closeUp.glide.delay(over, at)
      cam.glide.delay(over, at)
    }
    closeUp.settle(lockNow, closeUp.glide.active || cam.glide.active)
    if (closeUp.glide.active) {
      cam.rideClose(closeUp.goal)
      const goalAt = closeUp.glideGoal(view, systemTime)
      const pose = closeUp.glide.step(at, goalAt.x, goalAt.y, camera)
      if (pose) {
        camera.place(pose.x, pose.y, pose.zoom)
      }
      cam.attachClose(closeUp.goal)
    } else if (cam.glide.active && cam.job !== null) {
      if (cam.stepJob(at, view, systemTime)) {
        index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
      }
    } else if (cam.glide.active) {
      cam.glide.cancel()
    } else {
      cam.stepRide(at, view, systemTime)
    }
    camera.holdPeriodFloor()
    c.index = index
  }
}
