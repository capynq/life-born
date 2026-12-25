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
export type Ask = (frame: FrameData) => Promise<Found | null>

export interface ToCradle {
  frame: FrameData
  seed: number
  early: boolean
}

/* Finds her star: `stop` is the year the universe is to run to for it, or -1 when it needs none. `since`: seconds after the burst. */
export interface Seeker {
  readonly stop: number
  look(frame: FrameData, since: number): Found | null
}

/* The search takes tens of milliseconds, so it has a worker of its own, which lives until a star is found. */
export function cradleWorker(seed: number, early = false): { ask: Ask; close: () => void } {
  const worker = new Worker(new URL('./cradle.worker.ts', import.meta.url), { type: 'module' })
  const waiting: ((found: Found | null) => void)[] = []
  worker.addEventListener('message', ({ data }: MessageEvent<Found | null>) => waiting.shift()?.(data))
  worker.addEventListener('error', ({ message }) => {
    throw new Error(`The search for a first star failed: ${message}`)
  })
  const ask: Ask = (frame) =>
    new Promise((resolve) => {
      waiting.push(resolve)
      worker.postMessage({ frame, seed, early } satisfies ToCradle)
    })
  return { ask, close: () => worker.terminate() }
}

/* The year of the first look for a universe that is so old: looks come at even years only, so that a seed always finds the same star. */
export function firstLook(worldYear: number, from: number = CRADLE.searchFrom): number {
  const looks = Math.ceil((worldYear - from) / CRADLE.searchEvery)
  return from + Math.max(0, looks) * CRADLE.searchEvery
}

/* Runs the universe from look to look until one of them finds a star. It does not stand still for the answer. */
export class CradleSeeker implements Seeker {
  /* The year the universe runs to: the next look is there. */
  stop = -1
  private found: Found | null = null

  constructor(private readonly seed: number, private readonly ask: Ask, private readonly from: number = CRADLE.searchFrom) {}

  /* The star, once: with each frame of the universe. */
  look(frame: FrameData): Found | null {
    if (this.stop < 0) {
      this.stop = firstLook(frame.worldYear, this.from)
    }
    if (frame.runTo === this.stop && frame.worldYear >= this.stop) {
      this.stop += CRADLE.searchEvery
      void this.ask(frame).then((found) => {
        this.found ??= found
      })
    }
    const { found } = this
    this.found = null
    return found !== null && this.stands(frame, found.cradle) ? found : null
  }

  /* Whether the star and its wet world are still there in the moment since the look. */
  private stands(frame: FrameData, { hostId, wet }: Cradle): boolean {
    const index = frame.id.subarray(0, frame.count).indexOf(hostId)
    return index >= 0 && starFactsAt(frame, this.seed, index).planets.some((p) => p.slot === wet)
  }
}
