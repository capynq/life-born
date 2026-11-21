import { EventFeed } from '../ui/eventFeed'
import type { FeedWorld } from '../ui/feedPolicy'
import type { FocusTarget } from '../ui/feedTypes'
import { noSubject } from '../ui/feedTypes'
import type { KeyValueStorage } from '../ui/onboarding'
import type { Message } from '../ui/messages'
import { OverlayToasts, PlanetToasts, ToastPolicy, observedToasts, type ToastDisplay, type ToastSink } from '../ui/toastPolicy'
import type { FeedRecord } from '../worker/feed'
import type { FeedWiringPort } from './ports'

export interface FeedWiringDeps {
  ui: HTMLElement
  storage: KeyValueStorage
  cosmos: boolean
  display: ToastDisplay
  world: FeedWorld
  port: FeedWiringPort
}

export class FeedWiring {
  readonly feed: EventFeed
  readonly toasts: ToastSink
  readonly policy: ToastPolicy
  readonly planets: PlanetToasts
  readonly overlays: OverlayToasts
  private readonly deps: FeedWiringDeps

  constructor(deps: FeedWiringDeps) {
    this.deps = deps
    const port = deps.port
    this.toasts = observedToasts(
      deps.display,
      (message) => {
        this.feed.pushToast(message)
      },
      () => this.feed.isOpen || port.quiet(),
      () => port.speed(),
      undefined,
      (target) => {
        port.focus(target)
      },
    )
    this.feed = new EventFeed(deps.ui, deps.storage, deps.world, (entry) => {
      port.focus(entry)
    })
    this.policy = new ToastPolicy(deps.cosmos)
    this.planets = new PlanetToasts(deps.storage)
    this.overlays = new OverlayToasts(deps.storage)
  }

  intake(batch: readonly FeedRecord[]): void {
    this.feed.pushRecords(batch)
    this.deps.port.flushStories()
  }

  noteEvent(event: Parameters<ToastPolicy['onEvent']>[0], at: number, holeMass: number | undefined): void {
    this.toasts.push(placed(this.policy.onEvent(event, at, holeMass, this.deps.world), event))
    this.toasts.log(this.policy.logOnly(event, at))
  }
}

function placed(messages: Message[], event: { time: number; x?: unknown; y?: unknown }): Message[] {
  if (typeof event.x !== 'number' || typeof event.y !== 'number') {
    return messages
  }
  const where: FocusTarget = { subject: noSubject(), x: event.x, y: event.y, time: event.time }
  return messages.map((message) => (message.where === undefined ? { ...message, where } : message))
}
