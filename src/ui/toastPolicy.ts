import type { SimEvent } from '../engine/events'
import { Kind } from '../sim/bodies'
import type { Census } from './census'
import type { KeyValueStorage } from './onboarding'
import type { GalaxyEvent } from '../galaxies/tracker'

export const TOAST_RATE_MS = 5000
const STAR_MILESTONES: readonly number[] = [10, 50, 100, 250, 500, 1000]
const SUPERNOVA_MILESTONES: readonly number[] = [10, 50, 100]

export class ToastPolicy {
  private stars = 0
  private supernovae = 0
  private readonly announced = new Set<string>()
  private readonly lastShown = new Map<string, number>()

  onEvent(e: SimEvent, now: number): string[] {
    switch (e.type) {
      case 'bang':
        return this.limited('bang', now, 'The Big Bang — matter rushes outward')
      case 'inflationEnd':
        return this.limited('inflationEnd', now, 'Inflation ends — gravity takes over')
      case 'starBorn':
        return this.starBorn()
      case 'starCollision': {
        const messages = this.limited('starCollision', now, 'Two stars collided — dust scattered')
        if (e.remnantKind === Kind.BlackHole) {
          messages.push(...this.limited('blackHole', now, 'A black hole is born'))
        }
        return messages
      }
      case 'capGrew':
        return this.limited('capGrew', now, `Dust cap grew to ${e.cap}`)
      case 'starDied':
        return this.starDied(e)
    }
    return []
  }

  onCensus(census: Census): string[] {
    return census.giant ? this.once('redGiant', 'A star is swelling into a red giant') : []
  }

  private starBorn(): string[] {
    this.stars++
    if (this.stars === 1) {
      return ['First star ignited']
    }
    if (STAR_MILESTONES.includes(this.stars)) {
      return [`${this.stars} stars have been born`]
    }
    return []
  }

  private starDied(e: Extract<SimEvent, { type: 'starDied' }>): string[] {
    const messages: string[] = []
    if (e.supernova) {
      this.supernovae++
      messages.push(...this.once('supernova', 'Supernova! A massive star exploded'))
      if (SUPERNOVA_MILESTONES.includes(this.supernovae)) {
        messages.push(`${this.supernovae} supernovae so far`)
      }
    }
    if (e.end === 'whiteDwarf') {
      messages.push(...this.once('whiteDwarf', 'A star faded into a white dwarf'))
    } else if (e.end === 'neutronStar') {
      messages.push(...this.once('pulsar', 'A pulsar is born'))
    } else if (e.end === 'blackHole') {
      messages.push(...this.once('stellarBlackHole', 'A dying star collapsed into a black hole'))
    }
    return messages
  }

  private once(key: string, message: string): string[] {
    if (this.announced.has(key)) {
      return []
    }
    this.announced.add(key)
    return [message]
  }

  private limited(key: string, now: number, message: string): string[] {
    const last = this.lastShown.get(key)
    if (last !== undefined && now - last < TOAST_RATE_MS) {
      return []
    }
    this.lastShown.set(key, now)
    return [message]
  }
}

export interface PlanetObservation {
  systemVisible: boolean
  habitableVisible: boolean
  lavaVisible: boolean
}

interface PlanetToast {
  id: string
  visible: keyof PlanetObservation
  text: string
}

const PLANET_TOAST_PREFIX = 'lifeborn.planetToast.'
const PLANET_TOASTS: readonly PlanetToast[] = [
  {
    id: 'system',
    visible: 'systemVisible',
    text: 'A planetary system — the green band is where water can stay liquid',
  },
  {
    id: 'habitable',
    visible: 'habitableVisible',
    text: 'A temperate world in the habitable zone — a place life could start',
  },
  { id: 'lava', visible: 'lavaVisible', text: 'A lava world, scorched by its star' },
]

export class PlanetToasts {
  private readonly queue: PlanetToast[] = []

  constructor(private readonly store: KeyValueStorage) {}

  observe(o: PlanetObservation): string[] {
    for (const toast of PLANET_TOASTS) {
      if (o[toast.visible] && !this.queue.includes(toast) && !this.announced(toast)) {
        this.queue.push(toast)
      }
    }
    let next = this.queue.shift()
    while (next !== undefined && this.announced(next)) {
      next = this.queue.shift()
    }
    if (next === undefined) {
      return []
    }
    this.store.set(PLANET_TOAST_PREFIX + next.id, 'shown')
    return [next.text]
  }

  private announced(toast: PlanetToast): boolean {
    return this.store.get(PLANET_TOAST_PREFIX + toast.id) !== null
  }
}

const GALAXY_TOAST_PREFIX = 'lifeborn.galaxyToast.'

export class GalaxyToasts {
  private readonly lastShown = new Map<string, number>()

  constructor(private readonly store: KeyValueStorage) {}

  observe(events: readonly GalaxyEvent[], now: number): string[] {
    const messages: string[] = []
    for (const e of events) {
      if (e.type === 'formed') {
        messages.push(...this.once('formed', `A galaxy has formed — ${e.name}`))
      } else if (e.type === 'merged') {
        const text = `${e.into} and ${e.absorbed} are merging`
        const first = this.once('merger', text)
        if (first.length > 0) {
          this.lastShown.set('merger', now)
          messages.push(...first)
        } else {
          messages.push(...this.limited('merger', now, text))
        }
      } else {
        messages.push(...this.limited('dispersed', now, `${e.name} has dispersed`))
      }
    }
    return messages
  }

  private once(key: string, message: string): string[] {
    const storageKey = GALAXY_TOAST_PREFIX + key
    if (this.store.get(storageKey) !== null) {
      return []
    }
    this.store.set(storageKey, 'shown')
    return [message]
  }

  private limited(key: string, now: number, message: string): string[] {
    const last = this.lastShown.get(key)
    if (last !== undefined && now - last < TOAST_RATE_MS) {
      return []
    }
    this.lastShown.set(key, now)
    return [message]
  }
}

const OVERLAY_TOAST_KEY = 'lifeborn.overlayToast'
const OVERLAY_TOAST_TEXT = 'Green rings mark stars with habitable worlds'

export class OverlayToasts {
  constructor(private readonly store: KeyValueStorage) {}

  onEnabled(): string[] {
    if (this.store.get(OVERLAY_TOAST_KEY) !== null) {
      return []
    }
    this.store.set(OVERLAY_TOAST_KEY, 'shown')
    return [OVERLAY_TOAST_TEXT]
  }
}

export interface ToastSink {
  push(messages: readonly string[]): void
}

export function observedToasts(toasts: ToastSink, observe: (message: string) => void): ToastSink {
  return {
    push(messages) {
      for (const message of messages) {
        observe(message)
      }
      toasts.push(messages)
    },
  }
}
