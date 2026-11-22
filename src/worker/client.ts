import { VOID_CONTRAST_DEFAULT, WORLD_SCALE_DEFAULT } from '../config'
import type { Command } from '../engine/commands'
import type { SimEvent } from '../engine/events'
import type { MigrationReport } from '../engine/restoreTolerant'
import type { Fate } from '../features/fate'
import type { GalaxyModel, MetalsMode, PlanetsMode } from '../save/format'
import { FeedQueue, type FeedRecord } from './feed'
import { frameTransferables, type BlackHoleRule, type FrameData, type FrameStats, type FromWorker, type ResumeState, type ToWorker, type WorkerSave, type WorldParams } from './protocol'
import { openSimHost, startTickLoop, type TickLoop } from './simHost'

interface Transport {
  send(message: ToWorker, transfer: ArrayBuffer[]): void
  dispose(): void
}

type TransportFactory = (onMessage: (message: FromWorker) => void) => Transport

const EMPTY_STATS: FrameStats = { stepMs: 0, stepsThisTick: 0, busyMs: 0, steps: 0 }

export interface SimInitOptions {
  world?: WorldParams
  threads?: number
  spin?: number
  binaries?: boolean
  halos?: boolean
  smbh?: boolean
  keepBirthMass?: boolean
  envelopeEscapes?: boolean
  bhRule?: BlackHoleRule
  quasar?: boolean
  cosmos?: boolean
  fate?: Fate
  galaxy?: GalaxyModel
  planets?: PlanetsMode
  metals?: MetalsMode
}

export interface SimCreateOptions extends SimInitOptions {
  inline?: boolean
  resume?: ResumeState
  autosaveMs?: number
}

export function initMessage(seed: number, options: SimCreateOptions): Extract<ToWorker, { type: 'init' }> {
  return { type: 'init', seed, world: options.world ?? { scale: WORLD_SCALE_DEFAULT, voidContrast: VOID_CONTRAST_DEFAULT }, threads: options.threads, spin: options.spin, binaries: options.binaries, halos: options.halos, smbh: options.smbh, keepBirthMass: options.keepBirthMass, envelopeEscapes: options.envelopeEscapes, bhRule: options.bhRule, quasar: options.quasar, cosmos: options.cosmos, fate: options.fate, galaxy: options.galaxy, planets: options.planets, metals: options.metals, resume: options.resume, autosaveMs: options.autosaveMs }
}

function createWorkerTransport(init: Extract<ToWorker, { type: 'init' }>): TransportFactory {
  return (onMessage) => {
    const worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<FromWorker>) => {
      onMessage(event.data)
    }
    worker.postMessage(init, [])
    return {
      send(message, transfer) {
        worker.postMessage(message, transfer)
      },
      dispose() {
        worker.terminate()
      },
    }
  }
}

function createInlineTransport(init: Extract<ToWorker, { type: 'init' }>): TransportFactory {
  return (onMessage) => {
    const opened = openSimHost({ seed: init.seed, world: init.world, binaries: init.binaries, halos: init.halos, smbh: init.smbh, keepBirthMass: init.keepBirthMass, envelopeEscapes: init.envelopeEscapes, bhRule: init.bhRule, quasar: init.quasar, cosmos: init.cosmos, fate: init.fate, galaxy: init.galaxy, planets: init.planets, metals: init.metals, resume: init.resume, autosaveMs: init.autosaveMs })
    if (!opened.ok) {
      const reason = opened.reason
      queueMicrotask(() => {
        onMessage({ type: 'resumeFailed', reason })
      })
      return { send() {}, dispose() {} }
    }
    const { host } = opened
    const loop: TickLoop = startTickLoop(
      host,
      ({ frame, events, stats }) => {
        onMessage({ type: 'frame', frame, events, stats })
      },
      (save) => {
        onMessage({ type: 'saved', save })
      },
    )
    return {
      send(message) {
        host.handle(message)
      },
      dispose() {
        loop.stop()
      },
    }
  }
}

export class SimClient {
  static create(seed: number, options: SimCreateOptions = {}): SimClient {
    const init = initMessage(seed, options)
    if (!options.inline && typeof Worker !== 'undefined') {
      try {
        return new SimClient(seed, createWorkerTransport(init))
      } catch {
        return new SimClient(seed, createInlineTransport(init))
      }
    }
    return new SimClient(seed, createInlineTransport(init))
  }

  readonly seed: number
  latest: FrameData | null = null
  latestReceivedAt = 0
  stats: FrameStats = EMPTY_STATS
  onFrame: ((frame: FrameData) => void) | null = null
  onFeed: ((records: readonly FeedRecord[]) => void) | null = null
  onSave: ((save: WorkerSave) => void) | null = null
  onResumeFailed: ((reason: string) => void) | null = null
  onMigrated: ((report: MigrationReport) => void) | null = null

  private readonly transport: Transport
  private readonly queuedEvents: SimEvent[] = []
  private readonly feed = new FeedQueue()
  private disposed = false

  constructor(seed: number, createTransport: TransportFactory) {
    this.seed = seed
    this.transport = createTransport((message) => {
      this.receive(message)
    })
  }

  command(command: Command): void {
    this.transport.send({ type: 'command', command }, [])
  }

  setSpeed(speed: number): void {
    this.transport.send({ type: 'setSpeed', speed }, [])
  }

  drainEvents(): SimEvent[] {
    return this.queuedEvents.splice(0)
  }

  drainFeed(): FeedRecord[] {
    return this.feed.take()
  }

  peekFeed(): readonly FeedRecord[] {
    return this.feed.peek()
  }

  requestSave(): void {
    this.transport.send({ type: 'save' }, [])
  }

  setAutosave(ms: number): void {
    this.transport.send({ type: 'autosave', ms }, [])
  }

  dispose(): void {
    this.disposed = true
    this.transport.dispose()
  }

  private receive(message: FromWorker): void {
    if (this.disposed) {
      return
    }
    switch (message.type) {
      case 'frame':
        this.receiveFrame(message)
        return
      case 'saved':
        this.onSave?.(message.save)
        return
      case 'resumeFailed':
        this.dispose()
        this.onResumeFailed?.(message.reason)
        return
      case 'ready':
        if (message.migrated !== null) {
          this.onMigrated?.(message.migrated)
        }
        return
    }
  }

  private receiveFrame(message: Extract<FromWorker, { type: 'frame' }>): void {
    const previous = this.latest
    this.latest = message.frame
    this.latestReceivedAt = performance.now()
    this.stats = message.stats
    this.queuedEvents.push(...message.events)
    this.feed.push(message.frame.events)
    if (previous) {
      this.transport.send({ type: 'recycle', frame: previous }, frameTransferables(previous))
    }
    this.onFeed?.(message.frame.events)
    this.onFrame?.(message.frame)
  }
}
