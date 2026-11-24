import { civCeiling, civDraw, FIRST_YEAR, runYears, stepOfYear, yearOfStep, type CivLoop } from '../../src/engine/civClock'
import { defineFeature, type Feature } from '../../src/engine/feature'
import type { Region } from '../../src/engine/region'
import { hash32 } from '../../src/sim/rng'
import { bodyStateHash } from '../../src/sim/stateHash'

declare module '../../src/engine/commands' {
  interface CommandMap {
    probeChoice: { option: number }
  }
}

export const PROBE_ID = 'probeCiv'

export type ProbeEvent = 'step' | 'cmd' | 'tick'

export interface ProbeOptions {
  trace?: (kind: ProbeEvent, year: number) => void
}

export interface ProbeState {
  origin: number | null
  civYear: number
  hash: number
  ticks: number
  choice: number
  record: { steps: number; value: number }
}

function probeState(region: Region): ProbeState {
  return region.state<ProbeState>(PROBE_ID, () => ({
    origin: null,
    civYear: 0,
    hash: 0x811c9dc5,
    ticks: 0,
    choice: 0,
    record: { steps: region.steps, value: physicsValue(region) },
  }))
}

function physicsValue(region: Region): number {
  return Number.parseInt(bodyStateHash(region.bodies).slice(0, 8), 16)
}

/* The whole probe state as one number, to hash beside bodyStateHash: a test on bodies alone would pass with the civ loop dead. */
export function probeHash(region: Region): string {
  const state = probeState(region)
  return `${state.origin ?? 'none'}:${state.civYear}:${state.hash}:${state.ticks}:${state.choice}`
}

/* A test-only civ loop: every year it folds (year, a counter-based draw, the physics record, the last choice) into a hash. It reads physics only through the record the post system writes, and it never touches a body column. */
export function probeCivFeature(options: ProbeOptions = {}): Feature {
  const trace = options.trace ?? ((): void => {})
  return defineFeature({
    id: PROBE_ID,
    systems: [
      {
        id: 'probe-record',
        phase: 'post',
        order: 1000,
        update(region: Region): void {
          const state = probeState(region)
          state.record = { steps: region.steps + 1, value: physicsValue(region) }
          if (state.origin !== null) {
            trace('step', yearOfStep(region.steps + 1 - state.origin))
          }
        },
      },
    ],
    commands: {
      probeChoice(region: Region, command: { type: 'probeChoice'; option: number }): void {
        const state = probeState(region)
        state.choice = command.option
        state.hash = hash32(state.hash ^ 0xc0de, command.option)
        trace('cmd', state.civYear)
      },
    },
    init(region: Region): void {
      const loop: CivLoop = {
        year: () => probeState(region).civYear,
        yearAt(steps: number): number | null {
          const { origin } = probeState(region)
          return origin === null || steps - origin < 1 ? null : yearOfStep(steps - origin)
        },
        anchor(steps: number): void {
          const state = probeState(region)
          if (state.origin === null) {
            state.origin = steps
            state.civYear = FIRST_YEAR
          }
        },
        runTo(year: number): void {
          const state = probeState(region)
          if (state.origin === null) {
            return
          }
          const to = Math.min(year, civCeiling(region, loop))
          runYears(region, state, to, (y) => {
            if (state.record.steps - state.origin! !== stepOfYear(y)) {
              throw new Error(`year ${y} reads step ${state.record.steps - state.origin!}, not ${stepOfYear(y)}`)
            }
            const draw = civDraw(region.seed, 7, y, 1)
            state.hash = hash32(hash32(state.hash, y % 4294967296), (draw ^ state.choice) + state.record.value)
            state.ticks++
            trace('tick', y)
          })
        },
        keyed: (type: string) => type === 'probeChoice',
      }
      region.civ = loop
      probeState(region)
    },
  })
}
