import { STAGE } from '../civ/config'
import { PATTERN } from '../civ/patterns'
import { LOG, WAR_KIND, WORLD } from './config'
import { theFall, collapse } from './fall'
import { startFamine } from './famine'
import type { Land } from './land'
import { startPlague } from './plague'
import { secede } from './politics'
import { COL } from './script'
import { addLog } from './state'
import type { CivVars, WorldState } from './types'
import { maybeBreakup } from './unions'
import { civilSplit, greatWar, startWar } from './wars'

/* The civ's home patterns land on the ground here (design 1.1, 4.8): the civ decides what happens and when, the world decides where and who. */

function fresh(prev: number[], row: number[], pid: number): boolean {
  return row[COL.pattern] === pid && (prev.length === 0 || prev[COL.pattern] !== pid || prev[COL.patternEnd] !== row[COL.patternEnd])
}

/* The event grid a pattern runs on (design 2.2): war and uprising one year, plague and famine two; 0 for none. */
function eventTick(pid: number): number {
  return pid === PATTERN.war || pid === PATTERN.uprising ? 1 : pid === PATTERN.plague || pid === PATTERN.famine ? WORLD.blightTick : 0
}

function eventCap(pid: number): number {
  return pid === PATTERN.plague || pid === PATTERN.famine ? WORLD.blightCap : WORLD.eventCap
}

/* An uprising: a union's most distant member line breaks away, or else the most restless regions; the parent fights them in a civil war to the pattern's end. With no one to rise, the largest country splits as in a civil war. */
function uprising(s: WorldState, land: Land, v: CivVars, year: number, end: number): void {
  let rebel = maybeBreakup(s, land, v, 1, year, true)
  if (rebel < 0) {
    rebel = secede(s, land, v.era, year)
  }
  if (rebel >= 0) {
    addLog(s, year, LOG.uprising, rebel, s.countries[rebel].parent)
    startWar(s, land, v.era, s.countries[rebel].parent * 256 + rebel, WAR_KIND.civil, year, end)
    return
  }
  const pair = civilSplit(s, land, v.era, year)
  if (pair >= 0) {
    startWar(s, land, v.era, pair, WAR_KIND.civil, year, end)
  }
}

/* A consumed row's pattern: the Fall and the boom's collapse act at their key; a fresh war, uprising, plague or famine starts on the ground and opens its event grid to the pattern's end. */
export function applyPattern(s: WorldState, land: Land, prev: number[], row: number[], v: CivVars, year: number): void {
  const pid = row[COL.pattern]
  const home = s.stage >= STAGE.settled && s.stage <= STAGE.spacefaring
  if (fresh(prev, row, PATTERN.homeDark)) {
    theFall(s, land, year)
  } else if (pid === PATTERN.homeBoom && row[COL.phase] === 1 && (prev.length === 0 || prev[COL.pattern] !== pid || prev[COL.phase] !== 1) && home) {
    collapse(s, land, v.era, year)
  }
  const step = eventTick(pid)
  if (step === 0 || !home) {
    s.evNext = -1
    s.evEnd = -1
    return
  }
  if (!fresh(prev, row, pid)) {
    return
  }
  const end = row[COL.patternEnd]
  if (pid === PATTERN.war) {
    greatWar(s, land, v, year, end)
  } else if (pid === PATTERN.uprising) {
    uprising(s, land, v, year, end)
  } else if (pid === PATTERN.plague) {
    startPlague(s, land, v, year, end)
  } else {
    startFamine(s, land, year, end)
  }
  s.evStep = Math.max(step, Math.ceil((end - year) / eventCap(pid)))
  s.evNext = year + s.evStep
  s.evEnd = end
}
