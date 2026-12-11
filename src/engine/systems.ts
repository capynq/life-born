import type { Region } from './region'

export type SystemPhase = 'pre' | 'afterDrift' | 'post'

export interface StepProfiler {
  begin(label: string): void
  end(label: string): void
}

export interface System {
  id: string
  phase: SystemPhase
  order: number
  rateHz?: number
  update(region: Region, dt: number): void
}

export interface ForceField {
  id: string
  apply(region: Region): void
  potential?(region: Region): number
}

export interface SystemStats {
  calls: number
  totalMs: number
}

export const RATE_EPSILON = 1e-12

export class Scheduler {
  readonly stats = new Map<string, SystemStats>()
  recordStats = false
  private readonly systems: System[] = []
  private readonly accumulators = new Map<string, number>()

  add(system: System): void {
    if (this.systems.some((existing) => existing.id === system.id)) {
      throw new Error(`System ${system.id} is already scheduled`)
    }
    this.systems.push(system)
    this.systems.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  }

  run(region: Region, phase: SystemPhase, dt: number, profiler: StepProfiler | null = null): void {
    for (const system of this.systems) {
      if (system.phase !== phase) {
        continue
      }
      if (system.rateHz === undefined) {
        this.invoke(system, region, dt, profiler)
        continue
      }
      const acc = (this.accumulators.get(system.id) ?? 0) + dt
      if (acc + RATE_EPSILON >= 1 / system.rateHz) {
        this.accumulators.set(system.id, 0)
        this.invoke(system, region, acc, profiler)
      } else {
        this.accumulators.set(system.id, acc)
      }
    }
  }

  /* A read-only view of one system's accumulator (game-s since it last ran), for pure schedule peeks. */
  accumulatorOf(id: string): number {
    return this.accumulators.get(id) ?? 0
  }

  resetAccumulators(): void {
    this.accumulators.clear()
  }

  exportState(): Record<string, number> {
    return Object.fromEntries(this.accumulators)
  }

  importState(s: Record<string, number>): void {
    this.accumulators.clear()
    for (const [id, value] of Object.entries(s)) {
      this.accumulators.set(id, value)
    }
  }

  private invoke(system: System, region: Region, dt: number, profiler: StepProfiler | null): void {
    if (profiler === null && !this.recordStats) {
      system.update(region, dt)
      return
    }
    if (profiler !== null) {
      profiler.begin(system.id)
    }
    const started = performance.now()
    system.update(region, dt)
    const elapsed = performance.now() - started
    if (profiler !== null) {
      profiler.end(system.id)
    }
    const record = this.stats.get(system.id)
    if (record) {
      record.calls++
      record.totalMs += elapsed
    } else {
      this.stats.set(system.id, { calls: 1, totalMs: elapsed })
    }
  }
}
