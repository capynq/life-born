import { defaultHelperCount } from '../sim/gravityPool'
import { frameTransferables, saveTransferables, type FromWorker, type ToWorker } from './protocol'
import { openSimHost, SimHost, startTickLoop } from './simHost'

const scope = self as unknown as {
  postMessage(message: FromWorker, transfer: Transferable[]): void
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null
}

let host: SimHost | null = null
const buffered: ToWorker[] = []

function post(message: FromWorker): void {
  const transfer = message.type === 'frame' ? frameTransferables(message.frame) : message.type === 'saved' ? saveTransferables(message.save) : []
  scope.postMessage(message, transfer)
}

function reply(message: FromWorker | null): void {
  if (message !== null) {
    post(message)
  }
}

function start(init: Extract<ToWorker, { type: 'init' }>): void {
  const opened = openSimHost({
    seed: init.seed,
    world: init.world,
    threads: init.threads ?? defaultHelperCount(),
    spin: init.spin,
    fate: init.fate,
    resume: init.resume,
    autosaveMs: init.autosaveMs,
  })
  if (!opened.ok) {
    post({ type: 'resumeFailed', reason: opened.reason })
    return
  }
  const created = opened.host
  host = created
  for (const message of buffered.splice(0)) {
    reply(created.handle(message))
  }
  post({ type: 'ready', seed: init.seed, resumed: init.resume !== undefined, migrated: created.migrated })
  startTickLoop(
    created,
    ({ frame, events, stats }) => {
      post({ type: 'frame', frame, events, stats })
    },
    (save) => {
      post({ type: 'saved', save })
    },
    (info) => {
      post({ type: 'fault', where: 'sim', ...info })
    },
  )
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
    reply(host.handle(message))
  } else {
    buffered.push(message)
  }
}
