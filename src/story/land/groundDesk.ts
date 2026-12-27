import type { Ages, AgesAsk, AgesMade } from './aboard/ages/ages'
import type { DeskAsk, Ground, GroundAsk, GroundLost, GroundMade } from './ground/ground'

type Kind = DeskAsk['kind']

/* What failed is asked for again, so often in all. */
const TRIES = 3

/* Who hears of what the desk has. `lost`: it could not be made, however often it was asked for. */
export interface Heard {
  landed(ground: Ground): void
  beside(ground: Ground): void
  slept(ages: Ages): void
  lost(of: Kind): void
}

/* The page's end of the ground and of its ages: it asks once, and what it asked for is there some frames later. A newer ask makes whatever is still under way worthless. */
export class GroundDesk {
  private readonly worker = new Worker(new URL('./ground/ground.worker.ts', import.meta.url), { type: 'module' })
  private readonly keys: Record<Kind, number> = { ground: 0, beside: 0, ages: 0 }
  private readonly open = new Map<Kind, { ask: DeskAsk; tries: number }>()

  constructor(private readonly heard: Heard) {
    this.worker.addEventListener('message', ({ data }: MessageEvent<GroundMade | AgesMade | GroundLost>) => {
      if (data.kind === 'lost') {
        this.fails(data.of, data.key)
      } else if (data.key === this.keys[data.kind]) {
        this.open.delete(data.kind)
        this.hears(data)
      }
    })
  }

  private hears(data: GroundMade | AgesMade): void {
    if (data.kind === 'ages') {
      this.heard.slept(data.ages)
    } else if (data.kind === 'beside') {
      this.heard.beside(data.ground)
    } else {
      this.heard.landed(data.ground)
    }
  }

  private fails(of: Kind, key: number): void {
    const now = this.open.get(of)
    if (now === undefined || key !== this.keys[of]) {
      return
    }
    if (now.tries < TRIES) {
      now.tries++
      this.worker.postMessage(now.ask)
    } else {
      this.open.delete(of)
      this.heard.lost(of)
    }
  }

  ask(what: Omit<GroundAsk, 'key'>): void {
    this.post({ ...what, kind: 'ground', key: ++this.keys.ground })
  }

  /* The ground she flies on to. */
  askBeside(what: Omit<GroundAsk, 'key'>): void {
    this.post({ ...what, kind: 'beside', key: ++this.keys.beside })
  }

  /* What is still being made for where she was is of no use any more. */
  dropGround(): void {
    this.keys.ground++
  }

  dropBeside(): void {
    this.keys.beside++
  }

  askAges(what: Omit<AgesAsk, 'key'>): void {
    this.post({ ...what, kind: 'ages', key: ++this.keys.ages })
  }

  dropAges(): void {
    this.keys.ages++
  }

  private post(ask: DeskAsk): void {
    this.open.set(ask.kind, { ask, tries: 1 })
    this.worker.postMessage(ask)
  }

  close(): void {
    this.open.clear()
    this.worker.terminate()
  }
}
