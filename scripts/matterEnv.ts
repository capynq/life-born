import { BANG, COSMIC, INFLOW } from '../src/config'

function factorEnv(name: string): number {
  const raw = process.env[name]
  if (raw === undefined || raw.trim() === '') {
    return 1
  }
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive finite number, got ${raw}`)
  }
  return value
}

export function applyMatterEnv(): void {
  /* Extra multiplier on top of the world-area count scale (matterScale in src/features/world.ts, WORLD.scale squared). */
  const count = factorEnv('MATTER_COUNT')
  const mass = factorEnv('MATTER_MASS')
  if (count !== 1) {
    Object.assign(COSMIC, {
      dmCount: Math.round(COSMIC.dmCount * count),
      gasCount: Math.round(COSMIC.gasCount * count),
    })
    Object.assign(BANG, { initialDust: Math.round(BANG.initialDust * count) })
    Object.assign(INFLOW, { baseRate: INFLOW.baseRate * count })
  }
  if (mass !== 1) {
    Object.assign(COSMIC, { dmMass: COSMIC.dmMass * mass, gasMass: COSMIC.gasMass * mass })
  }
}
