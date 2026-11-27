import { CIV, STAGE } from './config'

/* What a pattern's odds read: the slow variables, the size, the share of link slots in use, whether the civ is old, its stage. */
export interface PatternVars {
  K: number
  P: number
  T: number
  C: number
  lights: number
  linkShare: number
  old: boolean
  stage: number
}

/* Start effects are jumps (cover hit as a fraction lost, setK, scaleT, add*); rate effects hold while the phase runs (growth for home progress, R and per-Myr drifts for the star tier, trade multipliers). */
export interface PatternEffect {
  growth?: number
  leapGrowth?: number
  cover?: readonly [number, number]
  backStage?: boolean
  setK?: number
  scaleT?: number
  addK?: number
  addP?: number
  addT?: number
  rMul?: number
  rSet?: number
  dK?: number
  dP?: number
  dT?: number
  flow?: number
  use?: number
  tradeCut?: boolean
}

export type CanEnd = 'no' | 'brink' | 'shortage'

/* One row of the stage x pattern table (design 2.3). odds are per kyr for the home set and per Gyr for the star set (A12, A13); lengths are world years; a second phase (after) follows when present. Card lines are present tense with {CIV} for the name. */
export interface PatternSpec {
  id: number
  name: string
  home: boolean
  star: boolean
  inward: boolean
  odds: (v: PatternVars) => number
  length: readonly [number, number]
  after?: readonly [number, number]
  effect: PatternEffect
  afterEffect?: PatternEffect
  lines: readonly string[]
  canEnd: CanEnd
}

export const PATTERN = {
  famine: 0,
  plague: 1,
  war: 2,
  uprising: 3,
  homeGolden: 4,
  homeStagnation: 5,
  homeBoom: 6,
  homeDark: 7,
  boom: 8,
  overreach: 9,
  breakaway: 10,
  civilWar: 11,
  stagnation: 12,
  tradeBoom: 13,
  darkAge: 14,
  golden: 15,
  inwardUprising: 16,
} as const

const NEVER = (): number => 0
const H = CIV.homeRates
const S = CIV.starRates
const MYR = 1e6

export const PATTERNS: readonly PatternSpec[] = [
  { id: 0, name: 'famine', home: true, star: false, inward: false, odds: (v) => H.famine * (1 - v.P), length: [3, 20], effect: { cover: [0.05, 0.15], addT: 0.1, addP: -0.1 }, lines: ['A famine grips the {CIV}'], canEnd: 'no' },
  { id: 1, name: 'plague', home: true, star: false, inward: false, odds: (v) => (v.stage >= STAGE.worldwide ? H.plague * v.C : 0), length: [5, 50], effect: { cover: [0.1, 0.3], addK: -0.1 }, lines: ['Plague spreads'], canEnd: 'no' },
  { id: 2, name: 'war', home: true, star: false, inward: false, odds: (v) => H.war * v.T, length: [5, 30], effect: { cover: [0.03, 0.1], scaleT: 0.3, setK: 0.5 }, lines: ['The {CIV} are at war'], canEnd: 'no' },
  { id: 3, name: 'uprising', home: true, star: false, inward: false, odds: (v) => H.uprising * (1 - v.K) * v.T, length: [1, 10], effect: { setK: 0.6, scaleT: 0.5 }, lines: ['An uprising'], canEnd: 'no' },
  { id: 4, name: 'golden', home: true, star: false, inward: false, odds: (v) => H.golden * v.P * v.K, length: [50, 300], effect: { growth: 2, leapGrowth: 1 / 0.7, addP: 0.1, addK: 0.1 }, lines: ['A golden age'], canEnd: 'no' },
  { id: 5, name: 'stagnation', home: true, star: false, inward: false, odds: (v) => H.stagnation * v.K * (1 - v.T), length: [100, 2000], effect: { growth: 0.2 }, lines: ['Little changes'], canEnd: 'no' },
  { id: 6, name: 'boom', home: true, star: false, inward: false, odds: (v) => H.boom * v.P, length: [50, 200], after: [10, 50], effect: { growth: 3 }, afterEffect: { cover: [0.3, 0.6], backStage: true }, lines: ['A boom', 'The boom has broken'], canEnd: 'no' },
  { id: 7, name: 'fall', home: true, star: false, inward: false, odds: NEVER, length: CIV.fallYears, effect: { cover: [0.6, 0.8], scaleT: 0.5 }, lines: ['A dark age'], canEnd: 'no' },
  { id: 8, name: 'expansion', home: false, star: true, inward: false, odds: (v) => S.boom * v.P * v.K, length: [20 * MYR, 100 * MYR], effect: { rMul: 4 }, lines: ['The {CIV} are spreading'], canEnd: 'no' },
  { id: 9, name: 'overreach', home: false, star: true, inward: false, odds: NEVER, length: [30 * MYR, 150 * MYR], after: [20 * MYR, 80 * MYR], effect: { rMul: 2, dK: -0.004, dT: 0.002 }, afterEffect: { rSet: -1 }, lines: ['The {CIV} have overreached', 'The {CIV} are pulling back'], canEnd: 'brink' },
  { id: 10, name: 'breakaway', home: false, star: true, inward: false, odds: (v) => (v.lights >= 2 * CIV.splitMin ? S.breakaway * (1 - v.K) * v.T : 0), length: [1 * MYR, 5 * MYR], effect: {}, lines: ['A colony breaks away'], canEnd: 'no' },
  { id: 11, name: 'civilWar', home: false, star: true, inward: false, odds: (v) => (v.lights >= 6 ? S.civilWar * v.T * (1 - v.K / 2) : 0), length: [10 * MYR, 100 * MYR], effect: { tradeCut: true, dP: -0.003 }, lines: ['Civil war among the {CIV}'], canEnd: 'brink' },
  { id: 12, name: 'stagnation', home: false, star: true, inward: true, odds: (v) => (v.old ? S.stagnation * v.K * (1 - v.T) : 0), length: [100 * MYR, 1000 * MYR], effect: { rMul: 0.05, dT: -0.001, dK: 0.0005 }, lines: ['The {CIV} have gone quiet'], canEnd: 'no' },
  { id: 13, name: 'tradeBoom', home: false, star: true, inward: false, odds: (v) => S.trade * v.P * v.linkShare, length: [30 * MYR, 150 * MYR], after: [10 * MYR, 50 * MYR], effect: { flow: 2, use: 1.5, dP: 0.003 }, afterEffect: { use: 1.5, dP: -0.004 }, lines: ['Trade is booming', 'Shortages spread'], canEnd: 'shortage' },
  { id: 14, name: 'darkAge', home: false, star: true, inward: true, odds: (v) => (v.P <= CIV.darkP ? S.dark : 0), length: [50 * MYR, 300 * MYR], after: [100 * MYR, 500 * MYR], effect: { rSet: -0.3, dP: -0.001 }, afterEffect: { rMul: 0.5, dK: 0.002, dP: 0.002 }, lines: ['A dark age', 'The {CIV} recover'], canEnd: 'brink' },
  { id: 15, name: 'golden', home: false, star: true, inward: true, odds: (v) => S.golden * v.P * v.K * (1 - v.T), length: [50 * MYR, 300 * MYR], effect: { dP: 0.003, dK: 0.002, dT: -0.002, flow: 1.5 }, lines: ['A golden age for the {CIV}'], canEnd: 'no' },
  { id: 16, name: 'uprising', home: false, star: false, inward: true, odds: (v) => S.uprising * (1 - v.K) * v.T, length: [1 * MYR, 10 * MYR], effect: { setK: 0.6, scaleT: 0.5 }, lines: ['An uprising'], canEnd: 'no' },
]

/* The effect of a running pattern's phase, or null. */
export function effectOf(pattern: number, phase: number): PatternEffect | null {
  if (pattern < 0) {
    return null
  }
  const spec = PATTERNS[pattern]
  return phase === 0 ? spec.effect : (spec.afterEffect ?? null)
}

/* The card line of a running pattern, with the civ's name. */
export function patternLine(pattern: number, phase: number, name: string): string {
  if (pattern < 0) {
    return ''
  }
  const lines = PATTERNS[pattern].lines
  return lines[Math.min(phase, lines.length - 1)].replace('{CIV}', name)
}
