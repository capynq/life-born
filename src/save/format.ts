import { hash32 } from '../sim/rng'

export const DEFAULT_GOLDEN = 'c87498457357b741'
export const HALOS_OFF_GOLDEN = 'ce3fdfd8fccc515c'
export const SIM_FINGERPRINT = `${DEFAULT_GOLDEN}.${HALOS_OFF_GOLDEN}`

export interface UniverseOptions {
  scale: number
  voidContrast: number
  binaries: boolean
  halos: boolean
  smbh: boolean
  keepBirthMass: boolean
  envelopeEscapes: boolean
  bhRule: 'vent' | 'decline'
  spin: number | null
}

export const UNIVERSE_OPTION_KEYS: readonly (keyof UniverseOptions)[] = [
  'binaries',
  'bhRule',
  'envelopeEscapes',
  'halos',
  'keepBirthMass',
  'scale',
  'smbh',
  'spin',
  'voidContrast',
]

function hashText(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h = hash32(h, text.charCodeAt(i))
  }
  return h
}

export function universeKey(seed: number, options: UniverseOptions): string {
  const canonical: Record<string, unknown> = {}
  for (const key of [...UNIVERSE_OPTION_KEYS].sort()) {
    canonical[key] = options[key]
  }
  return `${seed}.${hashText(JSON.stringify(canonical)).toString(16).padStart(8, '0')}`
}
