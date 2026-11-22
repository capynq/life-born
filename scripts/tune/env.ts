import { ACCRETION, BLACK_HOLE, COOLING, COSMIC, DUST_CAP, EXPANSION, FEEDBACK, GAME_SIM, INFLOW, LIMITS, PLANET_SYSTEMS, PRESSURE, STAR_FORMATION, STAR_GROWTH, STELLAR, STRIP, WORLD } from '../../src/config'
import { applyMatterEnv } from '../matterEnv'

export const env = process.env

function parseSeeds(raw: string | undefined): number[] {
  if (raw === undefined) {
    return [1, 2, 3]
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

export const SEEDS = parseSeeds(env.SEEDS)
export const SIM_SECONDS = env.DURATION !== undefined ? Number(env.DURATION) : 600
export const DISABLE = env.DISABLE !== undefined ? env.DISABLE.split(',').map((s) => s.trim()).filter((s) => s.length > 0) : []

function numberEnv(name: string): number | undefined {
  const raw = env[name]
  if (raw === undefined || raw.trim() === '') {
    return undefined
  }
  const value = Number(raw)
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number, got ${raw}`)
  }
  return value
}

function override(name: string, target: object, key: string): void {
  const value = numberEnv(name)
  if (value !== undefined) {
    Object.assign(target, { [key]: value })
  }
}

override('STAR_HIT', ACCRETION, 'starHitScale')
override('STAR_STICK', ACCRETION, 'starStick')
override('PROTOSTAR_AGE', STAR_GROWTH, 'protostarAge')
override('ROCKY_SHARE', STAR_GROWTH, 'rockyShare')
if (env.KEEP_BIRTH === '1' || env.KEEP_BIRTH === '0') {
  Object.assign(STAR_GROWTH, { keepBirthMass: env.KEEP_BIRTH === '1' })
}
override('OLD_HIT', ACCRETION, 'oldHitFactor')
override('SETTLE_START', ACCRETION, 'settleStart')
override('SETTLE_END', ACCRETION, 'settleEnd')
override('EXPANSION_LAMBDA', EXPANSION, 'lambda')
override('CAP_GROWTH', DUST_CAP, 'growth')
override('SF_MIN_DARK', STAR_FORMATION, 'minDarkMass')
override('DARK_RADIUS', STAR_FORMATION, 'darkRadius')
override('COOL_MIN_DARK', COOLING, 'minDarkMass')
override('COOL_HZ', COOLING, 'rateHz')
override('THETA', GAME_SIM, 'theta')
override('BOUND_FACTOR', INFLOW, 'boundFactor')
override('SPIN_FACTOR', INFLOW, 'spinFactor')
override('EJECTA_FLOOR', DUST_CAP, 'ejectaSpeed')
override('EJECTA_ESCAPE', DUST_CAP, 'ejectaEscapeFactor')
override('BH_STICK', BLACK_HOLE, 'absorbStick')
override('BH_HIT', BLACK_HOLE, 'radiusScale')
override('BH_FORM', BLACK_HOLE, 'formationMass')
override('BH_RETAIN', BLACK_HOLE, 'retain')
override('BH_JET_SPEED', BLACK_HOLE, 'jetSpeedFactor')
override('BH_JET_SPREAD', BLACK_HOLE, 'jetSpread')
override('BH_JET_PRECESS', BLACK_HOLE, 'jetPrecess')
override('HALO_DRAG', COOLING, 'haloDrag')
override('HALO_DRAG_MIN_DARK', COOLING, 'haloDragMinDark')
override('COOL_CELL', COOLING, 'cell')
override('COOL_GRID_RATE', COOLING, 'gridRate')
override('FB_RADIUS', FEEDBACK, 'radius')
override('FB_AGE', FEEDBACK, 'age')
override('SF_GRID_DENSITY', STAR_FORMATION, 'gridDensity')
override('SF_EFFICIENCY', STAR_FORMATION, 'efficiency')
override('SF_MAX_STAR', STAR_FORMATION, 'maxStarMass')
override('SF_GATHER', STAR_FORMATION, 'gatherRadius')
override('SF_MAX_DISP', STAR_FORMATION, 'maxDispersion')
override('SF_TIMESCALE', STAR_FORMATION, 'timescale')
override('SF_JEANS', STAR_FORMATION, 'jeansFactor')
override('P_CS', PRESSURE, 'soundSpeed')
override('P_CELL', PRESSURE, 'cell')
override('P_HII_CS', PRESSURE, 'hiiSoundSpeed')
override('P_HII_R', PRESSURE, 'hiiRadius')
override('P_HII_AGE', PRESSURE, 'hiiMaxAge')
override('ST_TAU', STELLAR, 'tauRef')
override('ST_EXP', STELLAR, 'exponent')
override('ST_WD_MAX', STELLAR, 'wdMax')
override('ST_NS_MAX', STELLAR, 'nsMax')
override('ST_BH_FRAC', STELLAR, 'bhFraction')
override('ENVELOPE_FACTOR', STELLAR, 'envelopeEscapeFactor')
if (env.ENVELOPE_ESCAPES === '1' || env.ENVELOPE_ESCAPES === '0') {
  Object.assign(STELLAR, { envelopeEscapes: env.ENVELOPE_ESCAPES === '1' })
}
override('STRIP_K', STRIP, 'k')
override('STRIP_SCALE', STRIP, 'scale')
override('WORLD_SCALE', WORLD, 'scale')
override('VOID_CONTRAST', WORLD, 'voidContrast')
if (env.PLANET_SYSTEMS === '1') {
  Object.assign(PLANET_SYSTEMS, { enabled: true })
}
if (env.STELLAR === '0') {
  Object.assign(STELLAR, { enabled: false })
}
export const RES = numberEnv('RES') ?? 1
if (!Number.isInteger(RES) || RES < 1) {
  throw new Error(`RES must be a positive integer, got ${RES}`)
}
Object.assign(COSMIC, {
  dmMass: COSMIC.dmMass / RES,
  gasMass: COSMIC.gasMass / RES,
})
Object.assign(LIMITS, { maxDust: LIMITS.maxDust * RES, maxBodies: LIMITS.maxBodies * RES })
Object.assign(DUST_CAP, {
  ejectaMinMass: DUST_CAP.ejectaMinMass / RES,
  ejectaMaxMass: DUST_CAP.ejectaMaxMass / RES,
})
applyMatterEnv()
export const TIME_FROM = numberEnv('TIME_FROM')
if (env.COOL_MODE !== undefined) {
  if (env.COOL_MODE !== 'pairs' && env.COOL_MODE !== 'grid') {
    throw new Error(`COOL_MODE must be pairs or grid, got ${env.COOL_MODE}`)
  }
  Object.assign(COOLING, { mode: env.COOL_MODE })
}
if (env.SF_MODE !== undefined) {
  if (env.SF_MODE !== 'pairs' && env.SF_MODE !== 'grid' && env.SF_MODE !== 'jeans') {
    throw new Error(`SF_MODE must be pairs, grid or jeans, got ${env.SF_MODE}`)
  }
  Object.assign(STAR_FORMATION, { mode: env.SF_MODE })
}
if (env.DUST_DUST !== undefined) {
  if (env.DUST_DUST !== 'merge' && env.DUST_DUST !== 'none') {
    throw new Error(`DUST_DUST must be merge or none, got ${env.DUST_DUST}`)
  }
  Object.assign(ACCRETION, { dustDust: env.DUST_DUST })
}
if (env.HALO_DRAG_MODE !== undefined) {
  if (env.HALO_DRAG_MODE !== 'full' && env.HALO_DRAG_MODE !== 'radial') {
    throw new Error(`HALO_DRAG_MODE must be full or radial, got ${env.HALO_DRAG_MODE}`)
  }
  Object.assign(COOLING, { haloDragMode: env.HALO_DRAG_MODE })
}
