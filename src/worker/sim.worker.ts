import { frameTransferables, type FromWorker, type ToWorker, type WorldParams } from './protocol'
import { SimHost, startTickLoop } from './simHost'

const scope = self as unknown as {
  postMessage(message: FromWorker, transfer: Transferable[]): void
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null
}

let host: SimHost | null = null
const buffered: ToWorker[] = []

function post(message: FromWorker): void {
  const transfer = message.type === 'frame' ? frameTransferables(message.frame) : []
  scope.postMessage(message, transfer)
}

function start(seed: number, world: WorldParams | undefined): void {
  const created = new SimHost({ seed, world })
  host = created
  for (const message of buffered.splice(0)) {
    created.handle(message)
  }
  post({ type: 'ready', seed })
  startTickLoop(created, ({ frame, events, stats }) => {
    post({ type: 'frame', frame, events, stats })
  })
}

scope.onmessage = (event: MessageEvent<ToWorker>): void => {
  const message = event.data
  if (message.type === 'init') {
    if (!host) {
      start(message.seed, message.world)
    }
    return
  }
  if (host) {
    host.handle(message)
  } else {
    buffered.push(message)
  }
}
