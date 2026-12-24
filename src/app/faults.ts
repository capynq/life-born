import { SAVE_RETELL_MS } from '../save/save.constants'
import { showFaultNotice, takeDownFaultNotice } from '../ui/faultNotice'
import { CANVAS_LOST_MESSAGE } from '../ui/faultNotice.constants'
import { describeFault, type Fault, type FaultKind } from '../worker/fault'

/* How many different faults from outside the frame loop a page tells. */
const WINDOW_REPORTS = 3
const EXTENSION_SCHEME = '-extension:'
/* How long the browser has to bring a lost canvas back before the player is told. */
const CANVAS_GRACE_MS = 4000

/* How many times one kind of sim fault is told: words that differ each time must not rebuild the notice each frame. */
const KIND_REPORTS = 3

export class FaultReporter {
  private readonly toldAt = new Map<string, number>()
  private readonly counts = new Map<FaultKind, number>()
  private readonly muted = new Set<FaultKind | 'page'>()
  private readonly show: (fault: Fault, dismissed: () => void) => void
  private readonly now: () => number

  constructor(show: (fault: Fault, dismissed: () => void) => void, now: () => number = () => performance.now()) {
    this.show = show
    this.now = now
  }

  report(fault: Fault): void {
    const kind = fault.kind ?? (fault.where === 'page' ? 'page' : 'step')
    const key = keyOf(fault)
    if (kind === 'save' ? this.now() - (this.toldAt.get(key) ?? -Infinity) < SAVE_RETELL_MS : this.toldAt.has(key) || this.muted.has(kind) || this.spent(fault)) {
      return
    }
    this.toldAt.set(key, this.now())
    console.error(`Life-Born: ${fault.where} fault: ${fault.message}\n${fault.stack}`)
    this.show(fault, () => this.muted.add(kind))
  }

  /* What was reported is over: it may be told again if it comes back. */
  withdraw(fault: Fault): void {
    this.toldAt.delete(keyOf(fault))
    takeDownFaultNotice(fault.message)
  }

  /* Counts this telling against the cap of its kind, unless the cap is full. Page faults are capped where they are caught, and a stopped sim is always told. */
  private spent(fault: Fault): boolean {
    const { where, kind } = fault
    if (where !== 'sim' || kind === undefined || kind === 'step') {
      return false
    }
    const count = this.counts.get(kind) ?? 0
    this.counts.set(kind, count + 1)
    return count >= KIND_REPORTS
  }
}

/* A save that fails is one thing whatever its words. */
function keyOf(fault: Fault): string {
  return fault.kind === 'save' ? fault.kind : `${fault.where}\n${fault.kind ?? ''}\n${fault.message}`
}

const faults = new FaultReporter(showFaultNotice)

export function reportFault(fault: Fault): void {
  faults.report(fault)
}

function withdrawFault(fault: Fault): void {
  faults.withdraw(fault)
}

/* Errors thrown outside the frame loop (input handlers, worker messages, promises nobody waits for). Only what has a stack in the game's own files is the game breaking: an extension rejects with words, plain objects and errors of its own. A cancelled request is not one either. */
export function watchPageFaults(target: Pick<EventTarget, 'addEventListener'>, report: (fault: Fault) => void = reportFault, origin: string = globalThis.location?.origin ?? ''): void {
  const told = new Set<string>()
  const ours = `${origin}/`
  const tell = (thrown: unknown): void => {
    if (thrown === null || thrown === undefined || (thrown as { name?: unknown }).name === 'AbortError') {
      return
    }
    const info = describeFault(thrown)
    if (!info.stack.includes(ours) || info.stack.includes(EXTENSION_SCHEME) || told.size >= WINDOW_REPORTS || told.has(info.message)) {
      return
    }
    told.add(info.message)
    report({ where: 'page', ...info })
  }
  target.addEventListener('error', (event) => tell((event as ErrorEvent).error))
  target.addEventListener('unhandledrejection', (event) => tell((event as PromiseRejectionEvent).reason))
}

const CANVAS_FAULT: Fault = { where: 'page', kind: 'canvas', message: CANVAS_LOST_MESSAGE, stack: '' }

/* The browser restores a lost 2D canvas by itself unless the event is cancelled, so nothing is cancelled here; what was painted on it is gone, and the painters are told. The events do not bubble: they are heard on the way down. A canvas out of the page, or lost while the tab is hidden, is nothing the player misses. */
export function watchCanvasLoss(
  root: Pick<EventTarget, 'addEventListener'>,
  report: (fault: Fault) => void = reportFault,
  wait: (work: () => void, ms: number) => unknown = (work, ms) => setTimeout(work, ms),
  withdraw: (fault: Fault) => void = withdrawFault,
): void {
  /* Each canvas still lost, with the number of the wait it is in. */
  const lost = new Map<EventTarget, number>()
  let waits = 0
  let told = false
  const hidden = (): boolean => (root as { hidden?: boolean }).hidden === true
  const connected = (canvas: EventTarget): boolean => (canvas as { isConnected?: boolean }).isConnected !== false
  const graceFor = (canvas: EventTarget): void => {
    const turn = ++waits
    lost.set(canvas, turn)
    wait(() => {
      if (lost.get(canvas) === turn && !hidden() && connected(canvas)) {
        told = true
        report(CANVAS_FAULT)
      }
    }, CANVAS_GRACE_MS)
  }
  root.addEventListener('contextlost', (event) => graceFor(event.target as EventTarget), true)
  root.addEventListener(
    'contextrestored',
    (event) => {
      lost.delete(event.target as EventTarget)
      if (told && ![...lost.keys()].some(connected)) {
        told = false
        withdraw(CANVAS_FAULT)
      }
    },
    true,
  )
  root.addEventListener('visibilitychange', () => {
    if (!hidden()) {
      ;[...lost.keys()].filter(connected).forEach(graceFor)
    }
  })
}
