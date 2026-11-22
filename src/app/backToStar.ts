import type { Selection } from '../ui/selection'
import type { CameraControl } from './cameraControl'
import type { SelectionControl } from './selectionControl'

/* The card's back link and the breadcrumb's star crumb: select the host star and follow it, from wherever the planet or moon was reached. */
export function backToStar(selection: Pick<Selection, 'id' | 'following' | 'toggleFollow'>, selector: Pick<SelectionControl, 'selectStar'>, cam: Pick<CameraControl, 'job' | 'cancelMotion'>): void {
  const id = selection.id
  if (id === null) {
    return
  }
  if (cam.job !== null) {
    cam.cancelMotion()
  }
  selector.selectStar(id)
  if (!selection.following) {
    selection.toggleFollow()
  }
}
