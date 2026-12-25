import type { Ages, AgesAsk, AgesMade } from './aboard/ages/ages'
import type { DeskAsk, Ground, GroundAsk, GroundMade } from './ground/ground'

/* The page's end of the ground and of its ages: it asks once, and what it asked for is there some frames later. A newer ask makes whatever is still under way worthless. */
export class GroundDesk {
  private readonly worker = new Worker(new URL('./ground/ground.worker.ts', import.meta.url), { type: 'module' })
  private readonly keys = { ground: 0, ages: 0 }

  constructor(private readonly landed: (ground: Ground) => void, private readonly slept: (ages: Ages) => void) {
    this.worker.addEventListener('message', ({ data }: MessageEvent<GroundMade | AgesMade>) => {
      if (data.key !== this.keys[data.kind]) {
        return
      }
      if (data.kind === 'ground') {
        this.landed(data.ground)
      } else {
        this.slept(data.ages)
      }
    })
  }

  ask(what: Omit<GroundAsk, 'key'>): void {
    this.post({ ...what, kind: 'ground', key: ++this.keys.ground })
  }

  askAges(what: Omit<AgesAsk, 'key'>): void {
    this.post({ ...what, kind: 'ages', key: ++this.keys.ages })
  }

  dropAges(): void {
    this.keys.ages++
  }

  private post(ask: DeskAsk): void {
    this.worker.postMessage(ask)
  }

  close(): void {
    this.worker.terminate()
  }
}
