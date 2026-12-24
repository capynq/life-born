import type { SystemCraft } from '../trafficTypes'
import { BEGUN, DONE, ROW_BUILD_SHARE, SLIPS, SLIP_YEARS } from './yards.constants'

/* Where a people has a yard and what stands in it (LB-143, step 9): only what the sim holds. A swarm that grows has builders leaving, so each is put together in the time to its own departure. A colony ship is not known of before it leaves, so its big slip stands open: only a launch from this very system puts it there. */

export interface YardSite {
  /* The world it hangs by, -1 for the one the builders of a swarm leave from. */
  slot: number
  civ: number
  hue: number
  /* The builders' slips and the big one, each null where there is none. */
  swarm: Stay | null
  big: Stay | null
}

/* The seconds of the stations' clock at which something came and went; -Infinity and Infinity for what was there from the first and stays. */
export interface Stay {
  came: number
  left: number
  /* The seconds it takes to come, where that is not EASE_S. */
  over?: number
}

/* What stands where by the facts of now. */
export interface YardPlan extends Pick<YardSite, 'slot' | 'civ' | 'hue'> {
  swarm: boolean
  big: boolean
}

/* The last launch of a colony ship from a system: whose, from which world, and when. */
export interface Launch {
  civ: number
  hue: number
  slot: number
  year: number
}

export const slipStands = (launch: Launch | undefined, year: number): boolean => launch !== undefined && launch.slot >= 0 && launch.year <= year && year - launch.year < SLIP_YEARS

const NO_YARDS: readonly YardPlan[] = []

/* The yards of one system: one where a people both builds a swarm and sent a ship from the same world, and never two over one. */
export function yardsOf(craft: Pick<SystemCraft, 'builders' | 'builderCiv' | 'builderHue' | 'builderSeat'> | undefined, launch: Launch | undefined, year: number): readonly YardPlan[] {
  const swarm = craft !== undefined && craft.builders > 0
  const big = slipStands(launch, year)
  if (!swarm && !big) {
    return NO_YARDS
  }
  const out: YardPlan[] = []
  const together = swarm && launch?.slot === craft.builderSeat
  const joined = together && big && launch?.civ === craft.builderCiv
  if (swarm) {
    out.push({ slot: craft.builderSeat, civ: craft.builderCiv, hue: craft.builderHue, swarm, big: joined })
  }
  if (launch !== undefined && big && !together) {
    out.push({ slot: launch.slot, civ: launch.civ, hue: launch.hue, swarm: false, big })
  }
  return out
}

/* How far a hull is, 0 to 1, `since` after its slip fell empty and `left` before it leaves. */
export function builtOf(since: number, left: number): number {
  const all = since + left
  const t = all > 0 ? since / all : 0
  return Math.min(1, Math.max(0, (t - BEGUN) / (DONE - BEGUN)))
}

/* The slip of the `i`th craft that share an even place on the lane: its level there. */
export const slipOfRung = (i: number): number => Math.min(SLIPS - 1, i === 0 ? 0 : 32 - Math.clz32(i))
export const slipOfTrip = (id: number): number => ((id % SLIPS) + SLIPS) % SLIPS

/* What stands in one slip. */
export interface Slip {
  /* How far the slip itself has come in, 0 to 1. */
  share: number
  built: number
  purpose: number
  /* The drawn length of the very ship that leaves. */
  len: number
}

interface Next extends Slip {
  since: number
  left: number
}

/* The next ship of each slip, gathered from the craft of the builders' lane as they are drawn. */
export class SlipBook {
  private readonly slips: Next[] = Array.from({ length: SLIPS }, () => ({ share: 0, built: 0, purpose: 0, len: 0, since: Infinity, left: Infinity }))

  begin(): void {
    for (const s of this.slips) {
      s.share = 0
      s.built = 0
      s.since = Infinity
      s.left = Infinity
    }
  }

  /* One craft of the lane: `since` it left last and `left` until it leaves again, in trips; its next ship's purpose and length. */
  see(slip: number, share: number, since: number, left: number, purpose: number, len: number): void {
    const s = this.slips[slip]
    s.share = Math.max(s.share, share)
    s.since = Math.min(s.since, since)
    if (left < s.left) {
      s.left = left
      s.purpose = purpose
      s.len = len
    }
    s.built = builtOf(s.since, s.left)
  }

  /* The slip of the lane's `i`th craft stands by `share`, whatever flies from it. */
  open(i: number, share: number): void {
    const s = this.slips[slipOfRung(i)]
    s.share = Math.max(s.share, share)
  }

  /* One real trip, at world year `year`. */
  seeTrip(trip: { id: number; depart: number; arrive: number }, year: number, purpose: number, len: number): void {
    const s = this.slips[slipOfTrip(trip.id)]
    if (trip.depart <= year) {
      s.since = Math.min(s.since, year - trip.depart)
    } else if (trip.depart - year < s.left) {
      s.left = trip.depart - year
      s.purpose = purpose
      s.len = len
    }
    const before = s.left === Infinity ? 0 : ROW_BUILD_SHARE * (trip.arrive - trip.depart) - s.left
    s.built = s.left === Infinity || before <= 0 ? 0 : builtOf(Math.min(s.since, before), s.left)
  }

  all(): readonly Slip[] {
    return this.slips
  }
}
