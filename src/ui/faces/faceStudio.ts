import { sculpt, viewOf } from './bake'
import { BAKE_MS, FACE_FRAMES, FACES_KEPT, type FaceFrame } from './faces.constants'
import type { FaceLook } from './kit'

export type FaceBook = ReadonlyMap<FaceFrame, Uint8Array>

interface Job {
  key: string
  frame: FaceFrame
  view: Uint8Array
  steps: ReturnType<typeof sculpt>
}

/* Everything a portrait's pixels depend on. */
export const faceKey = (l: FaceLook): string => [l.seed, l.civ, l.charge, l.turn, l.home, l.brokeAway, l.stage, l.hue, l.gone].join('|')

/* Draws portraits a slice at a time and keeps the last FACES_KEPT looks (LB-134). Nothing is drawn unless a portrait on screen asks, and each ask works for BAKE_MS at most: the resting face first, then what moves. */
export class FaceStudio {
  private readonly kept = new Map<string, Map<FaceFrame, Uint8Array>>()
  private job: Job | null = null

  constructor(private readonly clock: () => number = () => performance.now()) {}

  get size(): number {
    return this.kept.size
  }

  /* The frames of this look drawn so far; a look that moves goes on to all of them. */
  ask(look: FaceLook, moving: boolean): FaceBook {
    const key = faceKey(look)
    const book = this.open(key)
    const wanted = moving ? FACE_FRAMES : FACE_FRAMES.slice(0, 1)
    const missing = wanted.find((frame) => !book.has(frame))
    if (missing !== undefined) {
      this.work(key, look, missing, book)
    }
    return book
  }

  private open(key: string): Map<FaceFrame, Uint8Array> {
    const book = this.kept.get(key) ?? new Map<FaceFrame, Uint8Array>()
    this.kept.delete(key)
    this.kept.set(key, book)
    if (this.kept.size > FACES_KEPT) {
      this.kept.delete(this.kept.keys().next().value as string)
    }
    return book
  }

  private work(key: string, look: FaceLook, frame: FaceFrame, book: Map<FaceFrame, Uint8Array>): void {
    const until = this.clock() + BAKE_MS
    if (this.job?.key !== key || this.job.frame !== frame) {
      const view = this.job?.key === key ? this.job.view : viewOf(look)
      this.job = { key, frame, view, steps: sculpt(look, frame, view) }
      if (this.clock() >= until) {
        return
      }
    }
    let step = this.job.steps.next()
    while (step.done !== true && this.clock() < until) {
      step = this.job.steps.next()
    }
    if (step.done === true) {
      book.set(frame, step.value)
    }
  }
}
