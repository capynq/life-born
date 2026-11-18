import type { Command } from '../engine/commands'
import type { SimEvent } from '../engine/events'
import { FeedQueue, type FeedRecord } from './feed'
import { frameTransferables, type FrameData, type FrameStats, type FromWorker, type ToWorker, type WorldParams } from './protocol'
import { SimHost, startTickLoop, type TickLoop } from './simHost'

interface Transport {
  send(message: ToWorker, transfer: ArrayBuffer[]): void
  dispose(): void
}

type TransportFactory = (onMessage: (message: FromWorker) => void) => Transport

const EMPTY_STATS: FrameStats = { stepMs: 0, stepsThisTick: 0, busyMs: 0, steps: 0 }

function createWorkerTransport(
  seed: number,
  world: WorldParams | undefined,
  threads: number | undefined,
  spin: number | undefined,
): TransportFactory {
  return (onMessage) => {
    const worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<FromWorker>) => {
      onMessage(event.data)
    }
    worker.postMessage({ type: 'init', seed, world, threads, spin }, [])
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

function createInlineTransport(seed: number, world: WorldParams | undefined): TransportFactory {
  return (onMessage) => {
    const host = new SimHost({ seed, world })
    const loop: TickLoop = startTickLoop(host, ({ frame, events, stats }) => {
      onMessage({ type: 'frame', frame, events, stats })
    })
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
  static create(
    seed: number,
    options: { inline?: boolean; world?: WorldParams; threads?: number; spin?: number } = {},
  ): SimClient {
    if (!options.inline && typeof Worker !== 'undefined') {
      try {
        return new SimClient(seed, createWorkerTransport(seed, options.world, options.threads, options.spin))
      } catch {
        return new SimClient(seed, createInlineTransport(seed, options.world))
      }
    }
    return new SimClient(seed, createInlineTransport(seed, options.world))
  }

  readonly seed: number
  latest: FrameData | null = null
  latestReceivedAt = 0
  stats: FrameStats = EMPTY_STATS
  onFrame: ((frame: FrameData) => void) | null = null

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

  dispose(): void {
    this.disposed = true
    this.transport.dispose()
  }

  private receive(message: FromWorker): void {
    if (this.disposed || message.type !== 'frame') {
      return
    }
    const previous = this.latest
    this.latest = message.frame
    this.latestReceivedAt = performance.now()
    this.stats = message.stats
    this.queuedEvents.push(...message.events)
    this.feed.push(message.frame.events)
    if (previous) {
      this.transport.send({ type: 'recycle', frame: previous }, frameTransferables(previous))
    }
    this.onFrame?.(message.frame)
  }
}
