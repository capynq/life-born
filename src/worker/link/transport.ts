import { attempt, workerFault, type FaultInfo } from '../fault'
import { WORKER_FAILED, WORKER_UNREADABLE } from '../fault.constants'
import type { FromWorker, ToWorker } from '../protocol'
import { openPageHost, startTickLoop, type TickLoop } from '../simHost'

export interface Transport {
  send(message: ToWorker, transfer: ArrayBuffer[]): void
  dispose(): void
}

export type TransportFactory = (onMessage: (message: FromWorker) => void) => Transport

export function createWorkerTransport(init: Extract<ToWorker, { type: 'init' }>): TransportFactory {
  return (onMessage) => {
    const worker = new Worker(new URL('../sim.worker.ts', import.meta.url), { type: 'module' })
    let heard = false
    worker.onmessage = (event: MessageEvent<FromWorker>) => {
      heard = true
      onMessage(event.data)
    }
    worker.onerror = (event: ErrorEvent) => {
      onMessage(workerFault(heard ? 'uncaught' : 'start', event.message || WORKER_FAILED))
    }
    worker.onmessageerror = () => {
      onMessage(workerFault('message', WORKER_UNREADABLE))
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

export function createInlineTransport(init: Extract<ToWorker, { type: 'init' }>): TransportFactory {
  return (onMessage) => {
    const opened = openPageHost({ seed: init.seed, world: init.world, fate: init.fate, resume: init.resume, autosaveMs: init.autosaveMs })
    if (!opened.ok) {
      const reason = opened.reason
      queueMicrotask(() => {
        onMessage({ type: 'resumeFailed', reason })
      })
      return { send() {}, dispose() {} }
    }
    const { host } = opened
    const report = (info: FaultInfo): void => {
      onMessage({ type: 'fault', where: 'sim', ...info })
    }
    const loop: TickLoop = startTickLoop(
      host,
      ({ frame, events, stats }) => {
        onMessage({ type: 'frame', frame, events, stats })
      },
      (save) => {
        onMessage({ type: 'saved', save })
      },
      report,
    )
    return {
      send(message) {
        attempt(
          'command',
          () => {
            const answer = host.handle(message)
            if (answer !== null) {
              queueMicrotask(() => {
                onMessage(answer)
              })
            }
          },
          (info) => {
            queueMicrotask(() => {
              report(info)
            })
          },
        )
      },
      dispose() {
        loop.stop()
      },
    }
  }
}
