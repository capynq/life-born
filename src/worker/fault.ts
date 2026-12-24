/* What broke. In the sim a step leaves the state half changed and stops it for good, and a start never ran; after the others it goes on. A sim fault of no kind is a step; `canvas` is the page's lost picture. */
export type FaultKind = 'step' | 'start' | 'frame' | 'save' | 'command' | 'uncaught' | 'message' | 'canvas'

export interface FaultInfo {
  message: string
  stack: string
  kind?: FaultKind
}

export function describeFault(error: unknown, kind?: FaultKind): FaultInfo {
  const info = error instanceof Error ? { message: error.message || error.name, stack: error.stack ?? '' } : { message: String(error), stack: '' }
  return kind === undefined ? info : { ...info, kind }
}

export function attempt(kind: FaultKind, work: () => void, report: ((info: FaultInfo) => void) | undefined): boolean {
  try {
    work()
    return true
  } catch (error) {
    report?.(describeFault(error, kind))
    return false
  }
}

export type FaultWhere = 'sim' | 'page'

export type Fault = FaultInfo & { where: FaultWhere }

/* The message the client makes itself when the worker says nothing of its own fault. */
export const workerFault = (kind: FaultKind, message: string): Fault & { type: 'fault'; where: 'sim' } => ({ type: 'fault', where: 'sim', kind, message, stack: '' })
