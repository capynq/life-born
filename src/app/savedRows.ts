import type { NameRecord } from '../names/bookTypes'
import { displayName } from '../names/bookHelpers'
import type { FrameData } from '../worker/protocol'
import { kindName } from '../ui/describeKind'
import { planetClassLabel } from '../ui/describePlanet'
import { indexOfId } from '../ui/selection'
import { starLook, type StarLook } from '../ui/starPortrait'
import type { RowArt, SavedRowData } from '../ui/savedList'
import { endingLine } from '../ui/yourStars'
import { clockOf } from './frameIntake'
import { hostSystemId, starSystemSeed } from '../systems'
import type { SavedRef } from '../save/format'
import { refKey, type SavedBook } from './savedBodies'
import type { WorldLookup } from './worldLookup'

export interface SavedRowsDeps {
  seed: number
  book: SavedBook
  adopted: () => NameRecord[]
  latest: () => FrameData | null
  lookup: Pick<WorldLookup, 'hostAt' | 'worldStateOf'>
  bodyTitle: (starId: number) => string
  focus: (subject: { kind: 'star' | 'planet'; id: number; planetIndex?: number }) => void
  jumpToStar: (key: number) => void
  showPlaceOf: (key: number) => void
  selectStar: (id: number) => void
  release: () => void
  releaseKey: (key: number) => void
}

const PLACEHOLDER: StarLook = { kind: 'star', tempK: 3200, radius: 9 }
const OUT_OF_VIEW = 'out of view'

function starArt(frame: FrameData, at: number): RowArt {
  return { kind: 'star', look: starLook(frame.kind[at], frame.flags[at], frame.mass[at]) }
}

function starState(frame: FrameData, at: number): string {
  return kindName(frame.kind[at], frame.flags[at]).toLowerCase()
}

function refRow(d: SavedRowsDeps, frame: FrameData | null, ref: SavedRef): SavedRowData | null {
  const key = refKey(ref)
  const at = frame === null ? -1 : indexOfId(frame.id, frame.count, ref.id)
  const remove = (): void => {
    d.book.remove(ref)
  }
  if (ref.kind === 'star') {
    const name = d.bodyTitle(ref.id)
    if (frame === null || at < 0) {
      return { key, name, state: OUT_OF_VIEW, art: { kind: 'star', look: PLACEHOLDER }, open: () => d.focus({ kind: 'star', id: ref.id }), unsave: remove }
    }
    return { key, name, state: starState(frame, at), art: starArt(frame, at), open: () => d.focus({ kind: 'star', id: ref.id }), unsave: remove }
  }
  if (frame === null || at < 0) {
    return null
  }
  const host = d.lookup.hostAt(frame, at)
  const planet = host.planets[ref.planet]
  if (planet === undefined) {
    return null
  }
  const st = d.lookup.worldStateOf(planet, frame, at)
  const art: RowArt = { kind: 'planet', planet, cls: st.cls, starSeed: starSystemSeed(d.seed, hostSystemId(frame, at)), planetIndex: ref.planet, tempK: st.tempK }
  const open = (): void => d.focus({ kind: 'planet', id: ref.id, planetIndex: ref.planet })
  if (ref.kind === 'planet') {
    return { key, name: planet.name, state: planetClassLabel(st.cls, st.tempK).toLowerCase(), art, open, unsave: remove }
  }
  const moon = planet.moons[ref.moon]
  if (moon === undefined) {
    return null
  }
  return { key, name: moon.name, state: `moon of ${planet.name}`.toLowerCase(), art, open, unsave: remove }
}

function adoptedRow(d: SavedRowsDeps, frame: FrameData | null, rec: NameRecord): SavedRowData {
  const body = rec.body
  const at = frame === null || body === null ? -1 : indexOfId(frame.id, frame.count, body)
  const ended = rec.ended !== undefined
  const state = ended ? endingLine(rec, clockOf(frame)) : frame !== null && at >= 0 ? starState(frame, at) : OUT_OF_VIEW
  const art: RowArt = frame !== null && at >= 0 ? starArt(frame, at) : { kind: 'star', look: PLACEHOLDER }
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
