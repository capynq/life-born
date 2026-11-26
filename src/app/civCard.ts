import { civName, civTitle } from '../names/civNames'
import { CIV_FLAG } from '../features/civs/frame'
import { LIGHT_FLAG, STAGE, TP_COUNT } from '../systems/civ/config'
import { patternLine } from '../systems/civ/patterns'
import { endLine, stagePhrase, TP_TITLE } from '../ui/civText'
import { formatYears } from '../ui/timeScale'
import type { CivBook, CivInfo } from './civBook'

/* The civ lines on a card (LB-9 C5, design 5, the calm-card rule): one present-tense story line, the numbers behind More. */
export interface CivCardLines {
  story: string
  more?: string
}

export interface CivCardInput {
  seed: number
  book: CivBook
  /* Each civ's pattern phase, from the events (civRows does not carry it). */
  phase: ReadonlyMap<number, number>
  worldYear: number
  sysId: number
  hostId: number
  /* The selected planet's index, or null for the star itself. */
  planet: number | null
  /* The planet's life rung (0 to 7) and whether it is saved, for the hint before minds. */
  rung: number
  saved: boolean
}

const LIFE_HINT_RUNG = 5
const MINDS_RUNG = 7
const PERCENT = 100
export const SAVE_TO_WATCH = 'SAVE IT (B) · IF MINDS RISE HERE, THEIR TURNING POINTS ASK YOU'

/* The civ's now in one line: its stage, then the pattern it is living through. */
function nowLine(seed: number, info: CivInfo, phase: number): string {
  const stage = stagePhrase(info.stage, (info.flags & CIV_FLAG.ice) !== 0)
  const pattern = patternOf(seed, info, phase)
  return pattern === '' ? stage : `${stage} · ${pattern}`
}

/* The pattern's present-tense line; the model's lines carry "THE {CIV}" themselves. */
function patternOf(seed: number, info: CivInfo, phase: number): string {
  return patternLine(info.pattern, phase, civName(seed, info.id).toUpperCase())
}

function turningPoints(mask: number): string {
  const seen: string[] = []
  for (let tp = 0; tp < TP_COUNT; tp++) {
    if ((mask & (1 << tp)) !== 0) {
      seen.push(TP_TITLE[tp] ?? '')
    }
  }
  return seen.length === 0 ? 'NO TURNING POINTS YET' : `TURNING POINTS ${seen.length}: ${seen.join(', ')}`
}

function moreLine(info: CivInfo, worldYear: number, lead?: string): string {
  const parts = lead === undefined ? [] : [lead]
  if (info.stage === STAGE.starfaring || info.lights > 1) {
    parts.push(info.lights === 1 ? '1 LIGHT' : `${info.lights} LIGHTS`)
  }
  parts.push(`A CIVILISATION FOR ${formatYears(Math.max(0, worldYear - info.born))}`)
  parts.push(turningPoints(info.tpMask))
  return parts.join(' · ')
}

function homeCiv(book: CivBook, hostId: number, planet: number | null): CivInfo | undefined {
  for (const info of book.civs.values()) {
    if (info.homeHost === hostId && (planet === null || info.slot === planet)) {
      return info
    }
  }
  return undefined
}

function lightRow(book: CivBook, sysId: number, mark: boolean): number {
  for (let r = 0; r < book.count; r++) {
    if (book.sys[r] === sysId && book.isMark(r) === mark) {
      return r
    }
  }
  return -1
}

function endedHere(seed: number, book: CivBook, sysId: number, worldYear: number): CivCardLines | null {
  for (const e of book.epitaphs.values()) {
    if (e.homeSys === sysId) {
      return { story: `ONCE HOME OF ${civTitle(seed, e.id)} · ${endLine(e.cause)}`, more: `ENDED ${formatYears(Math.max(0, worldYear - e.ended))} AGO, AFTER ${formatYears(Math.max(0, e.ended - e.born))}` }
    }
  }
  return null
}

/* A galaxy card's one civ line: how many civilisations hold stars among its members, and the one with the most there. `indexOf(row)` is the light row's frame index (or -1), `idAt(index)` that body's id. Null when none does. */
export function galaxyCivLine(seed: number, book: CivBook, members: ReadonlySet<number>, idAt: (index: number) => number): string | null {
  const held = new Map<number, number>()
  for (let r = 0; r < book.count; r++) {
    const i = book.isMark(r) ? -1 : book.indexOfRow(r)
    if (i >= 0 && members.has(idAt(i))) {
      held.set(book.civ[r], (held.get(book.civ[r]) ?? 0) + 1)
    }
  }
  let largest = -1
  let most = 0
  for (const [civ, n] of held) {
    if (n > most || (n === most && civ < largest)) {
      largest = civ
      most = n
    }
  }
  if (largest < 0) {
    return null
  }
  return held.size === 1 ? `1 CIVILISATION · ${civTitle(seed, largest)}` : `CIVILISATIONS ${held.size} · LARGEST ${civTitle(seed, largest)}`
}

/* What a selected star or world says about the civilisation there: a homeworld names its civ and how it is now; a settled star says who settled it; a star a civ once lived at gives its epitaph; a world with complex life and no civ yet says that saving it watches the civ that may rise. Null when there is nothing to say. */
export function civCardLines(c: CivCardInput): CivCardLines | null {
  const { book, seed } = c
  const home = homeCiv(book, c.hostId, c.planet)
  if (home !== undefined) {
    const title = civTitle(seed, home.id)
    const from = home.parent >= 0 ? ` · BROKE AWAY FROM ${civTitle(seed, home.parent)}` : ''
    return { story: `${c.planet === null ? 'HOME OF ' : ''}${title} · ${nowLine(seed, home, c.phase.get(home.id) ?? 0)}`, more: moreLine(home, c.worldYear) + from }
  }
  const row = lightRow(book, c.sysId, false)
  const info = row < 0 ? undefined : book.civs.get(book.civ[row])
  if (info !== undefined) {
    const capital = (book.flags[row] & LIGHT_FLAG.capital) !== 0
    const settled = `${Math.round(book.share[row] * PERCENT)}% SETTLED`
    const pattern = patternOf(seed, info, c.phase.get(info.id) ?? 0)
    const lead = `${capital ? 'CAPITAL' : 'SETTLED BY'} ${capital ? 'OF ' : ''}${civTitle(seed, info.id)}`
    return { story: pattern === '' ? `${lead} · ${stagePhrase(info.stage, false)}` : `${lead} · ${pattern}`, more: moreLine(info, c.worldYear, settled) }
  }
  if (c.planet === null) {
    const ended = endedHere(seed, book, c.sysId, c.worldYear)
    if (ended !== null) {
      return ended
    }
    const mark = lightRow(book, c.sysId, true)
    if (mark >= 0) {
      return { story: `A PROBE FROM ${civTitle(seed, book.civ[mark])} PASSED HERE` }
    }
    return null
  }
  if (!c.saved && c.rung >= LIFE_HINT_RUNG && c.rung <= MINDS_RUNG) {
    return { story: SAVE_TO_WATCH }
  }
  return null
}
