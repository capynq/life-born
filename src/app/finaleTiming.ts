import { fateMilestones, fateScale, type Fate, type FateKind } from '../features/fate'
import { CRUNCH_CAP_RATE, CRUNCH_CAP_SCALE, FINALE_RATE, type PageEnd } from '../ui/fate'

export const FREEZE_FADE_FROM = 2400
export const FREEZE_END = 3900
export const CRAWL_RATE = 0.25
export const CRAWL_SIM_S = 20
const BISECT_STEPS = 40
export const CRUNCH_WINDOW_SHARE = 0.1
export const GLOW_MAX = 3.5
export const FINALE_IDLE_S = 10
export const WHITE_LEAD_S = 30
export const WHITE_MAX = 0.94
export const RIP_RIDE_S = 6
export const CRUNCH_PULLBACK = 0.05
export const RIP_ZOOM_EXPONENT = 0.5
export const CRUNCH_STREAK_LEVEL = 3

export const FATE_STAGE = { crunch: 'COLLAPSE', rip: 'TEARING', freeze: 'FADING' } as const
export const ENDED_STAGE = 'THE END'
export const MESSAGE_GAP_MS = 2500
export const FREEZE_MULT_RED = 0.55
export const FREEZE_MULT_GREEN = 0.95

export type Rgb = readonly [number, number, number]

export interface FinaleGrade {
  glow: number
  mult: Rgb | null
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v))
}

function smooth(p: number): number {
  return p * p * (3 - 2 * p)
}

function at(fate: Fate, kind: FateKind): number | undefined {
  return fateMilestones(fate).find((stone) => stone.kind === kind)?.at
}

export function crunchWindowStart(): number {
  const turn = at('crunch', 'turnaround') ?? 0
  const end = at('crunch', 'crunch') ?? turn
  return end - CRUNCH_WINDOW_SHARE * (end - turn)
}

export function finaleStart(fate: Fate): number | null {
  if (fate === 'crunch') {
    return crunchWindowStart()
  }
  if (fate === 'rip') {
    return at('rip', 'ripGalaxies') ?? null
  }
  if (fate === 'freeze') {
    return FREEZE_FADE_FROM
  }
  return null
}

export function finaleEnd(fate: Fate): number | null {
  if (fate === 'crunch') {
    return at('crunch', 'crunch') ?? null
  }
  if (fate === 'rip') {
    return at('rip', 'rip') ?? null
  }
  if (fate === 'freeze') {
    return FREEZE_END
  }
  return null
}

export function pageEndOf(fate: Fate, t: number): PageEnd | null {
  return fate === 'freeze' && t >= FREEZE_END ? 'freeze' : null
}

export function inFinale(fate: Fate, t: number): boolean {
  const from = finaleStart(fate)
  const to = finaleEnd(fate)
  return from !== null && to !== null && t >= from && t < to
}

export function glowAt(fate: Fate, t: number): number {
  if (fate !== 'crunch') {
    return 1
  }
  const from = crunchWindowStart()
  const to = at('crunch', 'crunch') ?? from
  const span = to - from
  if (!(span > 0)) {
    return 1
  }
  return 1 + (GLOW_MAX - 1) * smooth(clamp01((t - from) / span))
}

export function freezeMultiply(t: number): Rgb | null {
  if (t < FREEZE_FADE_FROM) {
    return null
  }
  const p = smooth(clamp01((t - FREEZE_FADE_FROM) / (FREEZE_END - FREEZE_FADE_FROM)))
  return [1 - FREEZE_MULT_RED * p, 1 - FREEZE_MULT_GREEN * p, 1 - FREEZE_MULT_GREEN * p]
}

export function grade(fate: Fate, t: number): FinaleGrade | null {
  const glow = glowAt(fate, t)
  const mult = fate === 'freeze' ? freezeMultiply(t) : null
  if (glow === 1 && mult === null) {
    return null
  }
  return { glow, mult }
}

export interface Slowdown {
  from: number
  cap: number
}

const capStartMemo = new Map<number, number>()

export function crawlFrom(end: number): number {
  return end - CRAWL_SIM_S
}

export function crawlCap(fate: Fate, t: number): number | null {
  if (fate !== 'crunch') {
    return null
  }
  const end = at('crunch', 'crunch')
  return end !== undefined && t >= crawlFrom(end) ? CRAWL_RATE : null
}

/* The game time at which the crunch's 4x cap starts: the scale first falls under CRUNCH_CAP_SCALE after the turnaround. */
function crunchCapStart(turn: number, end: number): number {
  const known = capStartMemo.get(end)
  if (known !== undefined) {
    return known
  }
  let lo = turn
  let hi = end
  for (let k = 0; k < BISECT_STEPS; k++) {
    const mid = (lo + hi) / 2
    if (fateScale('crunch', mid) < CRUNCH_CAP_SCALE) {
      hi = mid
    } else {
      lo = mid
    }
  }
  capStartMemo.set(end, hi)
  return hi
}

/* The rates the page itself puts on the sim during a finale, each from the game time it starts: the crunch's 4x then its 1/4x crawl, the rip's 1x. The countdown reads this list, and it is built from the same constants and the same crawl window that the director and the finale apply, so the two cannot drift apart. */
export function finaleSlowdowns(fate: Fate): Slowdown[] {
  if (fate === 'crunch') {
    const turn = at(fate, 'turnaround')
    const end = at(fate, 'crunch')
    return turn === undefined || end === undefined ? [] : [{ from: crunchCapStart(turn, end), cap: CRUNCH_CAP_RATE }, { from: crawlFrom(end), cap: CRAWL_RATE }]
  }
  const tear = at(fate, 'ripGalaxies')
  return fate === 'rip' && tear !== undefined ? [{ from: tear, cap: FINALE_RATE }] : []
}

export function streaksOn(fate: Fate, t: number, ended: boolean): boolean {
  if (fate === 'crunch') {
    return !ended && t >= crunchWindowStart()
  }
  if (fate !== 'rip' || ended) {
    return false
  }
  const tear = at('rip', 'ripGalaxies')
  return tear !== undefined && t >= tear
}

/* The crunch's white-out: nothing until WHITE_LEAD_S before the end, then growing through the crawl to WHITE_MAX. */
export function whiteAt(fate: Fate, t: number): number {
  const end = at('crunch', 'crunch')
  if (fate !== 'crunch' || end === undefined) {
    return 0
  }
  return WHITE_MAX * smooth(clamp01((t - (end - WHITE_LEAD_S)) / WHITE_LEAD_S))
}
