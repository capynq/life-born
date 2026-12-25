import { Lore } from '../lore/lore'

/* A ground she has come down on: the world and the cell of its map. `moon` is -1 for the planet itself. */
export interface GroundKey {
  sysId: number
  slot: number
  moon: number
  spot: number
}

/* Where the old ship lies. Its cell of the map is -1 until her world was seen from near. */
export interface WreckPlace {
  slot: number
  moon: number
  spot: number
}

/* A world of this star, or the star itself. */
export interface Seen {
  /* Null is the star. */
  slot: number | null
  moon: number
}

/* What a save keeps of all she found. */
export interface FindsState {
  taken: (GroundKey & { ids: number[] })[]
  wreck: WreckPlace | null
  /* The parts of the old ship that were looked at, and whether she was seen whole. */
  told: string[]
  known: boolean
  /* What the scanner has told of from space. */
  seen?: Seen[]
}

export const noFinds = (wreck: WreckPlace | null): FindsState => ({ taken: [], wreck, told: [], known: false })

const same = (a: GroundKey, b: GroundKey): boolean => a.sysId === b.sysId && a.slot === b.slot && a.moon === b.moon && a.spot === b.spot

/* What was found and taken, for as long as the story lasts: what is gone from a ground stays gone. */
export class Finds {
  private readonly taken: (GroundKey & { ids: Set<number> })[]
  private readonly wreck: WreckPlace | null
  private readonly parts: Set<string>
  private readonly seen: Seen[]
  known: boolean

  constructor(kept: FindsState, readonly lore = new Lore()) {
    this.taken = kept.taken.map((k) => ({ ...k, ids: new Set(k.ids) }))
    this.wreck = kept.wreck === null ? null : { ...kept.wreck }
    this.parts = new Set(kept.told)
    this.known = kept.known
    this.seen = (kept.seen ?? []).map((k) => ({ ...k }))
  }

  get state(): FindsState {
    return {
      taken: this.taken.filter((k) => k.ids.size > 0).map((k) => ({ ...k, ids: [...k.ids].sort((a, b) => a - b) })),
      wreck: this.wreck === null ? null : { ...this.wreck },
      told: [...this.parts],
      known: this.known,
      seen: this.seen.map((k) => ({ ...k })),
    }
  }

  /* Her scanner has told what is there. */
  scan(slot: number | null, moon: number): void {
    if (!this.scanned(slot, moon)) {
      this.seen.push({ slot, moon })
    }
  }

  scanned(slot: number | null, moon: number): boolean {
    return this.seen.some((k) => k.slot === slot && k.moon === moon)
  }

  /* Where the old ship lies at this star. */
  get place(): Readonly<WreckPlace> | null {
    return this.wreck
  }

  /* Her place on that world, for good. */
  lies(spot: number): void {
    if (this.wreck !== null && this.wreck.spot < 0) {
      this.wreck.spot = spot
    }
  }

  get told(): ReadonlySet<string> {
    return this.parts
  }

  tell(part: string): void {
    this.parts.add(part)
  }

  /* The cell of the map to come down on so as to find the old ship there; null where she does not lie, or her world was never near. */
  wreckSpot(slot: number, moon: number): number | null {
    const { wreck } = this
    return wreck !== null && wreck.slot === slot && wreck.moon === moon && wreck.spot >= 0 ? wreck.spot : null
  }

  /* Whether the old ship lies on this ground: without a place of her own yet, on the first ground of her world. */
  hasWreck(key: GroundKey): boolean {
    const { wreck } = this
    if (wreck === null || wreck.slot !== key.slot || wreck.moon !== key.moon) {
      return false
    }
    this.lies(key.spot)
    return wreck.spot === key.spot
  }

  gone(key: GroundKey, id: number): boolean {
    return this.taken.some((k) => same(k, key) && k.ids.has(id))
  }

  take(key: GroundKey, id: number): void {
    if (id < 0) {
      return
    }
    const known = this.taken.find((k) => same(k, key))
    if (known === undefined) {
      this.taken.push({ ...key, ids: new Set([id]) })
    } else {
      known.ids.add(id)
    }
  }

  /* It lies on that ground again. */
  back(key: GroundKey, id: number): void {
    this.taken.find((k) => same(k, key))?.ids.delete(id)
  }
}
