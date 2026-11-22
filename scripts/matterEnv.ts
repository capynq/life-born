import { COSMIC } from '../src/config'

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
  const mass = factorEnv('MATTER_MASS')
  if (mass !== 1) {
    Object.assign(COSMIC, { dmMass: COSMIC.dmMass * mass, gasMass: COSMIC.gasMass * mass })
  }
}
