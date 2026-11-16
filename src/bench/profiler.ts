import type { StepProfiler } from '../engine/systems'

export interface ProfileSnapshotRow {
  label: string
  ms: number
  calls: number
}

interface OpenSpan {
  label: string
  start: number
}

interface Total {
  ms: number
  calls: number
}

export class Profiler implements StepProfiler {
  private readonly clock: () => number
  private readonly open: OpenSpan[] = []
  private readonly totals = new Map<string, Total>()

  constructor(clock: () => number) {
    this.clock = clock
  }

  begin(label: string): void {
    this.open.push({ label, start: this.clock() })
  }

  end(label: string): void {
    const span = this.open.pop()
    if (span === undefined) {
      return
    }
    const ms = this.clock() - span.start
    const total = this.totals.get(label)
    if (total) {
      total.ms += ms
      total.calls++
    } else {
      this.totals.set(label, { ms, calls: 1 })
    }
  }

  snapshot(): ProfileSnapshotRow[] {
    return [...this.totals]
      .map(([label, total]) => ({ label, ms: total.ms, calls: total.calls }))
      .sort((a, b) => b.ms - a.ms || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0))
  }

  reset(): void {
    this.open.length = 0
    this.totals.clear()
  }
}
