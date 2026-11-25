import { Kind } from '../../sim/bodies'
import type { ImpactTier } from '../../systems/bombardment'
import type { LifeSlot } from '../../systems/life'

/* A system record changed host (LB-9): `to` is the body that holds it now (a white dwarf, or the star a merger left) and `kind` that body's kind, or -1 for both when the record left the universe with its host. */
export interface HostMoved {
  sysId: number
  from: number
  to: number
  kind: number
}

export type StripCause = 'pass' | 'supernova' | 'merger' | 'swallowed'

declare module '../../engine/events' {
  interface EventMap {
    planetStripped: { sysId: number; index: number; cause: StripCause; rogueId: number | null; x: number; y: number }
    rogueAbsorbed: { rogueId: number; byId: number; x: number; y: number }
    planetImpact: { sysId: number; hostId: number; index: number; tier: ImpactTier; lifeTier: 0 | ImpactTier; shower: boolean; bin: number; x: number; y: number }
    hostMoved: HostMoved
  }
}

export const SYSTEM_COMPONENT = 'planetSystems'
export const NO_ROGUE = 255
export const STATE_KEY = 'planetSystems'
export const RNG_SALT = 0x51a7e5
export const SHOWER_RANGE = 5
export const SHOWER_COOLDOWN_BINS = 3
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
  /* The next bin of the impact schedule to fold (see systems/bombardment.ts). */
  bin?: number
  /* Two bits per slot: bit s, the wet state of slot s flipped from its spec; bit 8 + s, its air worn away. */
  traits?: number
  /* The last tier 3 or 4 hit on a present world, packed (bin + 1) * 16 + tier4 * 8 + slot; absent for none. */
  hit?: number
  /* The bin of the last close pass of a massive neighbour, which turns that bin into a comet shower. */
  showerBin?: number
  /* Life (LB-7): one entry per planet slot that has ever been habitable, in slot order; absent on a record that predates life, which the first life tick back-fills. See systems/life.ts. */
  life?: LifeSlot[]
  /* The time the entries of `life` are credited to: the last read of this host's worlds, on the tick's grid or by a hook. */
  lifeAt?: number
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
  impacts?: number
  sterilising?: number
  showers?: number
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
