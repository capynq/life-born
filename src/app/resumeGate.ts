import type { FrameData } from '../worker/protocol'
import { RESUME_GATE } from './resumeGate.constants'

export interface ResumeGateDeps {
  latest(): FrameData | null
  read(): FrameData | null
  now(): number
}

/* A saved universe comes back with its clock at the saved pick, but the hold for the civilisation the saved selection looks at (CivHold) can only decide once the page has put the selection back and read the first frame. In between the worker would run its first steps at the pick, and one step at a fast clock spans tens of kyr: a people in its fast ages would be carried through its leap. So a resume that saved a selection keeps the worker at rest (PaceControl sends speed 0) until the hold has decided: at once when nothing is held, else once the worker's ease has brought the pace scale to the held one, so the world clock never runs ahead of the hold. It opens for good, and a save with no saved selection never closes it. */
export class ResumeGate {
  private open: boolean
  private since = -1
  private d: ResumeGateDeps | null = null

  constructor(armed: boolean) {
    this.open = !armed
  }

  attach(deps: ResumeGateDeps): void {
    this.d = deps
  }

  get isOpen(): boolean {
    return this.open
  }

  /* True while the worker must stay at rest. `held` is whether a hold is in force below the pick; `scale` the pace scale PaceControl is about to command. */
  closed(held: boolean, scale: number): boolean {
    const d = this.d
    if (this.open) {
      return false
    }
    if (d === null || d.read() === null) {
      return true
    }
    const now = d.now()
    if (this.since < 0) {
      this.since = now
    }
    const frame = d.latest()
    const eased = frame !== null && Math.abs(Math.log(frame.paceScale / scale)) < RESUME_GATE.scaleTolerance
    if (!held || eased || now - this.since >= RESUME_GATE.maxMs) {
      this.open = true
    }
    return !this.open
  }
}
