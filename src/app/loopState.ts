
/* Camera, selection and close-up state that both the page controllers and the frame loop read and write. It is shared by reference, so a write in one is seen by the other at once; the camera and selection split will dissolve it into their controllers. */
export interface LoopState {
  bangAt: number | null
  pointer: { x: number; y: number } | null
}

export function createLoopState(): LoopState {
  return {
    bangAt: null,
    pointer: null,
  }
}
