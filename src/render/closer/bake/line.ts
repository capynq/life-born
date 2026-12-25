import { BakeDesk, type Delivery, type Order } from './desk'
import { cargoOf } from './plate'
import { WatchedLine, type Baker } from './watchedLine'

export type Taker = (delivery: Delivery) => void

/* The way from the page to the baker and back. */
export interface BakeLine {
  send(order: Order): void
  /* Where deliveries go; there is one taker. */
  deliver(to: Taker): void
}

/* Bakes where it is asked, at once: for sheets, tests and the lab. */
export function lineHere(desk = new BakeDesk()): BakeLine {
  let taker: Taker = () => undefined
  return {
    send: (order) => taker(desk.fill(order)),
    deliver: (to) => {
      taker = to
    },
  }
}

function workerBaker(took: Taker, broke: (why: string) => void): Baker {
  const worker = new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<Delivery>) => took(event.data)
  worker.onerror = (event) => broke(event.message || 'the baker did not start')
  worker.onmessageerror = () => broke('a delivery could not be read')
  return {
    bake: (order) => worker.postMessage(order, order.plate === null ? [] : cargoOf(order.plate)),
    stop: () => worker.terminate(),
  }
}

/* Bakes on a thread of its own, begun at once so its code is in by the first order, and begun again when it breaks down. */
export const lineToWorker = (): BakeLine => new WatchedLine(workerBaker, (work, ms) => setTimeout(work, ms))
