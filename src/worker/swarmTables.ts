import type { FrameData } from './protocol'

const EMPTY = new Float64Array(0)

/* The page's copy of the swarm table (W5, features/civs/swarmFrame.ts): a frame carries it only when it was rebuilt, so the last one taken is kept, copied out of the frame because the frame's buffers go back to the worker on recycle. A new stamp with an empty table means no light holds a swarm now. */
export class SwarmTablesStore {
  rows: Float64Array = EMPTY
  stamp = 0

  take(frame: FrameData): void {
    if (frame.civSwarmStamp !== this.stamp || frame.civSwarms.length > 0) {
      this.stamp = frame.civSwarmStamp
      this.rows = frame.civSwarms.slice()
    }
  }
}
