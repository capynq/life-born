import type { SelectionView } from '../ui/selection'
import type { CameraControl } from './cameraControl'
import type { SelectionControl } from './selectionControl'

/* The card's back link and the breadcrumb's star crumb: select the host star and follow it, from wherever the planet or moon was reached. */
export function backToStar(selection: Pick<SelectionView, 'id'>, selector: Pick<SelectionControl, 'selectStar' | 'followStar'>, cam: Pick<CameraControl, 'job' | 'cancelMotion'>): void {
  const id = selection.id
  if (id === null) {
    return
  }
  if (cam.job !== null) {
    cam.cancelMotion()
  }
  selector.selectStar(id)
  selector.followStar()
}
