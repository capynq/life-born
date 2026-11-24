import type { CameraControl } from './cameraControl'
import type { SelectionControl } from './selectionControl'

/* Esc at the system stop or deeper. With a view remembered from before the dive, the way back to it; with none, the home view. Either way follow stops and the selection and its card stay, so the next Esc is the one that deselects. */
export function stepOutOfSystem(cam: Pick<CameraControl, 'back' | 'stepOut' | 'frameHome'>, selector: Pick<SelectionControl, 'stopFollowing'>): void {
  if (cam.back.pose !== null) {
    cam.stepOut()
    return
  }
  selector.stopFollowing('step-out')
  cam.frameHome()
}
