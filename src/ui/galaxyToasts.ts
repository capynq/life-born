import type { ChronicleEntry } from '../galaxies/chronicle'
import type { GalaxyEvent } from '../galaxies/tracker'
import { isDiscFamily } from '../galaxies/morphology'
import { say, type Message } from './messages'
import type { FocusTarget } from './feedTypes'
import { GALAXY_FORMED_ONCE, galaxyFirstOnceKey, type OnceKeys } from './onceKeys'

export const TOAST_RATE_MS = 5000

export type PlaceOf<K> = (key: K) => FocusTarget | undefined

function tagged(message: Message, place: FocusTarget | undefined, featured = false): Message {
  return { ...message, ...(featured ? { featured: true } : {}), ...(place === undefined ? {} : { where: place }) }
}

export class GalaxyToasts {
  constructor(private readonly onces: OnceKeys) {}

  observe(events: readonly GalaxyEvent[], _now: number, placeOf: PlaceOf<string> = () => undefined, first?: { name: string; more: number }): Message[] {
    const messages: Message[] = []
    if (first !== undefined) {
      const text = first.more > 0 ? say('firstGalaxies', first.name, first.more) : say('galaxyForms', first.name)
      messages.push(...this.once(GALAXY_FORMED_ONCE, tagged(text, placeOf(first.name), true)))
    }
    for (const e of events) {
      if (e.type === 'formed' && first === undefined) {
        messages.push(...this.once(GALAXY_FORMED_ONCE, tagged(say('galaxyForms', e.name), placeOf(e.name), true)))
      }
    }
    return messages
  }

  private once(key: string, message: Message): Message[] {
    if (this.onces.has(key)) {
      return []
    }
    this.onces.add(key)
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

  constructor(private readonly onces: OnceKeys) {}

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
      this.onces.add(galaxyFirstOnceKey(next.key))
      this.lastShown = now
      out.push(next.message)
    }
    return out
  }

  private shown(key: string): boolean {
    return this.onces.has(galaxyFirstOnceKey(key))
  }
}
