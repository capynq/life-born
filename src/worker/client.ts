import { VOID_CONTRAST_DEFAULT, WORLD_SCALE_DEFAULT } from '../config'
import type { Command } from '../engine/commands'
import type { SimEvent } from '../engine/events'
import type { MigrationReport } from '../engine/restoreTolerant'
import type { Fate } from '../features/fate'
import type { HandPreview } from '../features/hand/preview'
import { FeedQueue, type FeedRecord } from './feed'
import { frameTransferables, type FrameData, type FrameStats, type FromWorker, type ResumeState, type ToWorker, type WorkerSave, type WorldParams } from './protocol'
import { openSimHost, startTickLoop, type TickLoop } from './simHost'
import { SwarmTablesStore } from './swarmTables'
import { WorldTablesStore } from './worldTables'

interface Transport {
  send(message: ToWorker, transfer: ArrayBuffer[]): void
  dispose(): void
}

type TransportFactory = (onMessage: (message: FromWorker) => void) => Transport

const EMPTY_STATS: FrameStats = { stepMs: 0, stepsThisTick: 0 }

export interface SimInitOptions {
  world?: WorldParams
  threads?: number
  spin?: number
  fate?: Fate
}

export interface SimCreateOptions extends SimInitOptions {
  inline?: boolean
  resume?: ResumeState
  autosaveMs?: number
}

export function initMessage(seed: number, options: SimCreateOptions): Extract<ToWorker, { type: 'init' }> {
  return { type: 'init', seed, world: options.world ?? { scale: WORLD_SCALE_DEFAULT, voidContrast: VOID_CONTRAST_DEFAULT }, threads: options.threads, spin: options.spin, fate: options.fate, resume: options.resume, autosaveMs: options.autosaveMs }
}

function createWorkerTransport(init: Extract<ToWorker, { type: 'init' }>): TransportFactory {
  return (onMessage) => {
    const worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<FromWorker>) => {
      onMessage(event.data)
    }
    worker.onerror = (event: ErrorEvent) => {
      onMessage({ type: 'fault', where: 'sim', message: event.message || 'the simulation worker failed', stack: '' })
    }
    worker.onmessageerror = () => {
      onMessage({ type: 'fault', where: 'sim', message: 'the simulation worker sent a message the page could not read', stack: '' })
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
    const opened = openSimHost({ seed: init.seed, world: init.world, fate: init.fate, resume: init.resume, autosaveMs: init.autosaveMs })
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
      (info) => {
        onMessage({ type: 'fault', where: 'sim', ...info })
      },
    )
    return {
      send(message) {
        const answer = host.handle(message)
        if (answer !== null) {
          queueMicrotask(() => {
            onMessage(answer)
          })
        }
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
  /* The worker's answer to handPreview (LB-8): the page's HandControl drops a reply whose seq it no longer waits for. */
  onHandPreview: ((preview: HandPreview) => void) | null = null
  /* A fault in the simulation: its loop has stopped, and the universe resumes from its last autosave on reload. */
  onFault: ((fault: { where: 'sim'; message: string; stack: string }) => void) | null = null
  /* The world tables as last sent (LB-124 W3): rows, the watched world's detail and a look-back's snapshots. */
  readonly worlds = new WorldTablesStore()
  /* The swarm table as last sent (W5). */
  readonly swarms = new SwarmTablesStore()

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

  handPreview(query: Omit<Extract<ToWorker, { type: 'handPreview' }>, 'type'>): void {
    this.transport.send({ type: 'handPreview', ...query }, [])
  }

  setSpeed(speed: number): void {
    this.transport.send({ type: 'setSpeed', speed }, [])
  }

  /* `now`: the scale is in force at once, with no ease. */
  setPace(scale: number, player = false, now = false): void {
    this.transport.send({ type: 'setPace', scale, player, now }, [])
  }

  /* The world the page shows (pacing data, never a command): the worker keeps it current and sends its detail. */
  watchWorld(world: { sysId: number; slot: number } | null): void {
    this.transport.send({ type: 'watchWorld', world }, [])
  }

  /* The host and slot whose coming hits the page shows (pacing data, never a command): the worker ships their rows, and with `armed` holds the world clock before the slot's next fall. */
  watchImpacts(hostId: number | null, slot: number | null, armed: boolean): void {
    this.transport.send({ type: 'watchImpacts', hostId, slot, armed }, [])
  }

  /* The system whose trips the page shows (pacing data, never a command): the worker keeps a table of its real in-system trips. */
  watchTrips(sysId: number | null): void {
    this.transport.send({ type: 'watchTrips', sysId }, [])
  }

  worldLookBack(civ: number): void {
    this.transport.send({ type: 'worldLookBack', civ }, [])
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
      case 'handPreview':
        this.onHandPreview?.(message.preview)
        return
      case 'fault':
        this.onFault?.({ where: message.where, message: message.message, stack: message.stack })
        return
    }
  }

  private receiveFrame(message: Extract<FromWorker, { type: 'frame' }>): void {
    const previous = this.latest
    this.latest = message.frame
    this.latestReceivedAt = performance.now()
    this.stats = message.stats
    this.worlds.take(message.frame)
    this.swarms.take(message.frame)
    this.queuedEvents.push(...message.events)
    this.feed.push(message.frame.events)
    if (previous) {
      this.transport.send({ type: 'recycle', frame: previous }, frameTransferables(previous))
    }
    this.onFeed?.(message.frame.events)
    this.onFrame?.(message.frame)
  }
}
