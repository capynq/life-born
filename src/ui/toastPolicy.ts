import type { SimEvent } from '../engine/events'
import { Kind } from '../sim/bodies'
import type { Census } from './census'
import type { KeyValueStorage } from './onboarding'
import type { GalaxyEvent } from '../galaxies/tracker'
import type { ChronicleEntry } from '../galaxies/chronicle'
import { isDiscFamily } from '../galaxies/morphology'
import type { TidalFields } from '../features/binaries'
import { isDisruption } from '../systems/pairDisplay'
import { say, type Message } from './messages'
import type { BookChange, StoryKind } from '../names/book'

type StoryLineKey =
  | 'yourStarGiant'
  | 'yourStarRemnant'
  | 'yourStarSupernova'
  | 'yourStarNova'
  | 'yourStarAbsorbs'
  | 'yourStarMerged'
  | 'yourStarScattered'
  | 'yourStarSwallowed'
  | 'yourStarTorn'
  | 'yourStarRunaway'
  | 'yourStarHeart'
  | 'yourStarLost'

const STORY_LINE: Record<Exclude<StoryKind, 'adopted'>, StoryLineKey> = {
  giant: 'yourStarGiant',
  whiteDwarf: 'yourStarRemnant',
  neutronStar: 'yourStarRemnant',
  blackHole: 'yourStarRemnant',
  supernova: 'yourStarSupernova',
  typeIa: 'yourStarSupernova',
  absorbed: 'yourStarAbsorbs',
  nova: 'yourStarNova',
  pairSplit: 'yourStarRunaway',
  runaway: 'yourStarRunaway',
  heart: 'yourStarHeart',
  mergedInto: 'yourStarMerged',
  scattered: 'yourStarScattered',
  swallowed: 'yourStarSwallowed',
  torn: 'yourStarTorn',
  lost: 'yourStarLost',
}

export function storyMessage(change: BookChange): Message {
  const kind = change.story.kind
  if (kind === 'adopted') {
    return say('starAdopted', change.name)
  }
  return say(STORY_LINE[kind], change.story.text)
}

export function storyMessages(changes: readonly BookChange[]): Message[] {
  return changes.map((change) => storyMessage(change))
}

export interface HoleNames {
  galaxyNameOfBody(id: number): string | undefined
}

export const TOAST_RATE_MS = 5000
export const MERGE_HOLE_RATE_MS = 60000

export interface ToastPolicyState {
  announced: string[]
}

export class ToastPolicy {
  private readonly announced = new Set<string>()
  private readonly lastShown = new Map<string, number>()

  constructor(private readonly cosmos = false) {}

  exportState(): ToastPolicyState {
    return { announced: [...this.announced] }
  }

  importState(state: ToastPolicyState): void {
    this.announced.clear()
    for (const key of state.announced) {
      this.announced.add(key)
    }
  }

  onEvent(e: SimEvent, now: number, holeMass?: number, names?: HoleNames): Message[] {
    switch (e.type) {
      case 'holesMerged': {
        if (!e.central) {
          return []
        }
        const a = names?.galaxyNameOfBody(e.keepId)
        const b = names?.galaxyNameOfBody(e.lostId)
        return this.limited('centralHolesMerge', now, say('centralHolesMerge', a, b))
      }
      case 'nova':
        return this.once('firstNova', say('firstNova'))
      case 'typeIa':
        return this.limited('typeIa', now, say('typeIa'))
      case 'remnantCollapsed':
        return this.limited('remnantCollapsed', now, say('remnantCollapsed'))
      case 'blackHoleCapture':
        return isDisruption((e as Partial<TidalFields>).tidal, holeMass) ? this.once('firstTidal', say('firstTidal')) : []
      case 'starCollision': {
        const messages = this.once('starCollision', say('starCollision'))
        if (e.remnantKind === Kind.BlackHole) {
          messages.push(...this.limited('mergeBlackHole', now, say('mergeBlackHole'), MERGE_HOLE_RATE_MS))
        }
        return messages
      }
      case 'starDied':
        return this.starDied(e)
    }
    return []
  }

  logOnly(e: SimEvent, now: number): Message[] {
    switch (e.type) {
      case 'bang':
        return this.limited('bang', now, say(this.cosmos ? 'cosmosBang' : 'bang'))
      case 'inflationEnd':
        return this.limited('inflationEnd', now, say('inflationEnd'))
    }
    return []
  }

  onPairs(frame: { count: number; pairStage: ArrayLike<number> }): Message[] {
    if (this.announced.has('firstBinary')) {
      return []
    }
    for (let i = 0; i < frame.count; i++) {
      if (frame.pairStage[i] > 0) {
        return this.once('firstBinary', say('firstBinary'))
      }
    }
    return []
  }

  onCensus(census: Census): Message[] {
    return census.giant ? this.once('redGiant', say('redGiant')) : []
  }

  private starDied(e: Extract<SimEvent, { type: 'starDied' }>): Message[] {
    const messages: Message[] = []
    if (e.supernova) {
      messages.push(...this.once('supernova', say('supernova')))
    }
    if (e.end === 'whiteDwarf') {
      messages.push(...this.once('whiteDwarf', say('whiteDwarf')))
    } else if (e.end === 'neutronStar') {
      messages.push(...this.once('pulsar', say('pulsar')))
    } else if (e.end === 'blackHole') {
      messages.push(...this.once('stellarBlackHole', say('stellarBlackHole')))
    }
    return messages
  }

  private once(key: string, message: Message): Message[] {
    if (this.announced.has(key)) {
      return []
    }
    this.announced.add(key)
    return [message]
  }

  private limited(key: string, now: number, message: Message, rateMs = TOAST_RATE_MS): Message[] {
    const last = this.lastShown.get(key)
    if (last !== undefined && now - last < rateMs) {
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
  key: 'planetarySystem' | 'temperateHabitable' | 'lavaWorld'
}

const PLANET_TOAST_PREFIX = 'lifeborn.planetToast.'
const PLANET_TOASTS: readonly PlanetToast[] = [
  { id: 'system', visible: 'systemVisible', key: 'planetarySystem' },
  { id: 'habitable', visible: 'habitableVisible', key: 'temperateHabitable' },
  { id: 'lava', visible: 'lavaVisible', key: 'lavaWorld' },
]

export class PlanetToasts {
  private readonly queue: PlanetToast[] = []

  constructor(private readonly store: KeyValueStorage) {}

  observe(o: PlanetObservation): Message[] {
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
    return [say(next.key)]
  }

  private announced(toast: PlanetToast): boolean {
    return this.store.get(PLANET_TOAST_PREFIX + toast.id) !== null
  }
}

const GALAXY_TOAST_PREFIX = 'lifeborn.galaxyToast.'

export class GalaxyToasts {
  private readonly lastShown = new Map<string, number>()

  constructor(private readonly store: KeyValueStorage) {}

  observe(events: readonly GalaxyEvent[], now: number): Message[] {
    const messages: Message[] = []
    for (const e of events) {
      if (e.type === 'formed') {
        messages.push(...this.once('formed', say('galaxyForms', e.name)))
      } else if (e.type === 'merged') {
        const message = say('galaxyMerging', e.into, e.absorbed)
        const first = this.once('merger', message)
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
    const storageKey = GALAXY_TOAST_PREFIX + key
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

const GALAXY_FIRST_PREFIX = 'lifeborn.galaxyFirst.'

interface GalaxyFirst {
  key: string
  message: Message
}

function galaxyFirstOf(entry: ChronicleEntry): GalaxyFirst | undefined {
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

export class GalaxyFirstToasts {
  private lastShown = Number.NEGATIVE_INFINITY

  constructor(private readonly store: KeyValueStorage) {}

  observe(entries: readonly ChronicleEntry[], now: number): Message[] {
    const messages: Message[] = []
    for (const entry of entries) {
      const first = galaxyFirstOf(entry)
      if (first === undefined) {
        continue
      }
      const storageKey = GALAXY_FIRST_PREFIX + first.key
      if (this.store.get(storageKey) !== null || now - this.lastShown < TOAST_RATE_MS) {
        continue
      }
      this.store.set(storageKey, 'shown')
      this.lastShown = now
      messages.push(first.message)
    }
    return messages
  }
}

const OVERLAY_TOAST_KEY = 'lifeborn.overlayToast'

export class OverlayToasts {
  constructor(private readonly store: KeyValueStorage) {}

  onEnabled(): Message[] {
    if (this.store.get(OVERLAY_TOAST_KEY) !== null) {
      return []
    }
    this.store.set(OVERLAY_TOAST_KEY, 'shown')
    return [say('overlayRings')]
  }
}

export const ROUTINE_TOAST_GAP_MS = 6000
export const CALM_SPEED_MAX = 8
const FEATURED_KEY = /^first|^yourStar|^starAdopted$|^fate/

export function isFeaturedMessage(message: Message): boolean {
  return FEATURED_KEY.test(message.key)
}

export class ToastPacer {
  private lastRoutine = Number.NEGATIVE_INFINITY

  admit(messages: readonly Message[], now: number, speed: number): Message[] {
    const shown: Message[] = []
    for (const message of messages) {
      if (isFeaturedMessage(message)) {
        shown.push(message)
        continue
      }
      if (speed > CALM_SPEED_MAX || now - this.lastRoutine < ROUTINE_TOAST_GAP_MS) {
        continue
      }
      this.lastRoutine = now
      shown.push(message)
    }
    return shown
  }
}

export interface ToastDisplay {
  push(messages: readonly string[], onClick?: () => void): void
  hint?(text: string): void
}

export interface ToastSink {
  push(messages: readonly Message[], onClick?: () => void): void
  log(messages: readonly Message[]): void
  hint(text: string): void
}

export function observedToasts(
  display: ToastDisplay,
  observe: (message: Message) => void,
  logOpen: () => boolean,
  speed: () => number,
  now: () => number = () => performance.now(),
): ToastSink {
  const pacer = new ToastPacer()
  return {
    push(messages, onClick) {
      for (const message of messages) {
        observe(message)
      }
      if (!logOpen()) {
        const shown = pacer.admit(messages, now(), speed())
        if (shown.length > 0) {
          display.push(shown.map((message) => message.text), onClick)
        }
      }
    },
    log(messages) {
      for (const message of messages) {
        observe(message)
      }
    },
    hint(text) {
      if (display.hint) {
        display.hint(text)
        return
      }
      display.push([text])
    },
  }
}
