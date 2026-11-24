import type { NameBook } from '../names/book'
import { moonRef, planetRef } from '../names/bodyNames'
import { namedSystem, type GivenBodyNames } from '../names/namedSystem'
import type { RenameCheck } from '../names/bookTypes'
import { systemOfStar } from '../systems/seed'
import type { SystemSpec } from '../systems/types'
import type { CardNaming } from '../ui/describeKind'
import type { RenameSubject } from './renameSubject'

export type BodyRename = { ok: true; restored: boolean; name: string } | { ok: false; reason: 'tooLong' | 'badChars' | 'taken' | 'noBody' }

export interface GalaxyNames {
  find(uid: number): { name: string; tag: string } | undefined
  autoNameOf(uid: number): string | undefined
  otherNames(uid: number): string[]
  rename(uid: number, text: string): void
}

export interface BodyRenamerDeps {
  seed: number
  book: NameBook
  baseNameOfSys(sysId: number, bodyId?: number): string
  hostSpecOf(sysId: number, bodyId?: number): SystemSpec
  galaxies: GalaxyNames
}

type Nameable = Exclude<RenameSubject, { kind: 'record' }>

interface Names {
  ref: string
  current: string
  generated: string
  siblings: string[]
}

/* The renaming of everything that is not a star-like record: planets, moons, rogue planets and galaxies. A planet's or moon's name lives in the name book under its system id and slot, so it follows the body through its star's changes. */
export class BodyRenamer {
  private readonly d: BodyRenamerDeps
  private last: { key: string; names: Names | undefined } | null = null

  constructor(deps: BodyRenamerDeps) {
    this.d = deps
  }

  namingOf(subject: Nameable): CardNaming | undefined {
    if (subject.kind === 'galaxy') {
      const galaxy = this.d.galaxies.find(subject.uid)
      return galaxy === undefined ? undefined : { name: galaxy.name, tag: galaxy.tag, generated: this.d.galaxies.autoNameOf(subject.uid) ?? galaxy.name, editable: true }
    }
    const names = this.namesOf(subject)
    return names === undefined ? undefined : { name: names.current, tag: '', generated: names.generated, editable: true }
  }

  check(subject: Nameable, text: string): RenameCheck {
    if (subject.kind === 'galaxy') {
      return this.checkGalaxy(subject.uid, text)
    }
    const names = this.namesOf(subject)
    return names === undefined ? { ok: true, name: '' } : this.d.book.checkBody(names.ref, text, names.generated, names.siblings)
  }

  rename(subject: Nameable, text: string): BodyRename {
    if (subject.kind === 'galaxy') {
      return this.renameGalaxy(subject.uid, text)
    }
    const names = this.namesOf(subject)
    if (names === undefined) {
      return { ok: false, reason: 'noBody' }
    }
    const result = this.d.book.renameBody(names.ref, text, names.generated, names.siblings)
    return result.ok ? { ok: true, restored: result.restored, name: result.name } : result
  }

  private checkGalaxy(uid: number, text: string): RenameCheck {
    const galaxy = this.d.galaxies.find(uid)
    if (galaxy === undefined) {
      return { ok: true, name: '' }
    }
    const own = [galaxy.name, this.d.galaxies.autoNameOf(uid) ?? galaxy.name].map((name) => name.toLowerCase())
    return this.d.book.checkOther(text, own, this.d.galaxies.otherNames(uid))
  }

  private renameGalaxy(uid: number, text: string): BodyRename {
    const check = this.checkGalaxy(uid, text)
    if (!check.ok) {
      return check
    }
    if (this.d.galaxies.find(uid) === undefined) {
      return { ok: false, reason: 'noBody' }
    }
    const auto = this.d.galaxies.autoNameOf(uid) ?? ''
    const restored = check.name === '' || check.name.toLowerCase() === auto.toLowerCase()
    this.d.galaxies.rename(uid, restored ? '' : check.name)
    if (!restored) {
      this.d.book.reserve(check.name)
    }
    return { ok: true, restored, name: restored ? auto : check.name }
  }

  /* The card asks every frame, so the last answer is kept while the system's names and the name book's version are the same. */
  private namesOf(subject: Exclude<Nameable, { kind: 'galaxy' }>): Names | undefined {
    const current = this.d.hostSpecOf(subject.sysId, subject.kind === 'rogue' ? undefined : subject.hostId)
    const key = `${subject.kind}|${subject.sysId}|${subject.index}|${subject.kind === 'planet' ? subject.moon : subject.kind === 'rogue' ? subject.title : ''}|${this.d.book.bodyVersion}|${current.designation}`
    if (this.last === null || this.last.key !== key) {
      this.last = { key, names: this.buildNames(subject, current) }
    }
    return this.last.names
  }

  private buildNames(subject: Exclude<Nameable, { kind: 'galaxy' }>, current: SystemSpec): Names | undefined {
    const { book, seed } = this.d
    const sysId = subject.sysId
    const ref = subject.kind === 'planet' && subject.moon !== null ? moonRef(sysId, subject.index, subject.moon) : planetRef(sysId, subject.index)
    const without: GivenBodyNames = { sysId, version: book.bodyVersion, get: (other) => (other === ref ? undefined : book.bodyName(other)) }
    const plain = namedSystem(systemOfStar(seed, sysId), this.d.baseNameOfSys(sysId, subject.kind === 'rogue' ? undefined : subject.hostId), without)
    const planet = current.planets.find((p) => p.index === subject.index)
    const plainPlanet = plain.planets.find((p) => p.index === subject.index)
    if (planet === undefined || plainPlanet === undefined) {
      return undefined
    }
    const moon = subject.kind === 'planet' ? subject.moon : null
    const shown = moon === null ? planet : planet.moons[moon]
    const generated = moon === null ? plainPlanet.name : plainPlanet.moons[moon]?.name
    if (shown === undefined || generated === undefined) {
      return undefined
    }
    const siblings = current.planets.flatMap((p) => [p.name, ...p.moons.map((m) => m.name)]).filter((name) => name !== shown.name)
    return { ref, current: subject.kind === 'rogue' && moon === null && book.bodyName(ref) === undefined ? subject.title : shown.name, generated: subject.kind === 'rogue' ? subject.title : generated, siblings }
  }
}
