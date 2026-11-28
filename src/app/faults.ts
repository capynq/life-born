import { showFaultNotice } from '../ui/faultNotice'
import type { Fault } from '../worker/fault'

export class FaultReporter {
  private readonly seen = new Set<string>()
  private readonly show: (fault: Fault) => void

  constructor(show: (fault: Fault) => void) {
    this.show = show
  }

  report(fault: Fault): void {
    const key = `${fault.where}\n${fault.message}`
    if (this.seen.has(key)) {
      return
    }
    this.seen.add(key)
    console.error(`Life-Born: ${fault.where} fault: ${fault.message}\n${fault.stack}`)
    this.show(fault)
  }
}

const faults = new FaultReporter(showFaultNotice)

export function reportFault(fault: Fault): void {
  faults.report(fault)
}
