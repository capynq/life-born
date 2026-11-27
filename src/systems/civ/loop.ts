import { yearOfStep } from '../../engine/civClock'
import { BRINK_CAUSE, END, KEY } from './config'
import { civStride } from './curve'
import { brink, endCiv } from './ends'
import { foundMinds, onStageKey } from './home'
import { runKeys, type CommandPort } from './keys'
import { resolveTp } from './outcomes'
import { onHomePattern, onPatternEnd } from './patternRun'
import { onProbe } from './probes'
import { foundBreakaway } from './split'
import { civTier, onAbandon, onLaunch, onSettle } from './stars'
import { stepLights } from './trade'
import { addAsk, closeAsk, decideTp, onTpOpen, optionAllowed, watchKey } from './turns'
import type { CivCommand, CivWorld } from './types'
import { drainRelabels, isLive } from './world'

const ports = new WeakMap<CivWorld, CommandPort>()

function applyOne(w: CivWorld, command: CivCommand, year: number): void {
  if (command.type === 'civWatch') {
    const key = `${command.sysId}:${command.slot}`
    if (command.on === true) {
      w.watch.add(key)
    } else {
      w.watch.delete(key)
    }
    for (const civ of w.civs) {
      if (isLive(civ) && civ.slot >= 0 && watchKey(w, civ) === key) {
        for (let tp = 0; tp < civ.tpState.length; tp++) {
          if (civ.tpState[tp] === 2 && command.on === true) {
            addAsk(w, civ, tp)
          } else if (command.on !== true) {
            closeAsk(w, civ.id, tp)
          }
        }
      }
    }
    return
  }
  const civ = w.civs[command.civ ?? -1]
  const tp = command.tp ?? -1
  if (civ === undefined || !isLive(civ) || civ.tpState[tp] !== 2) {
    return
  }
  const option = command.option ?? -1
  if (option === -1) {
    closeAsk(w, civ.id, tp)
  } else if (optionAllowed(w, civ, tp, option)) {
    resolveTp(w, civ, tp, option, year)
  }
}

export function applyCommand(w: CivWorld, command: CivCommand, year: number): void {
  applyOne(w, command, year)
  w.script?.(w, year)
}

/* The model's own year-keyed command queue (civChoice, civWatch), in the shape of Region's: commands at a year run before that year's keys, in (year, arrival) order. Inputs, not state: the digest leaves them out. */
export function commandPort(w: CivWorld): CommandPort {
  let port = ports.get(w)
  if (port === undefined) {
    port = {
      nextCommandYear(): number {
        let next = Infinity
        for (const entry of w.commands) {
          next = Math.min(next, entry.year)
        }
        return next
      },
      applyCommandsAt(year: number): number {
        const due = w.commands.filter((entry) => entry.year <= year)
        if (due.length === 0) {
          return 0
        }
        w.commands = w.commands.filter((entry) => entry.year > year)
        due.sort((a, b) => a.year - b.year || a.order - b.order)
        for (const entry of due) {
          applyCommand(w, entry.command, year)
        }
        return due.length
      },
    }
    ports.set(w, port)
  }
  return port
}

export function enqueueCommand(w: CivWorld, command: CivCommand, year: number): void {
  w.commands.push({ year: Math.max(year, w.civYear), order: w.commandOrder++, command })
}

function dispatchKey(w: CivWorld, row: Float64Array): void {
  const year = row[0]
  const kind = row[3]
  const a = row[5]
  if (kind === KEY.found) {
    const birth = w.births[a]
    w.births[a] = null
    if (birth !== null && birth !== undefined) {
      if (birth.kind === 0) {
        foundMinds(w, birth, year)
      } else {
        foundBreakaway(w, birth, year)
      }
    }
    return
  }
  const civ = w.civs[row[4]]
  if (civ === undefined) {
    return
  }
  if (kind === KEY.settle) {
    onSettle(w, civ, row[6], year)
    return
  }
  if (kind === KEY.probe) {
    onProbe(w, civ, a, row[6], year)
    return
  }
  if (!isLive(civ)) {
    return
  }
  switch (kind) {
    case KEY.stage:
      return onStageKey(w, civ, a, year)
    case KEY.homePattern:
      return onHomePattern(w, civ, a, year)
    case KEY.patternEnd:
      return onPatternEnd(w, civ, a, year)
    case KEY.tpOpen:
      return onTpOpen(w, civ, a, year)
    case KEY.tpDecide: {
      const option = decideTp(w, civ, a, year)
      if (option >= 0) {
        resolveTp(w, civ, a, option, year)
      }
      return
    }
    case KEY.launch:
      return onLaunch(w, civ, a, year)
    case KEY.abandon:
      return onAbandon(w, civ, year)
    case KEY.dusk:
      return brink(w, civ, year, BRINK_CAUSE.dusk)
    case KEY.fade:
      endCiv(w, civ, year, END.faded)
      return
  }
}

/* One key, then the optional script reader (outside the state and the digest), told the key's civ (a founding names none). */
export function dispatch(w: CivWorld, row: Float64Array): void {
  dispatchKey(w, row)
  w.script?.(w, row[0], row[3] === KEY.found ? -1 : row[4])
}

/* One step pass at the step's landing year (design 3.1): the relabel batch, the step tier over lights, then the civ-tier updates due this step. */
export function pass(w: CivWorld, step: number, year: number): void {
  drainRelabels(w, year)
  stepLights(w, step, year)
  const live = w.live
  if (live.length === 0) {
    return
  }
  const stride = civStride(live.length)
  for (let i = 0; i < live.length; ) {
    const id = live[i]
    const civ = w.civs[id]
    if ((step + civ.tierPhase) % stride === 0) {
      civTier(w, civ, year, stride)
    }
    if (live[i] === id) {
      i++
    }
  }
}

/* Runs every key and step pass before `to`: at each step's year the pass comes first, then that year's commands, then its keys. Idempotent, and any chunking of a span equals one run. */
export function advance(w: CivWorld, to: number): void {
  const port = commandPort(w)
  const run = (row: Float64Array): void => dispatch(w, row)
  for (;;) {
    const stepYear = yearOfStep(w.step)
    runKeys(w, Math.min(to, stepYear), port, run)
    if (stepYear >= to || w.halted) {
      return
    }
    pass(w, w.step, stepYear)
    w.step++
  }
}

/* Runs `steps` more step passes and every key before the next one's year. */
export function advanceSteps(w: CivWorld, steps: number): void {
  advance(w, yearOfStep(w.step + steps))
}
