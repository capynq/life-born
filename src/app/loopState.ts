import { FLIGHT_MIN_MS } from '../render/camera'
import type { CloseBody } from '../render/closeup'
import type { CloseScene } from '../render/closeScene'
import type { FlightJob, Focus, FollowProbe } from './focus'

/* Camera, selection and close-up state that both the page controllers and the frame loop read and write. It is shared by reference, so a write in one is seen by the other at once; the camera and selection split will dissolve it into their controllers. */
export interface LoopState {
  bangAt: number | null
  closeBody: CloseBody | null
  closeGoal: CloseBody | null
  closeTurn: number
  attached: Focus | null
  followSpanMs: number
  transferUntil: number
  focusScreen: { x: number; y: number } | null
  lastTouchAt: number
  probe: FollowProbe | null
  shownClose: CloseScene | null
  pointer: { x: number; y: number } | null
  job: FlightJob | null
}

export function createLoopState(): LoopState {
  return {
    bangAt: null,
    closeBody: null,
    closeGoal: null,
    closeTurn: 0,
    attached: null,
    followSpanMs: FLIGHT_MIN_MS,
    transferUntil: 0,
    focusScreen: null,
    lastTouchAt: -Infinity,
    probe: null,
    shownClose: null,
    pointer: null,
    job: null,
  }
}
