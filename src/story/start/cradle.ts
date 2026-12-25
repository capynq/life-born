import { CRADLE } from '../../features/acts/cradle.constants'
import type { Cradle } from '../../features/acts/cradle'
import type { FrameData } from '../../worker/protocol'
import { starFactsAt, type StarFacts } from '../system/starFacts'

/* The pilot's first star, and its worlds as they stood at the game's own time `since`. */
export interface Found {
  cradle: Cradle
  facts: StarFacts
  since: number
}

/* What the simulation's own search says of one frame. */
export type Ask = (frame: FrameData) => Promise<Cradle | null>

export interface ToCradle {
  frame: FrameData
  seed: number
}

/* The search takes tens of milliseconds, so it has a worker of its own, which lives until a star is found. */
export function cradleWorker(seed: number): { ask: Ask; close: () => void } {
  const worker = new Worker(new URL('./cradle.worker.ts', import.meta.url), { type: 'module' })
  const waiting: ((cradle: Cradle | null) => void)[] = []
  worker.addEventListener('message', ({ data }: MessageEvent<Cradle | null>) => waiting.shift()?.(data))
  worker.addEventListener('error', ({ message }) => {
    throw new Error(`The search for a first star failed: ${message}`)
  })
  const ask: Ask = (frame) =>
    new Promise((resolve) => {
      waiting.push(resolve)
      worker.postMessage({ frame, seed } satisfies ToCradle)
    })
  return { ask, close: () => worker.terminate() }
}

/* The year of the first look for a universe that is so old: looks come at even years only, so that a seed always finds the same star. */
export function firstLook(worldYear: number): number {
  const looks = Math.ceil((worldYear - CRADLE.searchFrom) / CRADLE.searchEvery)
  return CRADLE.searchFrom + Math.max(0, looks) * CRADLE.searchEvery
}

/* Runs the universe from look to look until one of them finds a star. It does not stand still for the answer. */
export class CradleSeeker {
  /* The year the universe runs to: the next look is there. */
  stop = -1
  private cradle: Cradle | null = null

  constructor(private readonly seed: number, private readonly ask: Ask) {}

  /* The star, once: with each frame of the universe. */
  look(frame: FrameData): Found | null {
    if (this.stop < 0) {
      this.stop = firstLook(frame.worldYear)
    }
    if (frame.runTo === this.stop && frame.worldYear >= this.stop) {
      this.stop += CRADLE.searchEvery
      void this.ask(frame).then((cradle) => {
        this.cradle ??= cradle
      })
    }
    const { cradle } = this
    this.cradle = null
    return cradle === null ? null : this.read(frame, cradle)
  }

  /* Nothing is found when the star or its wet world went in the moment since the look. */
  private read(frame: FrameData, cradle: Cradle): Found | null {
    const index = frame.id.subarray(0, frame.count).indexOf(cradle.hostId)
    if (index < 0) {
      return null
    }
    const facts = starFactsAt(frame, this.seed, index)
    return facts.planets.some((p) => p.slot === cradle.wet) ? { cradle, facts, since: frame.time } : null
  }
}
