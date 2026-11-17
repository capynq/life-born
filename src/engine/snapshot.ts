import type { StampedCommand } from './commands'
import type { BodiesState } from '../sim/bodies'

export interface Snapshot {
  version: 1
  seed: number
  rngState: number
  time: number
  epochElapsed?: number
  steps: number
  physicsEnabled: boolean
  accelDirty: boolean
  bodies: BodiesState
  components: Record<string, [number, unknown][]>
  scheduler: Record<string, number>
  featureState: Record<string, unknown>
  commandLog: StampedCommand[]
  pending: StampedCommand[]
}

export class SnapshotRing {
  private readonly items: Snapshot[] = []

  constructor(private readonly capacity: number) {}

  push(s: Snapshot): void {
    this.items.push(s)
    while (this.items.length > this.capacity) {
      this.items.shift()
    }
  }

  latestAtOrBefore(time: number): Snapshot | undefined {
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].time <= time) {
        return this.items[i]
      }
    }
    return undefined
  }

  all(): Snapshot[] {
    return [...this.items]
  }
}
