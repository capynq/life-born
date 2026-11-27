import { advance } from '../../src/systems/civ/loop'
import { STAGE } from '../../src/systems/civ/config'
import { buildWorld, classById, type BuiltWorld } from '../../src/systems/world/classes'
import { createRun, runTo, type WorldRun } from '../../src/systems/world/run'
import { advanceWorld } from '../../src/systems/world/tick'

const built = new Map<string, BuiltWorld>()

/* The land of a class and seed, built once per test process (a pure function of both). */
export function landOf(cls: string, seed: number): BuiltWorld {
  const key = `${cls}:${seed}`
  let hit = built.get(key)
  if (hit === undefined) {
    hit = buildWorld(classById(cls), seed)
    built.set(key, hit)
  }
  return hit
}

export function newRun(cls: string, seed: number): WorldRun {
  const b = landOf(cls, 1000 + seed)
  return createRun(seed, b.land, b.kind.under)
}

/* The year the civ leaves home (its first STARFARING or INWARD row), found by a throwaway run; a little past it is where an arc ends. */
export function leapYear(cls: string, seed: number): number {
  const run = newRun(cls, seed)
  advance(run.civ, 2e9)
  const row = run.rows.find((r) => r[4] === STAGE.starfaring || r[4] === STAGE.inward || r[4] === STAGE.ended)
  return row === undefined ? 2e9 : row[0]
}

/* Runs the world one tick per call behind a civ already at `end`, calling `between` after every tick. */
export function tickByTick(run: WorldRun, end: number, between?: (ticks: number) => void): number {
  advance(run.civ, end)
  let ticks = 0
  while (advanceWorld(run.world, run.land, run.civ.civYear, 1) === 1) {
    ticks++
    between?.(ticks)
  }
  return ticks
}

export function allAtOnce(run: WorldRun, end: number): number {
  return runTo(run, end)
}
