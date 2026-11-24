import { Flag, Kind } from '../sim/bodies'
import type { SavedRef } from '../save/format'
import type { FrameData } from '../worker/protocol'
import { rogueTitleOf } from '../ui/describeStar'
import { indexOfId, type Selection } from '../ui/selection'
import type { RogueCauses } from '../ui/rogueCauses'
import type { GalaxyWatch } from './galaxies'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

/* What the card's name belongs to: a star-like body the name book tracks, a planet or moon of a system, a rogue planet, or a galaxy. */
export type RenameSubject =
  | { kind: 'record'; body: number }
  | { kind: 'planet'; sysId: number; hostId: number; index: number; moon: number | null }
  | { kind: 'rogue'; sysId: number; hostId: number; index: number; title: string }
  | { kind: 'galaxy'; uid: number }

export function subjectKey(subject: RenameSubject): string {
  switch (subject.kind) {
    case 'record':
      return `s${subject.body}`
    case 'planet':
      return `p${subject.sysId}.${subject.index}.${subject.moon ?? ''}`
    case 'rogue':
      return `r${subject.sysId}.${subject.index}`
    case 'galaxy':
      return `g${subject.uid}`
  }
}

/* The Saved entry a name earns, the same one the card's save button would make: a planet or moon by its host star, a rogue planet by its own body. Galaxies cannot be saved. */
export function savedRefOf(subject: RenameSubject): SavedRef | null {
  switch (subject.kind) {
    case 'planet':
      return subject.moon === null ? { kind: 'planet', id: subject.hostId, planet: subject.index } : { kind: 'moon', id: subject.hostId, planet: subject.index, moon: subject.moon }
    case 'rogue':
      return { kind: 'star', id: subject.hostId }
    default:
      return null
  }
}

export interface SubjectWorld {
  selection: Pick<Selection, 'id'>
  selector: Pick<SelectionControl, 'planet'>
  galaxyWatch: Pick<GalaxyWatch, 'sel'>
  lookup: Pick<WorldLookup, 'systemIdOfBody' | 'hostSpecOf'>
  rogueCauses: Pick<RogueCauses, 'get'>
  hasRecord: (id: number) => boolean
  latest: () => FrameData | null
}

export function rogueDefaultTitle(w: Pick<SubjectWorld, 'lookup' | 'rogueCauses'>, sysId: number, rogueIdx: number): string {
  return rogueTitleOf(w.rogueCauses.get(sysId, rogueIdx)?.origin ?? w.lookup.hostSpecOf(sysId, undefined).designation, rogueIdx)
}

export function subjectOf(w: SubjectWorld): RenameSubject | null {
  const id = w.selection.id
  if (id === null) {
    return w.galaxyWatch.sel === null ? null : { kind: 'galaxy', uid: w.galaxyWatch.sel.uid }
  }
  const sysId = w.lookup.systemIdOfBody(id)
  const planet = w.selector.planet
  if (planet !== null) {
    return { kind: 'planet', sysId, hostId: id, index: planet.index, moon: planet.moon }
  }
  const frame = w.latest()
  const index = frame ? indexOfId(frame.id, frame.count, id) : -1
  if (frame && index >= 0 && frame.kind[index] === Kind.Planet && (frame.flags[index] & Flag.Rogue) !== 0) {
    return { kind: 'rogue', sysId, hostId: id, index: frame.rogueIdx[index], title: rogueDefaultTitle(w, sysId, frame.rogueIdx[index]) }
  }
  return w.hasRecord(id) ? { kind: 'record', body: id } : null
}
