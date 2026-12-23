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
  return ref.kind === 'star' && ref.was !== undefined ? { ...ref, was: [...ref.was] } : { ...ref }
}

const WAS_CAP = 8

export class SavedBook {
  private refs: SavedRef[] = []
  private adoptedSet: ReadonlySet<number> | null = null

  constructor(
    private readonly adopted: () => readonly number[],
    private readonly systemOf: (bodyId: number) => number = (id) => id,
  ) {}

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
    return this.refs.some((r) => r.kind === 'star' && r.id === id)
  }

  has(id: number): boolean {
    return this.bookmarked(id) || this.wasBookmarked(id) || this.adoptedNow().has(id)
  }

  /* The feed asks of every record it holds, and the adopted list walks every name: read it once a task. */
  private adoptedNow(): ReadonlySet<number> {
    if (this.adoptedSet === null) {
      this.adoptedSet = new Set(this.adopted())
      queueMicrotask(() => {
        this.adoptedSet = null
      })
    }
    return this.adoptedSet
  }

  wasBookmarked(id: number): boolean {
    return this.refs.some((r) => r.kind === 'star' && r.was?.includes(id) === true)
  }

  planetSaved(sysId: number, planet: number): boolean {
    return this.refs.some((r) => r.kind !== 'star' && r.planet === planet && (r.id === sysId || this.systemOf(r.id) === sysId))
  }

  hostSaved(sysId: number): boolean {
    return this.has(sysId) || this.refs.some((r) => r.kind === 'star' && this.systemOf(r.id) === sysId)
  }

  isSavedSubject(subject: FeedSubject): boolean {
    if (subject.kind === 'star') {
      return this.has(subject.id)
    }
    if (subject.kind === 'system' || subject.kind === 'rogue') {
      const sysId = subject.kind === 'rogue' ? subject.sysId : subject.sysId ?? subject.id
      return sysId !== undefined && ((subject.planetIndex !== undefined && this.planetSaved(sysId, subject.planetIndex)) || this.hostSaved(sysId))
    }
    if (subject.kind === 'planet' && subject.planetIndex !== undefined) {
      return this.planetSaved(subject.id, subject.planetIndex) || this.has(subject.id)
    }
    return false
  }

  isSavedBody(subject: FeedSubject): boolean {
    if (subject.kind === 'planet' && subject.planetIndex !== undefined) {
      return this.planetSaved(subject.id, subject.planetIndex)
    }
    return this.isSavedSubject(subject)
  }

  /* A bookmarked star keeps its place in the list when it becomes a remnant: the star ref moves to the remnant id and remembers the old one, so its earlier rows stay saved. */
  follow(links: readonly (readonly [number, number])[], heirOf: (id: number) => number | null = () => null): boolean {
    let moved = false
    for (const [from, to] of links) {
      moved = this.moveStar(from, to) || moved
    }
    for (const ref of [...this.refs]) {
      if (ref.kind === 'star') {
        const heir = heirOf(ref.id)
        moved = (heir !== null && this.moveStar(ref.id, heir)) || moved
      }
    }
    return moved
  }

  private moveStar(from: number, to: number): boolean {
    if (from === to || to < 0) {
      return false
    }
    const at = this.refs.findIndex((r) => r.kind === 'star' && r.id === from)
    if (at < 0) {
      return false
    }
    const ref = this.refs[at]
    const was = [...(ref.kind === 'star' ? ref.was ?? [] : []), from].slice(-WAS_CAP)
    const kept = this.refs.findIndex((r) => r.kind === 'star' && r.id === to)
    if (kept >= 0) {
      const target = this.refs[kept]
      const merged = [...(target.kind === 'star' ? target.was ?? [] : []), ...was].slice(-WAS_CAP)
      this.refs = this.refs.filter((_, i) => i !== at).map((r) => (r.kind === 'star' && r.id === to ? { kind: 'star', id: to, was: merged } : r))
      return true
    }
    this.refs = this.refs.map((r, i) => (i === at ? { kind: 'star', id: to, was } : r))
    return true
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
