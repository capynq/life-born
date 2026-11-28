export interface FaultInfo {
  message: string
  stack: string
}

export function describeFault(error: unknown): FaultInfo {
  if (error instanceof Error) {
    return { message: error.message || error.name, stack: error.stack ?? '' }
  }
  return { message: String(error), stack: '' }
}

export type FaultWhere = 'sim' | 'page'

export type Fault = FaultInfo & { where: FaultWhere }
