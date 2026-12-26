import type { Lore } from '../../lore/lore'
import type { Cue, Place } from '../cue'
import { LINES, type Key, type Told } from '../hints.constants'
import { keyWay, mouseWay } from '../manner'
import { does } from './echo'
import { GROWS, JOINED_S, JOINS } from './echo.constants'

const named = (key: Key): string => `key/${key}`

/* The line of keys begins with the few that are needed now. Another joins, lit up for a moment, when it first can be of use, and one that was used or shown once stays. */
export class Joins {
  private place: Place = 'none'
  private had: ReadonlySet<Key> = new Set()
  private readonly fresh = new Map<Key, number>()

  constructor(private readonly lore: Pick<Lore, 'did' | 'times'>) {}

  private has(key: Key): boolean {
    const after = JOINS[key]
    return after === undefined || [named(key), ...after].some((act) => this.lore.times(act) > 0)
  }

  readonly line = (place: Place): readonly Told[] => (GROWS.has(place) ? LINES[place].filter(({ key }) => this.has(key)) : LINES[place])

  /* Those that came just now, and those that are `pressed`. */
  lit(pressed: ReadonlySet<Key>): ReadonlySet<Key> {
    return this.fresh.size === 0 ? pressed : new Set([...pressed, ...this.fresh.keys()])
  }

  private met(key: Key): void {
    if (JOINS[key] !== undefined && this.lore.times(named(key)) === 0) {
      this.lore.did(named(key))
    }
  }

  /* `cue`: the act that is shown now, with its keys. `offered`: all that can be done; E joins as soon as his hands can do one, before its film has waited its turn. */
  step(dt: number, place: Place, pressed: ReadonlySet<Key>, cue: Cue | null, offered: readonly Cue[] = []): void {
    pressed.forEach((key) => does(place, key) && this.met(key))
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
    const now = new Set(this.line(place).map((k) => k.key))
    if (place === this.place) {
      now.forEach((key) => !this.had.has(key) && this.fresh.set(key, JOINED_S))
    }
    this.place = place
    this.had = now
  }
}
