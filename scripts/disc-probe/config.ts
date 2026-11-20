import { ACCRETION, GAME_SIM } from '../../src/config'
import { Kind } from '../../src/sim/bodies'

export const env = process.env

function parseSeeds(raw: string | undefined): number[] {
  if (raw === undefined) {
    return [1, 2, 3, 4]
  }
  return raw.split(',').flatMap((part) => {
    const range = /^\s*(\d+)\s*\.\.\s*(\d+)\s*$/.exec(part)
    if (range !== null) {
      const lo = Number(range[1])
      const hi = Number(range[2])
      return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k)
    }
    return [Number(part.trim())]
  })
}

function numberEnv(name: string, fallback: number): number {
  const raw = env[name]
  if (raw === undefined || raw.trim() === '') {
    return fallback
  }
  const value = Number(raw)
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number, got ${raw}`)
  }
  return value
}

export const SEEDS = parseSeeds(env.SEEDS)
export const PRE_SECONDS = numberEnv('PRE', 300)
export const POST_SECONDS = numberEnv('POST', 600)
export const WALL_CAP_SECONDS = numberEnv('WALL', 1500)
const FULL_DISC = numberEnv('FULL_DISC', 0.2)
export const OUT = env.OUT
export const MERGE = env.MERGE

export const FINE_STEP_SECONDS = 2
export const FINE_UNTIL_SECONDS = 30
export const COARSE_STEP_SECONDS = 30
export const HALO_LINKING = 0.2
export const HALO_MIN_MEMBERS = 20
export const SHRINK = 0.7
export const CORE_FRACTION = 0.2
export const PROBE_PAIRS = 25
const TEST_MASS = 0.005
const GAME_MASS = 3
export const DISPERSION = 0.05
export const PROBE_SEED = 7919
export const TOOMRE_SEED = 104729
export const TOOMRE_Q = 1.5
export const THRESHOLDS = [3, 1.5, 1.0]
export const SUMMARY_TIMES = [120, 300, 600]
export const FIDELITY_STEPS = 100
export const SOFTENING = GAME_SIM.softening
export const FIELD_BINS = 64
export const SELF_CONSISTENT = env.LAUNCH !== 'analytic'

const NON_DM: number[] = [Kind.Dust, Kind.Star, Kind.BlackHole, Kind.Planet, Kind.Comet]
const ALL_KINDS: number[] = [...NON_DM, Kind.DarkMatter]

export interface PruneRule {
  kinds: number[]
  inner: number
  outer: number
  exceptHalo: boolean
}

function rule(kinds: number[], inner = 0, outer = Infinity, exceptHalo = false): PruneRule {
  return { kinds, inner, outer, exceptHalo }
}

const ISO_RULES: PruneRule[] = [rule(ALL_KINDS)]

export interface VariantSpec {
  name: string
  mass: number
  smooth: boolean
  inflow: boolean
  launch: 'cold' | 'toomre'
  discScale: number
  rules: PruneRule[]
  collisions: 'off' | 'on'
  hitScale: number
  stickZero: boolean
  grain: number | null
  probeSoft: number | null
  dustDust: 'merge' | 'none'
}

function variant(name: string, overrides: Partial<VariantSpec> = {}): VariantSpec {
  return {
    name,
    mass: TEST_MASS,
    smooth: true,
    inflow: false,
    launch: 'cold',
    discScale: 0.2,
    rules: [],
    collisions: 'off',
    hitScale: ACCRETION.starHitScale,
    stickZero: false,
    grain: null,
    probeSoft: null,
    dustDust: 'merge',
    ...overrides,
  }
}

const TOOMRE_ISO = { mass: GAME_MASS, launch: 'toomre' as const, rules: ISO_RULES }
const FULL_ENV = { smooth: false, inflow: true, rules: [] as PruneRule[], mass: GAME_MASS, launch: 'toomre' as const, discScale: FULL_DISC }

export const VARIANTS: VariantSpec[] = [
  variant('CLEAN-noinflow-m0.005', { rules: [rule(NON_DM, 0, 2)] }),
  variant('ISO-m0.005', { rules: ISO_RULES }),
  variant('R1', { smooth: false, rules: [rule(NON_DM), rule([Kind.DarkMatter], 0, Infinity, true)] }),
  variant('R2', { rules: [rule([Kind.Star, Kind.BlackHole, Kind.Planet, Kind.Comet, Kind.DarkMatter]), rule([Kind.Dust], 2)] }),
  variant('R3', { rules: [rule([Kind.Dust, Kind.Planet, Kind.Comet, Kind.DarkMatter]), rule([Kind.Star, Kind.BlackHole], 2)] }),
  variant('R4', { rules: [rule(NON_DM, 0, 2)] }),
  variant('R5', { inflow: true, rules: ISO_RULES }),
  variant('R6', { smooth: false, inflow: true }),
  variant('S1', { ...TOOMRE_ISO }),
  variant('S2', { ...TOOMRE_ISO, discScale: 0.1 }),
  variant('S3', { discScale: 0.1, rules: ISO_RULES }),
  variant('C1', { ...TOOMRE_ISO, collisions: 'on', hitScale: 0.03, stickZero: true }),
  variant('C2', { ...TOOMRE_ISO, collisions: 'on', hitScale: 0.01, stickZero: true }),
  variant('C3', { ...TOOMRE_ISO, collisions: 'on', hitScale: 0.003, stickZero: true }),
  variant('F-C1', { ...FULL_ENV, collisions: 'on', hitScale: 0.03, stickZero: true }),
  variant('F-C2', { ...FULL_ENV, collisions: 'on', hitScale: 0.01, stickZero: true }),
  variant('F-C3', { ...FULL_ENV, collisions: 'on', hitScale: 0.003, stickZero: true }),
  variant('F-C1-DDN', { ...FULL_ENV, collisions: 'on', hitScale: 0.03, stickZero: true, dustDust: 'none' }),
  variant('G4', { rules: ISO_RULES, grain: 4 }),
  variant('G12', { rules: ISO_RULES, grain: 12 }),
  variant('G30', { rules: ISO_RULES, grain: 30 }),
  variant('R3NB', { rules: [rule([Kind.Dust, Kind.Planet, Kind.Comet, Kind.DarkMatter, Kind.BlackHole]), rule([Kind.Star], 2)] }),
  variant('S1E8', { ...TOOMRE_ISO, probeSoft: 8 }),
  variant('S1E12', { ...TOOMRE_ISO, probeSoft: 12 }),
  variant('S2E8', { ...TOOMRE_ISO, discScale: 0.1, probeSoft: 8 }),
  variant('S2E12', { ...TOOMRE_ISO, discScale: 0.1, probeSoft: 12 }),
  variant('S3N', { discScale: 0.1, rules: [rule(NON_DM, 0, 2)] }),
]

const DEFAULT_ACTIVE = ['ISO-m0.005', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'S1', 'S2', 'S3', 'C1', 'C2', 'C3']

function selectVariants(raw: string | undefined): VariantSpec[] {
  const names = raw === undefined || raw.trim() === '' ? DEFAULT_ACTIVE : raw.split(',').map((name) => name.trim())
  return names.map((name) => {
    const spec = VARIANTS.find((v) => v.name === name)
    if (spec === undefined) {
      throw new Error(`unknown variant ${name}`)
    }
    return spec
  })
}

export const ACTIVE = selectVariants(env.VARIANTS)
