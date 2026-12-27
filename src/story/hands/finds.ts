import { Lore } from '../lore/lore'
import { Giftbook, type Fresh, type Given } from '../village/gifts'
import type { CleftPlace } from '../yonder/yonder'
import { copyOf, type StationKept } from '../station/kept'
import type { Thing } from './things/load'
import { isStrewn, isWorldly, Strewn, type Lying } from './things/strewn'
import { Trodden, type Stood } from './yard/trodden'

/* A ground she has come down on: the world and the cell of its map. `moon` is -1 for the planet itself. */
export interface GroundKey {
  sysId: number
  slot: number
  moon: number
  spot: number
}

/* What is gone from it, and the year its fruit last grew. */
interface Taken<T> extends GroundKey {
  ids: T
  grew?: number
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
  taken: Taken<number[]>[]
  wreck: WreckPlace | null
  /* The parts of the old ship that were looked at, and whether she was seen whole. */
  told: string[]
  known: boolean
  /* What the scanner has told of from space. */
  seen?: Seen[]
  /* The dark station here, and what is gone from it. */
  station?: StationKept
  /* Where the ground is broken open. */
  cleft?: CleftPlace
  /* Where the iron lies that is one on its whole world. */
  strewn?: Lying[]
  /* The grounds he stood on. */
  stood?: Stood[]
  /* What villages were given before he slept, and what since. */
  given?: Given
  fresh?: Fresh
  /* How often each has thanked him since. */
  thanked?: Readonly<Record<string, number>>
}

export const noFinds = (wreck: WreckPlace | null): FindsState => ({ taken: [], wreck, told: [], known: false })

const same = (a: GroundKey, b: GroundKey): boolean => a.sysId === b.sysId && a.slot === b.slot && a.moon === b.moon && a.spot === b.spot

/* What is one on its whole world is the same wherever it is seen from. */
const sameThing = (a: GroundKey, b: GroundKey, id: number): boolean => same(isWorldly(id) ? { ...a, spot: b.spot } : a, b)

/* What was found and taken, for as long as the story lasts: what is gone from a ground stays gone. */
export class Finds {
  private readonly taken: Taken<Set<number>>[]
  private readonly wreck: WreckPlace | null
  private readonly parts: Set<string>
  private readonly seen: Seen[]
  private readonly cleft: CleftPlace | undefined
  known: boolean
  station: StationKept | undefined
  readonly gifts: Giftbook
  readonly strewn: Strewn
  readonly trodden: Trodden

  constructor(kept: FindsState, readonly lore = new Lore()) {
    this.taken = kept.taken.map((k) => ({ ...k, ids: new Set(k.ids) }))
    this.wreck = kept.wreck === null ? null : { ...kept.wreck }
    this.parts = new Set(kept.told)
    this.known = kept.known
    this.strewn = new Strewn(kept.strewn)
    this.trodden = new Trodden(kept.stood)
    this.gifts = new Giftbook(kept.given, kept.fresh, kept.thanked)
    this.cleft = kept.cleft === undefined ? undefined : { ...kept.cleft }
    this.seen = (kept.seen ?? []).map((k) => ({ ...k }))
    this.station = kept.station === undefined ? undefined : copyOf(kept.station)
  }

  get state(): FindsState {
    const strewn = this.strewn.state
    const stood = this.trodden.state
    return {
      taken: this.taken.filter((k) => k.ids.size > 0).map((k) => ({ ...k, ids: [...k.ids].sort((a, b) => a - b) })),
      wreck: this.wreck === null ? null : { ...this.wreck },
      told: [...this.parts],
      known: this.known,
      seen: this.seen.map((k) => ({ ...k })),
      ...(this.station === undefined ? {} : { station: copyOf(this.station) }),
      ...(strewn === undefined ? {} : { strewn }),
      ...(stood === undefined ? {} : { stood }),
      ...this.gifts.state,
      ...(this.cleft === undefined ? {} : { cleft: { ...this.cleft } }),
    }
  }

  /* Her scanner has told what is there. */
  scan(slot: number | null, moon: number): void {
    if (!this.scanned(slot, moon)) {
      this.seen.push({ slot, moon })
    }
  }

  /* How much of this star was read. */
  get reads(): number {
    return this.seen.length
  }

  scanned(slot: number | null, moon: number): boolean {
    return this.seen.some((k) => k.slot === slot && k.moon === moon)
  }

  /* Where the old ship lies at this star. */
  get place(): Readonly<WreckPlace> | null {
    return this.wreck
  }

  /* Where the ground is broken open at this star. */
  get rift(): Readonly<CleftPlace> | null {
    return this.cleft ?? null
  }

  /* Her place on that world, for good, and that of the cleft with it where both are on one world. */
  lies(spot: number): void {
    const { wreck } = this
    if (wreck !== null && wreck.spot < 0) {
      wreck.spot = spot
      const cleft = this.cleftOn(wreck.slot, wreck.moon)
      if (cleft !== null) {
        cleft.spot = spot
      }
    }
  }

  get told(): ReadonlySet<string> {
    return this.parts
  }

  tell(part: string): void {
    this.parts.add(part)
  }

  /* The cell of the map to come down on so as to find what a world has: the old ship, or the cleft. Null where neither is, or her place is not known yet. */
  spotOn(slot: number, moon: number): number | null {
    const known = [this.wreck, this.cleft].find((k) => k?.slot === slot && k.moon === moon && k.spot >= 0)
    return known?.spot ?? null
  }

  cleftOn(slot: number, moon: number): CleftPlace | null {
    const { cleft } = this
    return cleft?.slot === slot && cleft.moon === moon ? cleft : null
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
    return this.taken.some((k) => k.ids.has(id) && sameThing(k, key, id))
  }

  take(key: GroundKey, id: number): void {
    if (id < 0) {
      return
    }
    this.strewn.drop(key, id)
    this.of(key).ids.add(id)
  }

  private of(key: GroundKey): Taken<Set<number>> {
    let known = this.taken.find((k) => same(k, key))
    if (known === undefined) {
      known = { ...key, ids: new Set() }
      this.taken.push(known)
    }
    return known
  }

  /* Whether more than `lasts` years went by there since fruit last grew: then it does now. */
  ripens(key: GroundKey, year: number, lasts: number): boolean {
    const ground = this.of(key)
    const ripe = year - (ground.grew ?? year) > lasts
    if (ripe || ground.grew === undefined) {
      ground.grew = year
    }
    return ripe
  }

  /* It is not gone any more. */
  frees(key: GroundKey, id: number): void {
    this.taken.filter((k) => sameThing(k, key, id)).forEach((k) => k.ids.delete(id))
  }

  /* It lies on that ground again, and the iron that is one on its world lies there for good. */
  back(key: GroundKey, thing: Thing): void {
    this.frees(key, thing.id)
    if (isStrewn(thing.id)) {
      this.strewn.put(key, thing)
    }
  }
}

/* The same after years in which nobody was there. */
export function aged(kept: FindsState): FindsState {
  const { given, fresh, thanked, ...rest } = kept
  if (fresh === undefined && thanked === undefined) {
    return kept
  }
  const gifts = new Giftbook(given, fresh)
  gifts.age()
  return { ...rest, ...gifts.state }
}
