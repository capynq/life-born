import type { Camera } from '../render/camera'
import { Z0, type CloseBody, type CloseGlide } from '../render/closeup'
import type { ViewGlide } from '../render/flight'
import type { FlightJob } from './focus'
import { starBody } from './selectionControl'

export interface FlightWheelPorts {
  camera: Pick<Camera, 'minZoom'>
  cam: { readonly job: FlightJob | null; readonly glide: Pick<ViewGlide, 'active' | 'scaleBy'> }
  closeUp: { readonly glide: Pick<CloseGlide, 'active' | 'scaleBy' | 'baseZoom'>; subject(): CloseBody | null; readonly targets: { maxOf(b: CloseBody): number } }
}

/* The deepest zoom a flight to this focus may end at once the wheel has scaled it: the target's own close-up cap, Z0 for a galaxy or a place. */
function capOf(p: FlightWheelPorts, job: FlightJob): number {
  const to = job.to
  if (to.kind === 'body') {
    return p.closeUp.targets.maxOf(to.body)
  }
  if (to.kind === 'star') {
    return p.closeUp.targets.maxOf(starBody(to.id, to.sun ?? to.lead))
  }
  return Math.max(Z0, job.zoom)
}

/* A wheel turned while the camera flies or glides (LB-126) goes into the motion instead of cancelling it: the flight keeps its target and its path, and the zoom of the rest of it, the arrival too, is scaled by the wheel about the target, so the target never leaves the path that brings it to the centre and nothing re-centres afterwards. Cancelling instead left the camera on no body (a dive turns the follow on only on arrival) or let the follow pull the body back to the centre over seconds. Returns whether the wheel was taken. */
export function wheelIntoFlight(p: FlightWheelPorts, factor: number): boolean {
  const job = p.cam.job
  if (job !== null && p.cam.glide.active) {
    const end = Math.max(job.zoom, 1e-12)
    p.cam.glide.scaleBy(factor, p.camera.minZoom / end, Math.max(capOf(p, job), end) / end)
    return true
  }
  const close = p.closeUp.glide
  if (close.active) {
    const subject = p.closeUp.subject()
    const end = Math.max(close.baseZoom, 1e-12)
    const cap = subject === null ? Z0 : p.closeUp.targets.maxOf(subject)
    close.scaleBy(factor, p.camera.minZoom / end, Math.max(cap, end) / end)
    return true
  }
  return false
}
