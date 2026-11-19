import { defaultHelperCount } from '../sim/gravityPool'
import { frameTransferables, type FromWorker, type ToWorker } from './protocol'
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

function start(init: Extract<ToWorker, { type: 'init' }>): void {
  const created = new SimHost({
    seed: init.seed,
    world: init.world,
    threads: init.threads ?? defaultHelperCount(),
    spin: init.spin,
    binaries: init.binaries,
    halos: init.halos,
    smbh: init.smbh,
    keepBirthMass: init.keepBirthMass,
    envelopeEscapes: init.envelopeEscapes,
    bhRule: init.bhRule,
  })
  host = created
  for (const message of buffered.splice(0)) {
    created.handle(message)
  }
  post({ type: 'ready', seed: init.seed })
  startTickLoop(created, ({ frame, events, stats }) => {
    post({ type: 'frame', frame, events, stats })
  })
}

scope.onmessage = (event: MessageEvent<ToWorker>): void => {
  const message = event.data
  if (message.type === 'init') {
    if (!host) {
      start(message)
    }
    return
  }
  if (host) {
    host.handle(message)
  } else {
    buffered.push(message)
  }
}
