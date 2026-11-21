import type { SavedRef } from '../save/format'
import type { FeedSubject } from '../ui/feedTypes'
import type { PlanetSel } from './focus'

export function refKey(ref: SavedRef): string {
  if (ref.kind === 'star') {
    return `s${ref.id}`
  }
  if (ref.kind === 'planet') {
    return `p${ref.id}.${ref.planet}`
  }
  return `m${ref.id}.${ref.planet}.${ref.moon}`
}

export function refFor(starId: number | null, planet: PlanetSel | null): SavedRef | null {
  if (starId === null) {
    return null
  }
  if (planet === null) {
    return { kind: 'star', id: starId }
  }
  if (planet.moon === null) {
    return { kind: 'planet', id: starId, planet: planet.index }
  }
  return { kind: 'moon', id: starId, planet: planet.index, moon: planet.moon }
}

function validRef(ref: SavedRef): boolean {
  if (!Number.isInteger(ref.id)) {
    return false
  }
  if (ref.kind === 'star') {
    return true
  }
  if (ref.kind === 'planet') {
    return Number.isInteger(ref.planet)
  }
  return ref.kind === 'moon' && Number.isInteger(ref.planet) && Number.isInteger(ref.moon)
}

function copyRef(ref: SavedRef): SavedRef {
  return { ...ref }
}

export class SavedBook {
  private refs: SavedRef[] = []

  constructor(private readonly adopted: () => readonly number[]) {}

  exportState(): SavedRef[] {
    return this.refs.map(copyRef)
  }

  importState(list: readonly SavedRef[] | undefined): void {
    this.refs = (list ?? []).filter(validRef).map(copyRef)
  }

  get rows(): readonly SavedRef[] {
    return this.refs
  }

  hasRef(ref: SavedRef): boolean {
    const key = refKey(ref)
    return this.refs.some((r) => refKey(r) === key)
  }

  bookmarked(id: number): boolean {
    return this.hasRef({ kind: 'star', id })
  }

  has(id: number): boolean {
    return this.bookmarked(id) || this.adopted().includes(id)
  }

  isSavedSubject(subject: FeedSubject): boolean {
    if (subject.kind === 'star' || subject.kind === 'system') {
      return this.has(subject.id)
    }
    if (subject.kind === 'planet' && subject.planetIndex !== undefined) {
      return this.hasRef({ kind: 'planet', id: subject.id, planet: subject.planetIndex }) || this.has(subject.id)
    }
    return false
  }

  isSavedBody(subject: FeedSubject): boolean {
    if (subject.kind === 'planet' && subject.planetIndex !== undefined) {
      return this.hasRef({ kind: 'planet', id: subject.id, planet: subject.planetIndex })
    }
    return this.isSavedSubject(subject)
  }

  toggle(ref: SavedRef): boolean {
    if (ref.kind === 'star' && this.adopted().includes(ref.id)) {
      return true
    }
    if (this.hasRef(ref)) {
      this.remove(ref)
      return false
    }
    this.refs = [...this.refs, ref]
    return true
  }

  remove(ref: SavedRef): void {
    const key = refKey(ref)
    this.refs = this.refs.filter((r) => refKey(r) !== key)
  }
}
