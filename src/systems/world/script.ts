import { STAGE } from '../civ/config'
import type { Civ, CivWorld } from '../civ/types'
import { coverAt } from '../civ/vars'
import { ERA } from './config'
import type { CivVars } from './types'

/* The key script (design 2.4): one row per civ key that changed what the world reads. Columns: year, kind, a, b, then the civ's stage, need, banked, bankedAt, growth, damage, damageAt, K, P, T, pattern, phase, patternEnd, stageYear. */
export const COL = {
  year: 0,
  kind: 1,
  a: 2,
  b: 3,
  stage: 4,
  need: 5,
  banked: 6,
  bankedAt: 7,
  growth: 8,
  damage: 9,
  damageAt: 10,
  K: 11,
  P: 12,
  T: 13,
  pattern: 14,
  phase: 15,
  patternEnd: 16,
  stageYear: 17,
} as const
export const ROW_LENGTH = 18

/* `land` is not a civ row: it carries a new land key in its a and b columns (features/worlds/landRow.ts), changes no civ column and is applied by swapping the world's land (tick.ts, remap.ts). */
export const ROW_KIND = { found: 0, stage: 1, patternStart: 2, patternPhase: 3, patternEnd: 4, decide: 5, ended: 6, vars: 7, land: 8 } as const

const FIELDS = ['stage', 'need', 'banked', 'bankedAt', 'growth', 'damage', 'damageAt', 'K', 'P', 'T', 'pattern', 'phase', 'patternEnd', 'stageYear'] as const

/* The home drifts of civ/vars.ts driftHome, as closed forms of a row (the civ module keeps them private). */
const HOME_K = 0.7
const HOME_KYR = 1000
const HOME_T_KYR = 2000
const MEGA_YEARS = 500e6
const MEGA_INWARD = 250e6

function kindOf(prev: number[] | null, civ: Civ, tps: number): number {
  if (prev === null) {
    return ROW_KIND.found
  }
  if (civ.stage === STAGE.ended) {
    return ROW_KIND.ended
  }
  if (civ.stage !== prev[COL.stage] || civ.stageYear !== prev[COL.stageYear]) {
    return ROW_KIND.stage
  }
  if (civ.pattern >= 0 && civ.pattern !== prev[COL.pattern]) {
    return ROW_KIND.patternStart
  }
  if (civ.pattern < 0 && prev[COL.pattern] >= 0) {
    return ROW_KIND.patternEnd
  }
  if (civ.phase !== prev[COL.phase]) {
    return ROW_KIND.patternPhase
  }
  return tps > 0 ? ROW_KIND.decide : ROW_KIND.vars
}

/* The turning points a civ has decided so far. */
export function decidedOf(civ: Civ): number {
  let n = 0
  for (const s of civ.tpState) {
    n += s === 3 ? 1 : 0
  }
  return n
}

/* The row a civ writes at `year` after `prev` (null for its first), with `newly` turning points decided since. */
export function rowOf(prev: number[] | null, civ: Civ, newly: number, year: number): number[] {
  return [year, kindOf(prev, civ, newly), civ.stage === STAGE.ended ? civ.cause : 0, 0, ...FIELDS.map((f) => civ[f])]
}

/* Reads one civ after every key and command, and hands on a row whenever a field the world reads changed. It only reads; the civ digest cannot see it. Returns a detach function. */
export function recordScript(w: CivWorld, civId: number, push: (row: number[]) => void): () => void {
  let prev: number[] | null = null
  let decided = 0
  const before = w.script ?? null
  w.script = (world, year, hint) => {
    before?.(world, year, hint)
    const civ = world.civs[civId]
    if (civ === undefined) {
      return
    }
    const done = decidedOf(civ)
    const same = prev !== null && FIELDS.every((f, i) => prev?.[COL.stage + i] === civ[f]) && done === decided
    if (same || (prev !== null && prev[COL.stage] === STAGE.ended)) {
      return
    }
    const row = rowOf(prev, civ, done - decided, year)
    decided = done
    prev = row
    push(row)
  }
  return () => {
    w.script = before
  }
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

/* A Civ-shaped view of a row, enough for the real coverAt; one object, refilled per call. */
const view = { stage: 0, need: 0, banked: 0, bankedAt: 0, growth: 0, damage: 0, damageAt: 0 }

function viewOf(row: number[]): Civ {
  view.stage = row[COL.stage]
  view.need = row[COL.need]
  view.banked = row[COL.banked]
  view.bankedAt = row[COL.bankedAt]
  view.growth = row[COL.growth]
  view.damage = row[COL.damage]
  view.damageAt = row[COL.damageAt]
  return view as unknown as Civ
}

export function progressOf(row: number[], year: number): number {
  const need = row[COL.need]
  if (need <= 0) {
    return 1
  }
  return Math.min(1, (row[COL.banked] + Math.max(0, year - row[COL.bankedAt]) * row[COL.growth]) / need)
}

export function coverOf(row: number[], year: number): number {
  return coverAt(viewOf(row), year)
}

/* The era of the looks and the rules (design 5.2), from the stage and its progress, or the years since the leap. */
export function eraOf(stage: number, progress: number, sinceStage: number): number {
  switch (stage) {
    case STAGE.rising:
      return ERA.camps
    case STAGE.settled:
      return progress < 0.4 ? ERA.villages : progress < 0.85 ? ERA.kingdoms : ERA.earlyModern
    case STAGE.worldwide:
      return ERA.industrial
    case STAGE.spacefaring:
      return ERA.space
    case STAGE.starfaring:
      return sinceStage < MEGA_YEARS ? ERA.interstellar : ERA.mega
    case STAGE.inward:
      return sinceStage < MEGA_INWARD ? ERA.interstellar : ERA.mega
    default:
      return ERA.villages
  }
}

/* The variables at a tick year, from the last row: cover from the real coverAt, K and T by the home drifts while at home and held after the leap. */
export function varsAt(row: number[], year: number, out: CivVars): CivVars {
  const stage = row[COL.stage]
  const progress = progressOf(row, year)
  const cover = coverOf(row, year)
  const dt = Math.max(0, year - row[COL.year])
  let K = row[COL.K]
  let T = row[COL.T]
  if (stage <= STAGE.spacefaring) {
    K = clamp01(K + (HOME_K - K) * (1 - Math.exp(-dt / HOME_KYR)))
    T = clamp01(T + (0.1 + 0.4 * cover - T) * (1 - Math.exp(-dt / HOME_T_KYR)))
  }
  out.stage = stage
  out.progress = progress
  out.cover = cover
  out.K = K
  out.T = T
  out.pattern = row[COL.pattern]
  out.era = eraOf(stage, progress, year - row[COL.stageYear])
  return out
}
