import type { ChronicleEntry } from '../galaxies/chronicle'
import type { GalaxyEvent } from '../galaxies/tracker'
import { isDiscFamily } from '../galaxies/morphology'
import { say, type Message } from './messages'
import type { FocusTarget } from './feedTypes'
import type { KeyValueStorage } from './onboarding'

export const TOAST_RATE_MS = 5000

const GALAXY_TOAST_PREFIX = 'lifeborn.galaxyToast.'
const GALAXY_FIRST_PREFIX = 'lifeborn.galaxyFirst.'

export type PlaceOf<K> = (key: K) => FocusTarget | undefined

function tagged(message: Message, place: FocusTarget | undefined, featured = false): Message {
  return { ...message, ...(featured ? { featured: true } : {}), ...(place === undefined ? {} : { where: place }) }
}

function scopedKey(prefix: string, universe: string, key: string): string {
  return universe === '' ? `${prefix}${key}` : `${prefix}${universe}.${key}`
}

export class GalaxyToasts {
  private readonly lastShown = new Map<string, number>()

  constructor(
    private readonly store: KeyValueStorage,
    private readonly universe = '',
  ) {}

  observe(events: readonly GalaxyEvent[], now: number, placeOf: PlaceOf<string> = () => undefined, first?: { name: string; more: number }): Message[] {
    const messages: Message[] = []
    if (first !== undefined) {
      const text = first.more > 0 ? say('firstGalaxies', first.name, first.more) : say('galaxyForms', first.name)
      messages.push(...this.once('formed', tagged(text, placeOf(first.name), true)))
    }
    for (const e of events) {
      if (e.type === 'formed') {
        if (first === undefined) {
          messages.push(...this.once('formed', tagged(say('galaxyForms', e.name), placeOf(e.name), true)))
        }
      } else if (e.type === 'merged') {
        const message = tagged(say('galaxyMerging', e.into, e.absorbed), placeOf(e.into))
        const first = this.once('merger', tagged(message, undefined, true))
        if (first.length > 0) {
          this.lastShown.set('merger', now)
          messages.push(...first)
        } else {
          messages.push(...this.limited('merger', now, message))
        }
      }
    }
    return messages
  }

  private once(key: string, message: Message): Message[] {
    const storageKey = scopedKey(GALAXY_TOAST_PREFIX, this.universe, key)
    if (this.store.get(storageKey) !== null) {
      return []
    }
    this.store.set(storageKey, 'shown')
    return [message]
  }

  private limited(key: string, now: number, message: Message): Message[] {
    const last = this.lastShown.get(key)
    if (last !== undefined && now - last < TOAST_RATE_MS) {
      return []
    }
    this.lastShown.set(key, now)
    return [message]
  }
}

interface GalaxyFirst {
  key: string
  message: Message
}

export function galaxyFirstOf(entry: ChronicleEntry): GalaxyFirst | undefined {
  if (entry.kind === 'type' && isDiscFamily(entry.to)) {
    return { key: 'disc', message: say('firstDisc', entry.name) }
  }
  if (entry.kind === 'merge') {
    return { key: 'merger', message: say('firstMerger', entry.name, entry.absorbed) }
  }
  if (entry.kind === 'core' && entry.awake) {
    return { key: 'quasar', message: say('firstQuasar', entry.name) }
  }
  return undefined
}

interface PendingFirst {
  key: string
  message: Message
}

/* A first that lands inside the 5 s gap waits in line with its own galaxy's name; a later galaxy of the same kind never takes its label. */
export class GalaxyFirstToasts {
  private lastShown = Number.NEGATIVE_INFINITY
  private readonly pending: PendingFirst[] = []

  constructor(
    private readonly store: KeyValueStorage,
    private readonly universe = '',
  ) {}

  observe(entries: readonly ChronicleEntry[], now: number, placeOf: PlaceOf<number> = () => undefined): Message[] {
    for (const entry of entries) {
      const first = galaxyFirstOf(entry)
      if (first === undefined || this.shown(first.key) || this.pending.some((p) => p.key === first.key)) {
        continue
      }
      this.pending.push({ key: first.key, message: tagged(first.message, placeOf(entry.uid)) })
    }
    const out: Message[] = []
    while (this.pending.length > 0 && now - this.lastShown >= TOAST_RATE_MS) {
      const next = this.pending.shift()
      if (next === undefined) {
        break
      }
      this.store.set(scopedKey(GALAXY_FIRST_PREFIX, this.universe, next.key), 'shown')
      this.lastShown = now
      out.push(next.message)
    }
    return out
  }

  private shown(key: string): boolean {
    return this.store.get(scopedKey(GALAXY_FIRST_PREFIX, this.universe, key)) !== null
  }
}
