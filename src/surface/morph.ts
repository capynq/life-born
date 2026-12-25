import type { PlanetClass } from '../systems/types'

/* A world's look as the page paints it, by the keys that change its picture: the class, the wet and air bits impacts flip, and the rung its life has reached (absent where the page paints ungated). */
export interface WorldLook {
  cls: PlanetClass
  wet: boolean
  bare: boolean
  life?: number
  /* Where that life was brought to, while it is not all over the world. */
  sown?: number
  /* The temperature the look was last seen at; not part of the look. The side a change leaves is painted at it, so a star that dies does not freeze the old picture before the change begins. */
  tempK?: number
}

export type MorphCause = 'impact' | 'star' | 'giant' | 'death' | 'life'

/* How long each kind of change takes on screen, in wall seconds of an unpaused game. */
export const MORPH_SECONDS: Record<MorphCause, number> = { impact: 6, star: 12, giant: 4, death: 4, life: 5 }

/* The picture moves in this many even steps, so each step's map can be baked before the next. */
export const MORPH_STEPS = 16

/* A world first seen less than this long ago takes any new look at once: its first readings (the life table's first read, a fresh selection) are not changes the player watched. */
export const MORPH_SETTLE_MS = 1000

const LUM_SAMPLE_MS = 1000
const DEATH_RATIO = 0.5
const GIANT_RATIO = 1.25

/* The frozen mix a change was interrupted at, when a third look arrives mid-way: the next change starts from this picture. */
export interface MorphBase {
  from: WorldLook
  to: WorldLook
  step: number
}

/* One world's look latch. `p` is how far the picture has gone from `from` to `to` and chases `aim` (1 toward `to`, 0 back toward `from`) at the cause's rate; a settled latch has `from` equal to `to`. Times are on the morph clock, in ms. */
export interface LookLatch {
  from: WorldLook
  to: WorldLook
  base: MorphBase | null
  p: number
  aim: 0 | 1
  cause: MorphCause
  since: number
  born: number
  seen: number
  lum: number
  lumRef: number
  lumAt: number
}

export function lookKeyOf(look: WorldLook): string {
  return `${look.cls}|${look.wet ? 1 : 0}|${look.bare ? 1 : 0}|${look.life === undefined ? '-' : Math.floor(look.life)}${look.sown === undefined ? '' : `@${look.sown}`}`
}

export function sameLook(a: WorldLook, b: WorldLook): boolean {
  return a.cls === b.cls && a.wet === b.wet && a.bare === b.bare && a.sown === b.sown && (a.life === undefined ? b.life === undefined : b.life !== undefined && Math.floor(a.life) === Math.floor(b.life))
}

export function settledLatch(look: WorldLook, now: number, lum = 1): LookLatch {
  return { from: look, to: look, base: null, p: 1, aim: 1, cause: 'star', since: now, born: now, seen: now, lum, lumRef: lum, lumAt: now }
}

/* Why the look changed: an impact flips the wet or air bits; the same class with another rung is life; otherwise the star, by how fast its light moved over the last second or so (a white dwarf's light falls a hundredfold, a giant's climbs fast, a zone edge creeps). */
export function causeOf(from: WorldLook, to: WorldLook, lumRatio: number): MorphCause {
  if (from.wet !== to.wet || from.bare !== to.bare) {
    return 'impact'
  }
  if (from.cls === to.cls) {
    return 'life'
  }
  if (lumRatio < DEATH_RATIO) {
    return 'death'
  }
  return lumRatio > GIANT_RATIO ? 'giant' : 'star'
}

export function isSettled(latch: LookLatch): boolean {
  return latch.base === null && sameLook(latch.from, latch.to)
}

/* The look a picture reads as (its class line, its dot's colour): where it came from until the change is half done, then where it goes. */
export function shownLookOf(latch: LookLatch): WorldLook {
  if (stepOf(latch) * 2 >= MORPH_STEPS) {
    return latch.to
  }
  if (latch.base === null) {
    return latch.from
  }
  return latch.base.step * 2 >= MORPH_STEPS ? latch.base.to : latch.base.from
}

/* The temperature to show with the picture (LB-127): while a change runs toward its new look, the number moves with the picture's steps from the temperature the old look was seen at to `nowK`; settled, it is `nowK`. */
export function shownTempOf(latch: LookLatch, running: boolean, nowK: number): number {
  const from = latch.from.tempK
  if (!running || latch.aim !== 1 || from === undefined) {
    return nowK
  }
  return from + ((nowK - from) * stepOf(latch)) / MORPH_STEPS
}

/* The step the picture shows: progress snapped to the morph's even steps, 0 to MORPH_STEPS. */
export function stepOf(latch: LookLatch): number {
  return Math.round(latch.p * MORPH_STEPS)
}

function lumRatioOf(latch: LookLatch): number {
  return latch.lumRef > 0 ? latch.lum / latch.lumRef : 1
}

function start(latch: LookLatch, from: WorldLook, base: MorphBase | null, target: WorldLook, now: number): void {
  latch.cause = causeOf(base === null ? from : base.step * 2 >= MORPH_STEPS ? base.to : base.from, target, lumRatioOf(latch))
  latch.from = from
  latch.base = base
  latch.to = target
  latch.p = 0
  latch.aim = 1
  latch.since = now
}

function noteLum(latch: LookLatch, lum: number, now: number): void {
  if (now - latch.lumAt >= LUM_SAMPLE_MS) {
    latch.lumRef = latch.lum
    latch.lumAt = now
  }
  latch.lum = lum
}

/* Moves the latch to `now` toward `target`: the same look keeps going, the look it came from turns it round, and a third look starts a new change from what is on screen (mid-way, from the frozen mix). A young latch, and a latch whose change has run out, takes the look at once. The light is noted first: a star dies in one tick, and the change it starts, or cuts into, is its death. */
export function chase(latch: LookLatch, target: WorldLook, now: number, lum = latch.lum): LookLatch {
  const dt = Math.max(0, now - latch.seen)
  latch.seen = now
  noteLum(latch, lum, now)
  if (now - latch.born < MORPH_SETTLE_MS && !sameLook(target, latch.to)) {
    Object.assign(latch, { from: target, to: target, base: null, p: 1, aim: 1 })
  } else if (sameLook(target, latch.to)) {
    latch.aim = 1
    if (isSettled(latch)) {
      latch.from = target
    }
    latch.to = target
  } else if (latch.base === null && sameLook(target, latch.from)) {
    latch.aim = 0
    latch.from = target
  } else if (isSettled(latch)) {
    start(latch, latch.to, null, target, now)
  } else if (latch.base === null && latch.p > 0) {
    start(latch, latch.to, { from: latch.from, to: latch.to, step: stepOf(latch) }, target, now)
  } else if (latch.base === null) {
    start(latch, latch.from, null, target, now)
  } else {
    start(latch, stepOf(latch) * 2 >= MORPH_STEPS ? latch.to : latch.base.step * 2 >= MORPH_STEPS ? latch.base.to : latch.base.from, null, target, now)
  }
  if (isSettled(latch)) {
    return latch
  }
  if ((latch.cause === 'star' || latch.cause === 'giant') && lumRatioOf(latch) < DEATH_RATIO) {
    latch.cause = 'death'
  }
  const rate = dt / (MORPH_SECONDS[latch.cause] * 1000)
  latch.p = latch.aim === 1 ? Math.min(1, latch.p + rate) : Math.max(0, latch.p - rate)
  if (latch.aim === 1 ? latch.p >= 1 : latch.p <= 0) {
    finish(latch)
  }
  return latch
}

/* Ends a change at once on the look it is heading for: when it runs out, or when the picture would not change at all (a life rung that paints nothing on this ground). */
export function finish(latch: LookLatch): void {
  if (latch.aim === 1) {
    Object.assign(latch, { from: latch.to, base: null, p: 1 })
  } else {
    Object.assign(latch, { to: latch.from, base: null, p: 1, aim: 1 })
  }
}
