import { defaultHelperCount } from '../sim/gravityPool'
import { attempt, type FaultInfo } from './fault'
import { frameTransferables, type FromWorker, type ToWorker } from './protocol'
import { openPageHost, SimHost, startTickLoop } from './simHost'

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

function postFault(info: FaultInfo): void {
  post({ type: 'fault', where: 'sim', ...info })
}

function carryOut(target: SimHost, message: ToWorker): void {
  attempt(
    'command',
    () => {
      const answer = target.handle(message)
      if (answer !== null) {
        post(answer)
      }
    },
    postFault,
  )
}

function start(init: Extract<ToWorker, { type: 'init' }>): void {
  const opened = openPageHost({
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
    carryOut(created, message)
  }
  post({ type: 'ready', seed: init.seed, resumed: init.resume !== undefined })
  startTickLoop(
    created,
    ({ frame, events, stats }) => {
      post({ type: 'frame', frame, events, stats })
    },
    (save) => {
      post({ type: 'saved', save })
    },
    postFault,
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
    carryOut(host, message)
  } else {
    buffered.push(message)
  }
}
