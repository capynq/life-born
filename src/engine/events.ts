import type { HaloEncounter, HalosMerged, HolesMerged } from '../features/smbh'

export interface EventMap {
  bang: { count: number }
  inflationEnd: Record<never, never>
  holesMerged: HolesMerged
  haloEncounter: HaloEncounter
  halosMerged: HalosMerged
}

export type EventType = keyof EventMap

export type SimEvent = {
  [K in EventType]: { type: K; time: number } & EventMap[K]
}[EventType]

type Handler<K extends EventType> = (event: Extract<SimEvent, { type: K }>) => void

export class EventBus {
  private pending: SimEvent[] = []
  private subscribers = new Map<EventType, Set<(event: SimEvent) => void>>()

  constructor(private readonly clock: () => number) {}

  emit<K extends EventType>(type: K, payload: EventMap[K]): void {
    const event = { type, time: this.clock(), ...payload } as unknown as Extract<SimEvent, { type: K }>
    this.pending.push(event)
    const handlers = this.subscribers.get(type)
    if (handlers) {
      for (const handler of [...handlers]) {
        handler(event)
      }
    }
  }

  on<K extends EventType>(type: K, handler: Handler<K>): () => void {
    let handlers = this.subscribers.get(type)
    if (!handlers) {
      handlers = new Set()
      this.subscribers.set(type, handlers)
    }
    const wrapped = handler as (event: SimEvent) => void
    handlers.add(wrapped)
    return () => {
      handlers.delete(wrapped)
    }
  }

  drain(): SimEvent[] {
    const events = this.pending
    this.pending = []
    return events
  }

  get size(): number {
    return this.pending.length
  }

  clear(): void {
    this.pending = []
  }
}
