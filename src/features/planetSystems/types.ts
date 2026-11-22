import { Kind } from '../../sim/bodies'

export type StripCause = 'pass' | 'supernova' | 'merger' | 'swallowed'

declare module '../../engine/events' {
  interface EventMap {
    planetStripped: { sysId: number; index: number; cause: StripCause; rogueId: number | null; x: number; y: number }
    rogueAbsorbed: { rogueId: number; byId: number; x: number; y: number }
  }
}

export const SYSTEM_COMPONENT = 'planetSystems'
export const NO_ROGUE = 255
export const STATE_KEY = 'planetSystems'
export const RNG_SALT = 0x51a7e5
export const MASSIVE_KINDS: readonly number[] = [Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole]
export const HOST_KINDS: readonly number[] = [Kind.Star, Kind.WhiteDwarf]

export interface SystemRecord {
  sysId: number
  mask: number
  cut: number
  rogueIdx: number
  guard?: number
  hidden?: number
  scorchedAt?: number
  bornAt?: number
  never?: number
  bornZ?: number
  barren?: number
}

export interface ReleaseOptions {
  guard?: number
  unbindMass?: number
}

export interface PlanetLedger {
  stripped: Record<StripCause, number>
  destroyed: number
  engulfed: number
  rogueSpawned: number
  rogueAbsorbed: number
  capHits: number
  rng: number
}

export interface Source {
  x: number
  y: number
  vx: number
  vy: number
  mass: number
}

export interface HostState extends Source {
  id: number
  kind: number
  record: SystemRecord | undefined
}
