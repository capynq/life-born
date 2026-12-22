import { wireOf } from '../speedLadder'
import { resumeSpeed } from '../ui/speed'
import type { FrameData } from '../worker/protocol'
import { RESUME_GATE } from './resumeGate.constants'

export interface ResumeGateDeps {
  latest(): FrameData | null
  read(): FrameData | null
  now(): number
}

/* The resumes that close the gate: a saved selection (it may bring a hold), a save that comes back paused, and a pick below the cosmic rungs (the worker starts at pace scale 1). A running pick at scale 1 with no selection has nothing to wait for. */
export function resumeNeedsGate(view: { speed: number; selectedBody: number | null }): boolean {
  const rate = resumeSpeed(view.speed)
  return view.selectedBody !== null || rate === 0 || wireOf(rate).scale < 1
}

/* A saved universe comes back with its clock at the saved pick, but the worker starts at pace scale 1, and the hold for the civilisation the saved selection looks at (CivHold) can only decide once the page has put the selection back and read the first frame. One step at a fast clock spans tens of kyr: a slow pick or a held people would be carried far past their moment. So such a resume keeps the worker at rest (PaceControl sends speed 0) until a frame shows that it has the pace scale about to be commanded (or a slower one), or until the longest wait. It opens for good. */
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

  /* True while the worker must stay at rest. `scale` is the pace scale PaceControl is about to command, or null while it cannot know it yet. */
  closed(scale: number | null): boolean {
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
    const reached = scale !== null && frame !== null && frame.paceScale <= scale * (1 + RESUME_GATE.scaleTolerance)
    if (reached || now - this.since >= RESUME_GATE.maxMs) {
      this.open = true
    }
    return !this.open
  }
}
