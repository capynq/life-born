import { Kind } from '../../sim/bodies'
import type { ImpactTier } from '../../systems/bombardment'
import type { LifeSlot } from '../../systems/life'

/* A system record changed host (LB-9): `to` is the body that holds it now (a white dwarf, or the star a merger left) and `kind` that body's kind, or -1 for both when the record left the universe with its host. `minds` has a bit per planet slot whose life carried minds when the record died with its body (LB-121): no fall is announced for those worlds, so the civs hear their loss through this. It is 0 when the record lives on. */
export interface HostMoved {
  sysId: number
  from: number
  to: number
  kind: number
  minds: number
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
  /* The most an envelope planet of this system weighs, in Earths, when one that formed is slightly over its host's share: it is read as this heavy. */
  ceiling?: number
  /* Only on a released rogue's record: when the system it comes from was born. The page alone reads it, for the disc a giant thrown out young still wears. */
  originBornAt?: number
  /* Only on a released rogue's record: what its host weighed as it was let go, game mass, the star's before its end where it died. The page alone reads it, for the width of that disc. */
  originMass?: number
  /* The next bin of the impact schedule to fold (see systems/bombardment.ts). */
  bin?: number
  /* Two bits per slot: bit s, the wet state of slot s flipped from its spec; bit 8 + s, its air worn away. */
  traits?: number
  /* The last tier 3 or 4 hit on a present world, packed (bin + 1) * 16 + tier4 * 8 + slot; absent for none. */
  hit?: number
  /* The bin of the last close pass of a massive neighbour, which turns that bin into a comet shower. */
  showerBin?: number
  /* Life (LB-7): one entry per planet slot that has ever been habitable, in slot order; absent on a released rogue's record until it has one. See systems/life.ts. */
  life?: LifeSlot[]
  /* The time the entries of `life` are credited to: the last read of this host's worlds, on the tick's grid or by a hook. On a rogue's own record, `life` holds the rogue's one entry (slot rogueDrawSlot(rogueIdx)) and `lifeAt` its last read. */
  lifeAt?: number
  /* Moon life (LB-8 P2c): one entry per moon that has ever been habitable, slot moonDrawSlot(parent, moon), in slot order; absent until a moon's first spell opens. */
  moonLife?: LifeSlot[]
  /* The time the entries of `moonLife` are credited to, kept apart from `lifeAt` so moon reads never move the planets'. */
  moonAt?: number
  /* LB-8's hand on this record's worlds, absent until the first power lands on one (see HandRecord). */
  hand?: HandRecord
}

/* What the player's hand left on a record (powers design 3), an immutable value replaced on every write and dropped once it holds nothing. `climate`: one signed nibble per trait slot, the climate steps (bombardment.ts climateStep). `comet`: bit s, slot s's oceans came from your comet; bit 8 + s, its organics were given; bit 16 + s, its air came back by your comet. `struck`: the `hit` word your last comet reset wrote, so a card says "your comet struck" while it is still the system's last large hit (-1 for none). `shields`: rows [slot, fromBin, untilBin, blocked, spared], at most one live per slot. `marks`: rows [slot, moon, bin, kind], kind 0 a crater and 1 a cloud scar, oldest first. */
export interface HandRecord {
  climate: number
  comet: number
  struck: number
  shields: readonly (readonly number[])[]
  marks: readonly (readonly number[])[]
}

export interface ReleaseOptions {
  guard?: number
  unbindMass?: number
  origin?: RogueOrigin
}

export type RogueOrigin = Pick<SystemRecord, 'ceiling' | 'originBornAt' | 'originMass'>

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
  /* The mass of the body, or for a remnant that of the star it was. */
  originMass: number
  id: number
  kind: number
  record: SystemRecord | undefined
}
