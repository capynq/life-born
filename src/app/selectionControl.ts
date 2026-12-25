import type { CloseBody, TipBody } from '../render/closeup'
import { selfKindOf } from '../render/selfKind'
import { hostsSystem, isPresent, readSlot } from '../systems'
import { indexOfId, lockFollowBody, retarget, type Selection } from '../ui/selection'
import type { Milestones } from '../ui/milestones'
import type { NameBook } from '../names/book'
import type { SimClient } from '../worker/client'
import type { GalaxyWatch } from './galaxies'
import type { Focus, PlanetSel, SelectionSnapshot } from './focus'
import type { WorldLookup } from './worldLookup'
import { leadSunOf, type SunIndex } from '../systems/pairStars'

const CLEAR_LOG_MAX = 200

export interface ClearRecord {
  reason: string
  at: number
  star: number | null
  planet: string | null
  following: boolean
  galaxy: number | null
}

export interface SelectionControlDeps {
  model: Selection
  galaxyWatch: GalaxyWatch
  milestones: Pick<Milestones, 'markDone'>
  lookup: Pick<WorldLookup, 'systemAround'> & Partial<Pick<WorldLookup, 'pairOf'>>
  names: Pick<NameBook, 'endingOf'>
  client: Pick<SimClient, 'latest'>
  now: () => number
}

/* A star as a close-up subject. */
export function starBody(starId: number, sun: SunIndex | null = null): CloseBody {
  return { starId, planetIndex: null, moonIndex: null, ...(sun === null ? {} : { sun }) }
}

/* The one owner of what is selected and followed: a star, a planet or moon of it, or a galaxy. It composes the star `Selection` model and the galaxy selection that GalaxyWatch keeps, and holds the planet and moon choice and the log of why selections were cleared. Every write of a follow flag (star, body or galaxy) goes through it; other modules see the model as a SelectionView. */
export class SelectionControl {
  private readonly model: Selection
  readonly clearLog: ClearRecord[] = []
  private chosen: PlanetSel | null = null
  private selfChosen = false
  /* The star of a pair the player chose, null for the pair as a whole, and the one its close-up is of, which for a whole pair is the star that shines (LB-137). */
  private sunPick: SunIndex | null = null
  private selfSun: SunIndex | null = null
  /* The bodies the choice went on from, by itself, since the player last chose. */
  private trail: readonly number[] = []
  /* Something was just selected, so its card is about to open. */
  onSelect: () => void = () => {}
  private readonly d: SelectionControlDeps

  constructor(deps: SelectionControlDeps) {
    this.d = deps
    this.model = deps.model
  }

  get planet(): PlanetSel | null {
    return this.chosen
  }

  get self(): boolean {
    return this.selfChosen
  }

  /* The star of a pair that is looked at: the chosen one, or in the close-up of a whole pair the one shown. */
  get sun(): SunIndex | null {
    return this.selfChosen ? this.selfSun : this.sunPick
  }

  /* Whether a star of a pair is chosen, not the pair. */
  get sunChosen(): boolean {
    return this.sunPick !== null
  }

  private setSelf(on: boolean): void {
    this.selfChosen = on
    this.selfSun = on ? (this.sunPick ?? this.leadOf(this.model.id)) : null
  }

  private leadOf(id: number | null): SunIndex | null {
    const pair = id === null ? null : (this.d.lookup.pairOf?.(id) ?? null)
    return pair === null ? null : leadSunOf(pair)
  }

  dropPlanet(): void {
    this.chosen = null
    this.selfChosen = false
    this.sunPick = null
    this.selfSun = null
    this.trail = []
  }

  /* From one star of a pair up to the pair; its close-up stays on that star for as long as it is on screen. */
  choosePair(): void {
    this.sunPick = null
  }

  /* The pair is one star now. */
  dropSun(): void {
    this.sunPick = null
    this.selfSun = null
  }

  /* The selected body itself as the close-up subject (a star, remnant, hole or rogue planet), as a planet's close-up is for a planet. */
  chooseSelf(): void {
    if (this.model.id !== null && this.chosen === null && !this.selfChosen) {
      this.setSelf(true)
    }
  }

  dropSelf(): void {
    this.setSelf(false)
  }

  snapshot(): SelectionSnapshot {
    const { galaxyWatch } = this.d
    return {
      star: this.model.id,
      planet: this.chosen?.name ?? null,
      following: this.model.following || (galaxyWatch.sel?.following ?? false),
      galaxy: galaxyWatch.sel?.uid ?? null,
    }
  }

  noteClear(reason: string, before: SelectionSnapshot = this.snapshot()): void {
    const log = this.clearLog
    log.push({ reason, at: Math.round(this.d.now()), star: before.star, planet: before.planet, following: before.following, galaxy: before.galaxy })
    if (log.length > CLEAR_LOG_MAX) {
      log.shift()
    }
  }

  clear(reason: string, before?: SelectionSnapshot): void {
    this.noteClear(reason, before)
    this.dropPlanet()
    this.d.galaxyWatch.drop()
    this.model.clear()
  }

  stopFollowing(reason: string): void {
    if (this.snapshot().following) {
      this.noteClear(reason)
    }
    this.dropFollow()
  }

  /* Lets go of every follow, star or galaxy, with no line in the clear log. */
  dropFollow(): void {
    this.model.stopFollowing()
    this.d.galaxyWatch.setFollowing(false)
  }

  /* Follows the selected star itself (not a body of it), unless a follow is already on. */
  followStar(): void {
    if (!this.model.following) {
      this.model.toggleFollow(false)
    }
  }

  /* The follow rides the selected body itself (a planet, a moon, or a body chosen for itself), as the close-up lock does. */
  lockBody(): void {
    lockFollowBody(this.model)
  }

  unlockBody(): void {
    this.model.setFollowBody(false)
  }

  /* The F key: follow or stop following what is selected, a galaxy or a star, and a planet, moon or body chosen for itself as a body. */
  toggleFollow(): void {
    const { galaxyWatch } = this.d
    if (galaxyWatch.sel !== null) {
      galaxyWatch.setFollowing(!galaxyWatch.sel.following)
    } else {
      this.model.toggleFollow(this.bodyOfSelection() !== null)
    }
  }

  /* Follow (or stop following) the selection so that `following` and `followsBody` agree whatever was followed before: a follow carried over from a galaxy or another star is kept, never toggled off. */
  setFollowing(on: boolean): void {
    const { galaxyWatch } = this.d
    if (galaxyWatch.sel !== null) {
      galaxyWatch.setFollowing(on)
    } else if (!on) {
      this.model.stopFollowing()
    } else if (this.model.following) {
      this.model.setFollowBody(this.bodyOfSelection() !== null)
    } else {
      this.model.toggleFollow(this.bodyOfSelection() !== null)
    }
  }

  followKept(): boolean {
    return this.model.following || (this.d.galaxyWatch.sel?.following ?? false)
  }

  /* `sun`: one star of a pair, else the pair as a whole. */
  selectStar(id: number, sun?: SunIndex): void {
    const keepFollow = this.followKept()
    const same = this.selfChosen && this.model.id === id
    const shown = this.selfSun
    this.dropPlanet()
    this.selfChosen = same
    this.sunPick = sun === undefined || this.leadOf(id) === null ? null : sun
    this.selfSun = same ? (this.sunPick ?? shown) : null
    this.d.galaxyWatch.drop()
    retarget(this.model, id, keepFollow, same)
    this.onSelect()
  }

  /* The star the close-up or the choice was on, or was a world of, has died and left another body: the choice goes on with that, as near as it was. */
  passTo(id: number): void {
    const { selfChosen, chosen } = this
    const onBody = this.model.followsBody
    this.goOn(id)
    this.chosen = chosen
    if (selfChosen) {
      this.setSelf(true)
    }
    if (selfChosen || chosen !== null) {
      this.model.setFollowBody(onBody)
    }
  }

  /* The body chosen became the body `id`, not by the player. */
  goOn(id: number): void {
    const from = this.model.id
    const trail = from === null ? [] : [...this.trail, from]
    this.selectStar(id)
    this.trail = trail
  }

  /* Whether the choice came from the body `id` to the one it is on by itself, as that body ended or lost the chosen world. */
  cameFrom(id: number): boolean {
    return this.trail.includes(id)
  }

  /* A slot that is not there (still forming, never formed, lost, rogue or no such planet) has nothing to select: every way of choosing a planet comes through here. */
  slotGone(starId: number, planetIndex: number): boolean {
    const frame = this.d.client.latest
    const at = frame ? indexOfId(frame.id, frame.count, starId) : -1
    return frame !== null && at >= 0 && !isPresent(readSlot(frame, at, this.d.lookup.systemAround(starId), planetIndex))
  }

  selectPlanet(starId: number, planetIndex: number, name: string): void {
    if (this.slotGone(starId, planetIndex)) {
      return
    }
    const keepFollow = this.followKept()
    this.d.galaxyWatch.drop()
    retarget(this.model, starId, keepFollow, true)
    this.dropPlanet()
    this.chosen = { index: planetIndex, name, moon: null }
    this.onSelect()
  }

  selectMoon(starId: number, planetIndex: number, moonIndex: number): void {
    if (this.slotGone(starId, planetIndex)) {
      return
    }
    const keepFollow = this.followKept()
    this.d.galaxyWatch.drop()
    const planet = this.d.lookup.systemAround(starId).planets[planetIndex]
    retarget(this.model, starId, keepFollow, true)
    this.dropPlanet()
    this.chosen = { index: planetIndex, name: planet.name, moon: moonIndex }
    this.onSelect()
  }

  /* An impactor aimed at a planet of the star, selected in place of the planet (LB-129 P2): the planet's slot is kept so its star and system stay the context, and `comet` is the row key. */
  selectComet(starId: number, planetIndex: number, key: number): void {
    if (this.slotGone(starId, planetIndex)) {
      return
    }
    const keepFollow = this.followKept()
    this.d.galaxyWatch.drop()
    const planet = this.d.lookup.systemAround(starId).planets.find((p) => p.index === planetIndex)
    retarget(this.model, starId, keepFollow, true)
    this.dropPlanet()
    this.chosen = { index: planetIndex, name: planet?.name ?? '', moon: null, comet: key }
    this.onSelect()
  }

  /* The comet landed or left: the planet it was aimed at is selected in its place, the follow kept. */
  endComet(): void {
    const c = this.chosen
    if (c !== null && c.comet !== undefined) {
      this.chosen = { index: c.index, name: c.name, moon: null }
    }
  }

  selectGalaxy(uid: number): void {
    if (this.model.id !== null) {
      this.noteClear('select-galaxy')
    }
    this.dropPlanet()
    this.model.clear()
    this.d.galaxyWatch.select(uid)
    this.d.milestones.markDone('galaxy')
    this.onSelect()
  }

  applyBody(b: CloseBody): void {
    if (b.comet !== undefined && b.planetIndex !== null) {
      this.selectComet(b.starId, b.planetIndex, b.comet)
    } else if (b.planetIndex === null) {
      this.selectStar(b.starId, b.sun)
      this.chooseSelf()
    } else if (b.moonIndex === null) {
      this.selectPlanet(b.starId, b.planetIndex, this.d.lookup.systemAround(b.starId).planets[b.planetIndex].name)
    } else {
      this.selectMoon(b.starId, b.planetIndex, b.moonIndex)
    }
  }

  bodyOfSelection(): CloseBody | null {
    if (this.model.id === null) {
      return null
    }
    if (this.chosen === null) {
      return this.selfChosen ? starBody(this.model.id, this.selfSun) : null
    }
    const { comet } = this.chosen
    return { starId: this.model.id, planetIndex: this.chosen.index, moonIndex: this.chosen.moon, ...(comet === undefined ? {} : { comet }) }
  }

  starOfSelection(): TipBody | null {
    return this.model.id === null || this.chosen !== null || this.selfChosen ? null : starBody(this.model.id, this.sunPick)
  }

  starIndex(): number {
    const frame = this.d.client.latest
    if (!frame || this.model.id === null) {
      return -1
    }
    const index = indexOfId(frame.id, frame.count, this.model.id)
    return index >= 0 && hostsSystem(frame.kind[index], frame.sysId[index]) ? index : -1
  }

  /* The index of the selected body when it has a close-up of its own, else -1. */
  selfIndex(): number {
    const frame = this.d.client.latest
    if (!frame || this.model.id === null) {
      return -1
    }
    const index = indexOfId(frame.id, frame.count, this.model.id)
    return index >= 0 && selfKindOf(frame.kind[index], frame.flags[index]) !== null ? index : -1
  }

  planetName(): string {
    if (this.chosen === null || this.model.id === null) {
      return ''
    }
    return this.d.lookup.systemAround(this.model.id).planets[this.chosen.index]?.name ?? this.chosen.name
  }

  endingOfSelection(): string | undefined {
    return this.model.id === null ? undefined : this.d.names.endingOf(this.model.id)
  }

  focusOf(): Focus | null {
    const { galaxyWatch } = this.d
    if (galaxyWatch.sel !== null) {
      return galaxyWatch.selected() === undefined ? null : { kind: 'galaxy', uid: galaxyWatch.sel.uid }
    }
    const body = this.bodyOfSelection()
    if (body !== null) {
      return { kind: 'body', body }
    }
    return this.starFocus()
  }

  /* The selected star, one star of a pair, or a pair as a whole with the star its close-up would be of. */
  starFocus(): Focus | null {
    const { id } = this.model
    if (id === null) {
      return null
    }
    const lead = this.sunPick === null ? this.leadOf(id) : null
    return { kind: 'star', id, ...(this.sunPick === null ? {} : { sun: this.sunPick }), ...(lead === null ? {} : { lead }) }
  }
}
