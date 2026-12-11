import { expect } from 'bun:test'
import { END } from '../../src/systems/civ/config'
import { endCiv } from '../../src/systems/civ/ends'
import { queueFound } from '../../src/systems/civ/hooks'
import { setEndedKept } from '../../src/features/worlds'
import { SimHost } from '../../src/worker/simHost'
import type { TestHome } from './civSim'
import { worldOf } from './civSim'
import { homeSetUp, pinsOf, plainTo, recordsOf } from './worldSim'

/* Steps the homes run before the scenario starts, and the steps a million years take (about 92,600 years a step). */
export const LEAD = 300
export const FADE_STEPS = 11

/* One scenario over the six test homes, as steps after the lead: the first people of home 0 ends by its own hand and a second is founded on the same world; homes 1 and 2 end; the second people of home 0 ends last. Every event is applied between steps, so every schedule sees it at the same civ year. */
export const PLAN: Record<number, (host: SimHost, homes: TestHome[]) => void> = {
  0: (host) => end(host, 0),
  1: (host, homes) => found(host, homes[0]),
  10: (host) => end(host, 1),
  16: (host) => end(host, 2),
  30: (host) => end(host, 6),
}

export const LAST = 80

export function end(host: SimHost, civ: number): void {
  const w = worldOf(host)
  endCiv(w, w.civs[civ], w.civYear, END.self, true)
}

export function found(host: SimHost, home: TestHome): void {
  const w = worldOf(host)
  queueFound(w, { light: home.light, slot: home.slot, run: 2, ice: false }, w.civYear)
}

export interface Shape {
  civ: number
  prev: number
  compact: boolean
  ended: number
}

export const shapeOf = (host: SimHost): Shape[] => recordsOf(host).map((r) => ({ civ: r.civ, prev: r.prev ?? -1, compact: r.compact === true, ended: r.ended }))

export interface Checkpoint {
  at: number
  pins: ReturnType<typeof pinsOf>
  shape: Shape[]
}

export interface ChainRun {
  host: SimHost
  homes: TestHome[]
  start: number
  checkpoints: Checkpoint[]
}

export const CHECKS = [12, 21, 25, 40, 44, 50, LAST]

/* The scenario's checkpoints for the steps `from` to `to` (exclusive, steps after the lead), on a host already at step `from`. `each` runs before every step (a watch or a budget change). */
export function drive(host: SimHost, homes: TestHome[], start: number, from: number, to = LAST + 1, each?: (at: number) => void): Checkpoint[] {
  const out: Checkpoint[] = []
  expect(host.region.steps).toBe(start + from)
  for (let at = from; at < to; at++) {
    PLAN[at]?.(host, homes)
    each?.(at)
    if (CHECKS.includes(at)) {
      out.push({ at, pins: pinsOf(host), shape: shapeOf(host) })
    }
    host.region.step()
  }
  return out
}

export interface ChainStart {
  host: SimHost
  homes: TestHome[]
  start: number
}

export function chainStart(kept: number, prepare?: (host: SimHost, homes: TestHome[]) => void): ChainStart {
  const { host, homes } = homeSetUp()
  setEndedKept(host.region, kept)
  prepare?.(host, homes)
  plainTo(host, host.region.steps + LEAD)
  return { host, homes, start: host.region.steps }
}

export function chainRun(kept: number, prepare?: (host: SimHost, homes: TestHome[]) => void, each?: (host: SimHost, homes: TestHome[], at: number) => void): ChainRun {
  const { host, homes, start } = chainStart(kept, prepare)
  const checkpoints = drive(host, homes, start, 0, LAST + 1, each === undefined ? undefined : (at) => each(host, homes, at))
  return { host, homes, start, checkpoints }
}
