import { chase, isSettled, MORPH_STEPS, settledLatch, shownLookOf, stepOf, type LookLatch, type MorphCause, type WorldLook } from '../surface/morph'
import type { PlanetClass, PlanetSpec } from '../systems/types'

const FORGET_MS = 2000
const MAX_TICK_MS = 250

/* What a picture of one world shows this tick: the look it comes from, the look it goes to, how far along (0 to MORPH_STEPS) and why. A settled world has `running` false and `from` equal to `to`. */
export interface MorphView {
  latch: LookLatch
  running: boolean
  step: number
  cause: MorphCause
}

/* The page's look latches, one per world and per picture kind (`g:` globes, the portrait and the strip; `d:` map dots), on a clock that runs on wall time while the game is not paused. Until a clock drives it (the game's card phase, the close-up lab) every new look is taken at once, so tests and benches see each look settled. */
export class MorphBook {
  private readonly latches = new Map<string, LookLatch>()
  private clock = 0
  private lastNow = Number.NaN
  private driven = false

  get now(): number {
    return this.clock
  }

  get enabled(): boolean {
    return this.driven
  }

  tick(nowMs: number, paused: boolean): void {
    const dt = Number.isFinite(this.lastNow) ? Math.min(MAX_TICK_MS, Math.max(0, nowMs - this.lastNow)) : 0
    this.lastNow = nowMs
    this.driven = true
    if (paused) {
      return
    }
    this.clock += dt
    for (const [key, latch] of this.latches) {
      if (this.clock - latch.seen > FORGET_MS) {
        this.latches.delete(key)
      }
    }
  }

  /* Tells the book what a world should look like now; returns what its pictures show. */
  track(key: string, target: WorldLook, lum = 1): MorphView {
    let latch = this.latches.get(key)
    if (latch === undefined || !this.driven) {
      latch = settledLatch(target, this.clock, lum)
      this.latches.set(key, latch)
    } else {
      chase(latch, target, this.clock, lum)
    }
    return { latch, running: !isSettled(latch), step: stepOf(latch), cause: latch.cause }
  }

  peek(key: string): LookLatch | undefined {
    return this.latches.get(key)
  }

  clear(): void {
    this.latches.clear()
  }
}

export const morphBook = new MorphBook()

export interface DotMorph {
  from: PlanetClass
  to: PlanetClass
  share: number
}

/* A map dot's two colours while its world changes class: the dot dithers from the old class's colours to the new by the latch's step, or null when settled. Dots keep their own latch, keyed by the planet's name and orbit. */
export function dotMorph(p: PlanetSpec, cls: PlanetClass, lum: number, book: MorphBook = morphBook): DotMorph | null {
  const view = book.track(`d:${p.name}:${p.x}`, { cls, wet: p.wet, bare: p.bare === true }, lum)
  if (!view.running) {
    return null
  }
  const latch = view.latch
  const from = latch.base === null ? latch.from.cls : shownLookOf({ ...latch, p: 0 }).cls
  return from === latch.to.cls ? null : { from, to: latch.to.cls, share: view.step / MORPH_STEPS }
}
