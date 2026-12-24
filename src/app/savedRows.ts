import type { NameRecord } from '../names/bookTypes'
import { displayName } from '../names/bookHelpers'
import type { FrameData } from '../worker/protocol'
import { kindName } from '../ui/describeKind'
import { remnantWords } from '../ui/remnantWords'
import { planetClassLabel } from '../ui/describePlanet'
import { indexOfId } from '../ui/selection'
import type { StarLook } from '../ui/starPortrait'
import { aroundHost, hostStageAt } from './hostStage'
import { portraitLookOf } from './portraitLook'
import type { RowArt, SavedRowData } from '../ui/savedList'
import { endingLine } from '../ui/yourStars'
import { LOSS_PHRASE } from '../ui/messages'
import { clockOf } from './frameIntake'
import { findRogue, hostSystemId, hostsSystem, starSystemSeed, systemOfStar, type SlotState } from '../systems'
import { namedSystem } from '../names/namedSystem'
import type { SavedRef } from '../save/format'
import { refKey, type SavedBook } from './savedBodies'
import type { WorldLookup } from './worldLookup'

export interface SavedRowsDeps {
  seed: number
  book: SavedBook
  adopted: () => NameRecord[]
  latest: () => FrameData | null
  lookup: Pick<WorldLookup, 'slotAt' | 'hostSpecOf' | 'worldStateOf' | 'hostLookOf'> & Partial<Pick<WorldLookup, 'lifeWordOf' | 'colonyOf'>>
  bodyTitle: (starId: number) => string
  bodyName?: (ref: string) => string | undefined
  endingOf?: (starId: number) => string | undefined
  /* The civ that rose on a saved world, in a few words ("the kelani · among the stars"), LB-9 C5. */
  civLineOf?: (hostId: number, planet: number) => string | undefined
  focus: (subject: { kind: 'star' | 'planet'; id: number; planetIndex?: number }) => void
  jumpToStar: (key: number) => void
  showPlaceOf: (key: number) => void
  selectStar: (id: number) => void
  release: () => void
  releaseKey: (key: number) => void
}

const PLACEHOLDER: StarLook = { kind: 'star', radius: 9 }
const OUT_OF_VIEW = 'out of view'

function starArt(seed: number, frame: FrameData, at: number): RowArt {
  return { kind: 'star', look: portraitLookOf(seed, frame, at) }
}

/* The kind word of a remnant is read off the picture the row already draws. */
function starState(frame: FrameData, at: number, art: RowArt): string {
  const look = art.kind === 'star' ? art.look : undefined
  const remnant = look === undefined ? undefined : remnantWords.nameOf(frame.id[at], { hole: look.hole, neutron: look.neutron?.shown })
  return (remnant ?? kindName(frame.kind[at], frame.flags[at], frame.mass[at])).toLowerCase()
}

const GONE_STATE: Partial<Record<SlotState, string>> = { forming: 'still forming', never: 'never formed', rogue: 'rogue planet', engulfed: LOSS_PHRASE.engulfed, stripped: LOSS_PHRASE.lost }

function goneState(state: SlotState): string {
  return GONE_STATE[state] ?? LOSS_PHRASE.lost
}

/* The ending the name book wrote for a body, without the name it starts with: "merged into Midor". */
function endedState(name: string, ending: string | undefined): string {
  if (ending === undefined) {
    return OUT_OF_VIEW
  }
  return ending.startsWith(`${name} `) ? ending.slice(name.length + 1) : ending
}

function goneWithStarRow(d: SavedRowsDeps, frame: FrameData, ref: SavedRef, key: string, remove: () => void): SavedRowData | null {
  if (ref.kind === 'star') {
    return null
  }
  const given = d.bodyName === undefined ? undefined : { sysId: ref.id, version: 0, get: d.bodyName }
  const planet = namedSystem(systemOfStar(d.seed, ref.id), d.bodyTitle(ref.id), given).planets[ref.planet]
  const named = ref.kind === 'moon' ? planet?.moons[ref.moon] : planet
  if (named === undefined) {
    return null
  }
  const rogue = ref.kind === 'planet' && findRogue(frame, ref.id, ref.planet) >= 0
  const open = (): void => d.focus({ kind: 'planet', id: ref.id, planetIndex: ref.planet })
  return {
    key,
    name: named.name,
    state: rogue ? goneState('rogue') : 'lost with its star',
    gone: true,
    art: { kind: 'star', look: PLACEHOLDER },
    open,
    unsave: remove,
  }
}

/* A planet's host is its star, or the white dwarf it became, which keeps the system id. */
export function hostIndexOf(frame: FrameData, starId: number): number {
  const at = indexOfId(frame.id, frame.count, starId)
  for (let i = 0; at < 0 && i < frame.count; i++) {
    if (hostsSystem(frame.kind[i], frame.sysId[i]) && frame.sysId[i] === starId) {
      return i
    }
  }
  return at
}

function refRow(d: SavedRowsDeps, frame: FrameData | null, ref: SavedRef): SavedRowData | null {
  const key = refKey(ref)
  const at = frame === null ? -1 : ref.kind === 'star' ? indexOfId(frame.id, frame.count, ref.id) : hostIndexOf(frame, ref.id)
  const remove = (): void => {
    d.book.remove(ref)
  }
  if (ref.kind === 'star') {
    if (frame === null || at < 0) {
      const name = d.bodyTitle(ref.id)
      return { key, name, state: endedState(name, d.endingOf?.(ref.id)), art: { kind: 'star', look: PLACEHOLDER }, open: () => d.focus({ kind: 'star', id: ref.id }), unsave: remove }
    }
    /* The picture first: drawing it is what tells the title which remnant this is. */
    const art = starArt(d.seed, frame, at)
    return { key, name: d.bodyTitle(ref.id), state: starState(frame, at, art), art, open: () => d.focus({ kind: 'star', id: ref.id }), unsave: remove }
  }
  if (frame === null) {
    return null
  }
  if (at < 0) {
    return goneWithStarRow(d, frame, ref, key, remove)
  }
  const reading = d.lookup.slotAt(frame, at, ref.planet)
  const planet = reading.planet
  if (planet === undefined) {
    return null
  }
  const moon = ref.kind === 'moon' ? planet.moons[ref.moon] : undefined
  if (ref.kind === 'moon' && moon === undefined) {
    return null
  }
  const open = (): void => d.focus({ kind: 'planet', id: ref.id, planetIndex: ref.planet })
  const name = moon === undefined ? planet.name : moon.name
  if (reading.state !== 'present') {
    const state = moon === undefined ? goneState(reading.state) : `moon of ${planet.name}, ${goneState(reading.state)}`.toLowerCase()
    return { key, name, state, gone: true, art: { kind: 'star', look: PLACEHOLDER }, open, unsave: remove }
  }
  const st = d.lookup.worldStateOf(planet, frame, at)
  const art: RowArt = { kind: 'planet', planet, cls: st.cls, starSeed: starSystemSeed(d.seed, hostSystemId(frame, at)), planetIndex: ref.planet, tempK: st.tempK, look: d.lookup.hostLookOf(frame, at, ref.planet), colony: moon === undefined ? d.lookup.colonyOf?.(frame, at, ref.planet) : null }
  const stage = hostStageAt(frame, at)
  const around = stage === null ? '' : ` · ${aroundHost(stage)}`
  if (moon === undefined) {
    const word = d.lookup.lifeWordOf?.(frame.id[at], ref.planet) ?? ''
    const life = word === '' ? '' : ` · ${word.toLowerCase()}`
    const civ = d.civLineOf?.(frame.id[at], ref.planet)
    const civText = civ === undefined ? '' : ` · ${civ}`
    return { key, name, state: `${planetClassLabel(st.cls, st.tempK).toLowerCase()}${life}${civText}${around}`, art, open, unsave: remove }
  }
  return { key, name, state: `${`moon of ${planet.name}`.toLowerCase()}${around}`, art, open, unsave: remove }
}

function adoptedRow(d: SavedRowsDeps, frame: FrameData | null, rec: NameRecord): SavedRowData {
  const body = rec.body
  const at = frame === null || body === null ? -1 : indexOfId(frame.id, frame.count, body)
  const ended = rec.ended !== undefined
  const art: RowArt = frame !== null && at >= 0 ? starArt(d.seed, frame, at) : { kind: 'star', look: PLACEHOLDER }
  const state = ended ? endingLine(rec, clockOf(frame)) : frame !== null && at >= 0 ? starState(frame, at, art) : OUT_OF_VIEW
  const open = (): void => {
    if (ended) {
      d.showPlaceOf(rec.key)
    } else {
      d.jumpToStar(rec.key)
    }
  }
  const unsave = body === null ? (): void => {
    d.releaseKey(rec.key)
  } : (): void => {
    d.selectStar(body)
    d.release()
  }
  return { key: `a${rec.key}`, name: displayName(rec), state, art, open, unsave }
}

export function savedRowsOf(d: SavedRowsDeps): SavedRowData[] {
  const frame = d.latest()
  const rows: SavedRowData[] = []
  const starsShown = new Set<number>()
  for (const ref of d.book.rows) {
    const row = refRow(d, frame, ref)
    if (row !== null) {
      rows.push(row)
      if (ref.kind === 'star') {
        starsShown.add(ref.id)
      }
    }
  }
  for (const rec of d.adopted()) {
    if (rec.body !== null && starsShown.has(rec.body)) {
      continue
    }
    rows.push(adoptedRow(d, frame, rec))
  }
  return rows
}
