import { lifeRowsOf, type LifeRow } from '../features/life/frame'
import { isPlanetLifeSlot } from '../systems/moons'
import type { LifeLoss } from '../ui/describeLife'

export const LIFE_INGEST_MS = 250

const SLOTS = 8
const UNDER_ICE = 2

/* A world's last setback heard while the page is open (a lifeFell event): the rung it stood on, the rung it fell to, why and when. Unlike a loss it is kept after life climbs again, so the card can say the ladder was broken once. */
export interface LifeFall extends LifeLoss {
  from: number
  to: number
}

export interface LifeTally {
  worlds: number
  ice: number
  minds: number
}

const keyOf = (hostId: number, slot: number): number => hostId * SLOTS + slot

/* A planet's key; -1 (no key) for a moon's or a rogue's slot, which would land on another host's planet. */
const planetKeyOf = (hostId: number, slot: number): number => (isPlanetLifeSlot(slot) ? keyOf(hostId, slot) : -1)

/* The sim's life table as the page reads it: one row per world that has ever been habitable, keyed by its host's body id and its planet index. A world's rung (0 for none) is read from the row; the sim does not keep that a world once had life after it lost it, so the loss is learned from the lifeFell events the page hears, for as long as the page is open. Moon and rogue rows (a life slot of 8 or more, LB-8 P2c) are kept apart, in `aliveWorlds`: a moon row shares its parent's host id, so no planet reader (rowOf, rungOf, lossOf, aliveRows, tally) ever sees one. */
export class LifeBook {
  private rows = new Map<number, LifeRow>()
  private alive: LifeRow[] = []
  private worlds: LifeRow[] = []
  private readonly losses = new Map<number, LifeLoss>()
  private readonly falls = new Map<number, LifeFall>()
  private nextAt = Number.NEGATIVE_INFINITY
  private stamp = 0

  /* Bumps whenever the rows were read again; a reader may cache its answer against it. */
  get version(): number {
    return this.stamp
  }

  get aliveRows(): readonly LifeRow[] {
    return this.alive
  }

  /* The moons and rogues with life, by their own life slot (systems/moons.ts: lifeSlotKind). */
  get aliveWorlds(): readonly LifeRow[] {
    return this.worlds
  }

  /* The next observe reads at once: an event has just said something the rows may not show yet. */
  forceRead(): void {
    this.nextAt = Number.NEGATIVE_INFINITY
  }

  /* Reads the frame's rows, at most once per LIFE_INGEST_MS of wall time. */
  observe(rows: ArrayLike<number> | undefined, at: number): boolean {
    if (at < this.nextAt) {
      return false
    }
    this.nextAt = at + LIFE_INGEST_MS
    this.load(lifeRowsOf(rows))
    return true
  }

  load(list: readonly LifeRow[]): void {
    const before = this.rows
    const rows = new Map<number, LifeRow>()
    const alive: LifeRow[] = []
    const worlds: LifeRow[] = []
    for (const row of list) {
      if (!isPlanetLifeSlot(row.slot)) {
        if (row.rung >= 1) {
          worlds.push(row)
        }
        continue
      }
      const key = keyOf(row.hostId, row.slot)
      rows.set(key, row)
      if (row.rung >= 1) {
        alive.push(row)
        this.losses.delete(key)
      } else if (row.mode !== 0 && before.get(key)?.mode === 0) {
        this.losses.delete(key)
      }
    }
    this.rows = rows
    this.alive = alive
    this.worlds = worlds
    this.stamp++
  }

  rowOf(hostId: number, slot: number): LifeRow | undefined {
    return this.rows.get(planetKeyOf(hostId, slot))
  }

  /* The rung a world's life stands on; 0 for none, or for a world the sim has no row for. */
  rungOf(hostId: number, slot: number): number {
    return this.rows.get(planetKeyOf(hostId, slot))?.rung ?? 0
  }

  lossOf(hostId: number, slot: number): LifeLoss | undefined {
    return this.losses.get(planetKeyOf(hostId, slot))
  }

  noteLoss(hostId: number, slot: number, loss: LifeLoss): void {
    if (isPlanetLifeSlot(slot)) {
      this.losses.set(keyOf(hostId, slot), loss)
    }
  }

  noteFall(hostId: number, slot: number, fall: LifeFall): void {
    if (isPlanetLifeSlot(slot)) {
      this.falls.set(keyOf(hostId, slot), fall)
    }
  }

  fallOf(hostId: number, slot: number): LifeFall | undefined {
    return this.falls.get(planetKeyOf(hostId, slot))
  }

  noteRise(hostId: number, slot: number): void {
    if (isPlanetLifeSlot(slot)) {
      this.losses.delete(keyOf(hostId, slot))
    }
  }

  /* The worlds with surface life, the worlds with life under ice (outside the habitable zone, so counted apart) and the minds on either, around the hosts in `members` (a galaxy's body ids; null for every host). A world with surface life counts only while the page's own habitability reading still lists its slot (`slotsOf`, the same reading behind the HABITABLE count it sits next to): the sim reads a host every few game-seconds, so a row can still show a spell that the page's reading has already ended, and the surface count can then never exceed the habitable count. */
  tally(members: ReadonlySet<number> | null, slotsOf: (hostId: number) => readonly number[] | undefined, out: LifeTally = { worlds: 0, ice: 0, minds: 0 }): LifeTally {
    out.worlds = 0
    out.ice = 0
    out.minds = 0
    for (const row of this.alive) {
      if (members !== null && !members.has(row.hostId)) {
        continue
      }
      if (row.mode === UNDER_ICE) {
        out.ice++
      } else if (slotsOf(row.hostId)?.includes(row.slot) === true) {
        out.worlds++
      } else {
        continue
      }
      if (row.rung === 7) {
        out.minds++
      }
    }
    return out
  }
}
