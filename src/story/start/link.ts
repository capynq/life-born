import type { FrameData } from '../../worker/protocol'
import type { SimClient } from '../../worker/client'
import type { SimEvent } from '../../engine/events'
import { Matter } from '../sky/matter'
import { Tempo } from './tempo'

/* Story's one line to the simulation: the newest frame, and the universe's bodies as long as one watches them. */
export class Link {
  readonly matter = new Matter()
  readonly tempo: Tempo
  /* Whether the picture follows the universe; near a star it stands still. */
  watching = true
  /* Told what happened in the universe. */
  heard: ((event: SimEvent) => void) | null = null
  private fresh = false
  private taken = -1
  private takenS = -Infinity
  /* So long at least from one look at the bodies to the next, in seconds: the picture glides between them. */
  everyS = 0
  private nowS = 0

  constructor(readonly client: SimClient, readonly seed: number) {
    this.tempo = new Tempo(client)
    client.onFrame = () => {
      this.fresh = true
    }
  }

  /* The newest frame, whole until the next one comes: copy what is kept. */
  get frame(): FrameData | null {
    return this.client.latest
  }

  /* The universe's age in the game's own seconds, or -1 before the Big Bang. */
  get age(): number {
    const { frame } = this
    return frame === null || frame.epoch !== 'cosmos' ? -1 : frame.epochTime
  }

  /* The bodies as the newest frame has them, though nobody watches: for one look round. */
  look(): void {
    const { frame } = this
    if (frame !== null && this.age >= 0 && frame.time !== this.taken) {
      this.taken = frame.time
      this.matter.take(frame, this.nowS)
      this.matter.step(this.watching ? this.nowS : Infinity)
    }
  }

  /* Once a frame of the page. Nothing here reads the feed, so it is only kept from growing. A universe that holds still sends the same moment again, which would stop the glide. */
  step(dt: number): void {
    this.nowS += dt
    for (const event of this.client.drainEvents()) {
      this.heard?.(event)
    }
    this.client.drainFeed()
    const { frame } = this
    if (this.nowS - this.takenS < this.everyS) {
      this.matter.step(this.nowS)
      return
    }
    if (this.fresh && this.watching && frame !== null && this.age >= 0 && frame.time !== this.taken) {
      this.taken = frame.time
      this.takenS = this.nowS
      this.matter.take(frame, this.nowS)
    }
    this.fresh = false
    this.matter.step(this.watching ? this.nowS : Infinity)
  }
}
