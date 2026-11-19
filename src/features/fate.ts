import { COSMOS, FATE, GAME_SIM } from '../config'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'

export type Fate = 'lambda' | 'freeze' | 'crunch' | 'rip'
export type FateEnd = 'crunch' | 'rip'
export type FateKind = 'turnaround' | 'ripGalaxies' | 'ripSystems' | FateEnd

export const FATES: readonly Fate[] = ['lambda', 'freeze', 'crunch', 'rip']
export const FATE_ID = 'cosmos.fate'

declare module '../engine/events' {
  interface EventMap {
    cosmicFate: { kind: FateKind; scale: number }
  }
}

export interface FateState {
  fired: FateKind[]
  end: FateEnd | null
}

export interface Milestone {
  kind: FateKind
  at: number
}

const TWO_PI = 2 * Math.PI

function shape(s: number): number {
  const h = COSMOS.lateHubble
  return h > 0 ? Math.pow(Math.sinh(1.5 * h * s), 2 / 3) : Math.pow(s, 2 / 3)
}

export function cosmicScale(t: number): number {
  return shape(t + COSMOS.timeOffset) / shape(COSMOS.timeOffset)
}

export function cosmicHubble(t: number): number {
  const s = t + COSMOS.timeOffset
  const h = COSMOS.lateHubble
  return h > 0 ? h / Math.tanh(1.5 * h * s) : 2 / (3 * s)
}

function cosmicHubbleRate(t: number): number {
  const s = t + COSMOS.timeOffset
  const h = COSMOS.lateHubble
  if (h > 0) {
    const sh = Math.sinh(1.5 * h * s)
    return (-1.5 * h * h) / (sh * sh)
  }
  return -2 / (3 * s * s)
}

/* The closed fate is the cycloid a = alpha (1 - cos eta), t = t0 + beta (eta - sin eta), fitted so a and H equal Lambda's at FATE.from and H crosses zero at the turnaround; `end` is when a falls back to endScale. */
interface Cycloid {
  alpha: number
  beta: number
  t0: number
  turn: number
  end: number
}

interface Phantom {
  span: number
  power: number
}

const PARAM_COUNT = 12
const memoParams = new Float64Array(PARAM_COUNT).fill(Number.NaN)
let cycloidMemo: Cycloid | null = null
const milestoneMemo = new Map<Fate, Milestone[]>()

/* The schedules are pure functions of these constants; the memo is dropped whenever one of them changes. */
function refreshMemo(): void {
  const { crunch, rip } = FATE
  const now = [COSMOS.timeOffset, COSMOS.lateHubble, FATE.from, crunch.turnaround, crunch.endScale, rip.at, rip.power, rip.galaxyTide, rip.systemTide, rip.endStep, rip.maxScale, GAME_SIM.dt]
  let same = true
  for (let k = 0; k < PARAM_COUNT; k++) {
    if (!(memoParams[k] === now[k])) {
      same = false
      memoParams[k] = now[k]
    }
  }
  if (!same) {
    cycloidMemo = null
    milestoneMemo.clear()
  }
}

function junction(): { t: number; a: number; h: number } {
  const t = FATE.from
  return { t, a: cosmicScale(t), h: cosmicHubble(t) }
}

function cycloid(): Cycloid {
  refreshMemo()
  if (cycloidMemo !== null) {
    return cycloidMemo
  }
  const j = junction()
  const turn = Math.max(FATE.crunch.turnaround, j.t + 1)
  const target = j.h * (turn - j.t)
  const reach = (eta: number): number => (Math.sin(eta) * (Math.PI - eta + Math.sin(eta))) / (1 - Math.cos(eta)) ** 2
  let lo = 1e-9
  let hi = Math.PI - 1e-12
  for (let k = 0; k < 200; k++) {
    const mid = 0.5 * (lo + hi)
    if (reach(mid) > target) {
      lo = mid
    } else {
      hi = mid
    }
  }
  const eta = 0.5 * (lo + hi)
  const beta = Math.sin(eta) / (j.h * (1 - Math.cos(eta)) ** 2)
  const alpha = j.a / (1 - Math.cos(eta))
  const t0 = j.t - beta * (eta - Math.sin(eta))
  const fall = Math.min(1, Math.max(-1, 1 - FATE.crunch.endScale / alpha))
  const etaEnd = TWO_PI - Math.acos(fall)
  const value = { alpha, beta, t0, turn: t0 + Math.PI * beta, end: t0 + beta * (etaEnd - Math.sin(etaEnd)) }
  cycloidMemo = value
  return value
}

/* Solves eta - sin eta = m on [0, 2 pi] by Newton's method kept inside a shrinking bracket. */
function cycloidPhase(m: number): number {
  let lo = 0
  let hi = TWO_PI
  let eta = Math.min(hi, Math.max(lo, Math.cbrt(6 * m)))
  for (let k = 0; k < 60; k++) {
    const f = eta - Math.sin(eta) - m
    if (f > 0) {
      hi = eta
    } else {
      lo = eta
    }
    const slope = 1 - Math.cos(eta)
    let next = slope > 0 ? eta - f / slope : 0.5 * (lo + hi)
    if (!(next > lo && next < hi)) {
      next = 0.5 * (lo + hi)
    }
    if (Math.abs(next - eta) < 1e-15) {
      return next
    }
    eta = next
  }
  return eta
}

function phantom(): Phantom {
  return { span: FATE.rip.at - FATE.from, power: FATE.rip.power }
}

function cappedTime(fate: Fate, t: number): number {
  const stops = fateMilestones(fate)
  return stops.length > 0 ? Math.min(t, stops[stops.length - 1].at) : t
}

/* a(t) of each fate: Lambda's schedule up to FATE.from, then the fate's own branch with a and H continuous. The crunch and rip branches hold at their end time, after which the box no longer steps. */
export function fateScale(fate: Fate, t: number): number {
  if (fate === 'lambda' || t <= FATE.from) {
    return cosmicScale(t)
  }
  const j = junction()
  if (fate === 'freeze') {
    return j.a * Math.pow(1 + 1.5 * j.h * (t - j.t), 2 / 3)
  }
  const tc = cappedTime(fate, t)
  if (fate === 'crunch') {
    const c = cycloid()
    return c.alpha * (1 - Math.cos(cycloidPhase((tc - c.t0) / c.beta)))
  }
  const p = phantom()
  const tau = tc - j.t
  return cosmicScale(tc) * Math.pow(p.span / (p.span - tau), p.power) * Math.exp((-p.power * tau) / p.span)
}

export function fateHubble(fate: Fate, t: number): number {
  if (fate === 'lambda' || t <= FATE.from) {
    return cosmicHubble(t)
  }
  const j = junction()
  if (fate === 'freeze') {
    return j.h / (1 + 1.5 * j.h * (t - j.t))
  }
  const tc = cappedTime(fate, t)
  if (fate === 'crunch') {
    const c = cycloid()
    const eta = cycloidPhase((tc - c.t0) / c.beta)
    return Math.sin(eta) / (c.beta * (1 - Math.cos(eta)) ** 2)
  }
  const p = phantom()
  const tau = tc - j.t
  return cosmicHubble(tc) + p.power / (p.span - tau) - p.power / p.span
}

/* The background tide a''/a = H' + H^2 that every separation feels: the frame's u' = g - H u is the same as r'' = g + (a''/a) r. */
export function fateTide(fate: Fate, t: number): number {
  const h = fateHubble(fate, t)
  if (fate === 'lambda' || t <= FATE.from) {
    return cosmicHubbleRate(t) + h * h
  }
  const j = junction()
  if (fate === 'freeze') {
    const k = 1 + 1.5 * j.h * (t - j.t)
    return (-1.5 * j.h * j.h) / (k * k) + h * h
  }
  const tc = cappedTime(fate, t)
  if (fate === 'crunch') {
    const c = cycloid()
    const a = fateScale(fate, tc)
    return -(c.alpha ** 3) / (c.beta * c.beta * a * a * a)
  }
  const p = phantom()
  const left = p.span - (tc - j.t)
  return cosmicHubbleRate(tc) + p.power / (left * left) + h * h
}

/* The time in [lo, hi) where `past` turns from false to true. */
function firstTrue(lo: number, hi: number, past: (t: number) => boolean): number {
  let a = lo
  let b = hi
  for (let k = 0; k < 200; k++) {
    const mid = 0.5 * (a + b)
    if (past(mid)) {
      b = mid
    } else {
      a = mid
    }
  }
  return b
}

function ripMilestones(): Milestone[] {
  const { rip } = FATE
  const j = junction()
  const p = phantom()
  const hi = rip.at - 1e-9 * p.span
  const scale = (t: number): number => cosmicScale(t) * Math.pow(p.span / (rip.at - t), p.power) * Math.exp((-p.power * (t - j.t)) / p.span)
  const hubble = (t: number): number => cosmicHubble(t) + p.power / (rip.at - t) - p.power / p.span
  const tide = (t: number): number => cosmicHubbleRate(t) + p.power / (rip.at - t) ** 2 + hubble(t) ** 2
  const end = Math.min(
    firstTrue(j.t, hi, (t) => hubble(t) * GAME_SIM.dt >= rip.endStep),
    firstTrue(j.t, hi, (t) => scale(t) >= rip.maxScale),
  )
  const galaxies = Math.min(end, firstTrue(j.t, hi, (t) => tide(t) >= rip.galaxyTide))
  const systems = Math.max(galaxies, Math.min(end, firstTrue(j.t, hi, (t) => tide(t) >= rip.systemTide)))
  return [
    { kind: 'ripGalaxies', at: galaxies },
    { kind: 'ripSystems', at: systems },
    { kind: 'rip', at: end },
  ]
}

/* The fate's milestones in time order; the last one of a crunch or a rip is its end. Pure functions of the FATE constants. */
export function fateMilestones(fate: Fate): Milestone[] {
  if (fate !== 'crunch' && fate !== 'rip') {
    return []
  }
  refreshMemo()
  const known = milestoneMemo.get(fate)
  if (known !== undefined) {
    return known
  }
  let value: Milestone[]
  if (fate === 'crunch') {
    const c = cycloid()
    value = [
      { kind: 'turnaround', at: c.turn },
      { kind: 'crunch', at: c.end },
    ]
  } else {
    value = ripMilestones()
  }
  milestoneMemo.set(fate, value)
  return value
}

export function fateState(region: Region): FateState {
  return region.state<FateState>(FATE_ID, () => ({ fired: [], end: null }))
}

export function fateEndOf(region: Region): FateEnd | null {
  const st = region.featureState[FATE_ID] as FateState | undefined
  return st === undefined ? null : st.end
}

/* Fires each milestone once, when the bodies reach its time, and latches the end; the region stops stepping after it (CosmicFrame.halted). */
export function fateSystem(fate: Fate): System {
  return {
    id: FATE_ID,
    phase: 'post',
    order: 70,
    update(region: Region, dt: number): void {
      const st = fateState(region)
      if (st.end !== null) {
        return
      }
      const t = region.epochTime() + dt
      for (const stone of fateMilestones(fate)) {
        if (t < stone.at) {
          return
        }
        if (st.fired.includes(stone.kind)) {
          continue
        }
        st.fired.push(stone.kind)
        region.events.emit('cosmicFate', { kind: stone.kind, scale: fateScale(fate, t) })
        if (stone.kind === 'crunch' || stone.kind === 'rip') {
          st.end = stone.kind
          return
        }
      }
    },
  }
}
