import type { Lore } from '../../lore/lore'
import type { Cue, Place } from '../cue'
import { LINES, type Key, type Told } from '../hints.constants'
import { keyWay, mouseWay } from '../manner'
import { covers, does } from './echo'
import { FEW, GROWS, JOINED_S, JOINS, SERVES } from './echo.constants'

const named = (key: Key): string => `key/${key}`

/* The few keys of the line: those that serve where he is, and of these first the ones he does not know well. A key first joins, lit up for a moment, when it can be of use, or when it was pressed or shown. All work all the same. */
export class Joins {
  private place: Place = 'none'
  private had: ReadonlySet<Key> = new Set()
  private was: ReadonlySet<Key> = new Set()
  private readonly fresh = new Map<Key, number>()
  /* What there is something for just now, and for how much longer it is said. */
  private readonly serve = new Map<Key, number>()

  constructor(private readonly lore: Pick<Lore, 'did' | 'times'>) {}

  private has(place: Place, key: Key): boolean {
    const after = GROWS.has(place) ? JOINS[key] : undefined
    return after === undefined || [named(key), ...after].some((act) => this.lore.times(act) > 0)
  }

  private serves(place: Place, key: Key): boolean {
    const places = SERVES[key]
    return places === undefined || places.includes(place) || this.serve.has(key)
  }

  readonly line = (place: Place): readonly Told[] => {
    const all = LINES[place].filter(({ key }) => this.has(place, key) && this.serves(place, key))
    const well = ({ key }: Told): number => (this.lore.times(named(key)) >= FEW.well ? 1 : 0)
    const few = new Set([...all].sort((a, b) => well(a) - well(b)).slice(0, FEW.most))
    return all.filter((k) => few.has(k))
  }

  /* Those that came just now, and those that are `pressed`. */
  lit(pressed: ReadonlySet<Key>): ReadonlySet<Key> {
    return this.fresh.size === 0 ? pressed : new Set([...pressed, ...this.fresh.keys()])
  }

  private met(key: Key): void {
    if (JOINS[key] !== undefined && this.lore.times(named(key)) === 0) {
      this.lore.did(named(key))
    }
  }

  /* A key went down that does something here. */
  private used(place: Place, key: Key): void {
    const name = named(LINES[place].find((k) => covers(k.key, key))?.key ?? key)
    if (this.lore.times(name) < FEW.well) {
      this.lore.did(name)
    }
  }

  /* `cue`: the act that is shown now, with its keys. `offered`: all that can be done; E joins as soon as his hands can do one, before its film has waited its turn. */
  step(dt: number, place: Place, pressed: ReadonlySet<Key>, cue: Cue | null, offered: readonly Cue[] = []): void {
    if (place !== this.place) {
      this.serve.clear()
    }
    pressed.forEach((key) => !this.was.has(key) && does(place, key) && this.used(place, key))
    this.was = pressed
    this.serve.forEach((s, key) => (s > dt ? this.serve.set(key, s - dt) : this.serve.delete(key)))
    for (const k of cue === null ? offered : [...offered, cue]) {
      if (k.far !== true) {
        this.serve.set(keyWay(k).key, FEW.stays)
      }
    }
    if (offered.some((k) => keyWay(k).key === 'e')) {
      this.met('e')
    }
    if (cue !== null) {
      for (const { key, and = key } of [mouseWay(cue), keyWay(cue)]) {
        this.met(key)
        this.met(and)
      }
    }
    this.fresh.forEach((s, key) => (s > dt ? this.fresh.set(key, s - dt) : this.fresh.delete(key)))
    const now = new Set(LINES[place].filter((k) => this.has(place, k.key)).map((k) => k.key))
    if (place === this.place) {
      now.forEach((key) => !this.had.has(key) && this.fresh.set(key, JOINED_S))
    }
    this.place = place
    this.had = now
  }
}
