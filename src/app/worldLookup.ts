import { starTone } from '../render/stars'
import type { PlanetLook } from '../surface/look'
import type { CivLook } from '../surface/civLook'
import { moonAnchorInto, type Point } from '../render/planets'
import { moonWorldOrbit } from '../render/closeScene'
import type { ColonyLook } from '../render/colonies/colonyRule'
import type { StationLook } from '../render/stations/stationRule'
import { civWord } from '../names/civNames'
import { isCloudClass } from '../surface/morphPlan'
import { Z0, type CloseBody } from '../render/closeup'
import { ageHost, habitabilityLight, hostTimeOf, type AgedHost } from '../systems/habitability'
import type { GalaxyTracker } from '../galaxies/tracker'
import type { NameBook, NameRecord } from '../names/book'
import { displayName } from '../names/book'
import { conceivedPlanets, drawnOffsetInto, effectiveSpec, findRogue, hostBornAt, hostCut, hostForming, hostHit, hostMask, hostSystemId, hostTraits, planetStateFor, readSlot, slotStatus, starSystemSeed, systemOfStar, type SlotReading, type Offset, type PlanetSpec, type PlanetState, type StarLight } from '../systems'
import { withoutLostWide } from '../systems/framedSpec'
import { hostCeiling } from '../systems/lost'
import type { ImpactItem } from '../render/impactTypes'
import { lightMassAt, pairAt, type PairDisplay } from '../systems/pairDisplay'
import type { SunIndex } from '../systems/pairStars'
import { bodyPlaceInto } from '../render/strays'
import { pairStarPlace } from '../render/pairPlace'
import { hostClimate, hostHandOf } from '../systems/handRows'
import type { SystemSpec } from '../systems/types'
import { kindName, namedHoverText } from '../ui/describe'
import { rareKindWord } from '../ui/rareWords'
import { lostSlotStatus, type StripSystem } from '../ui/planetStrip'
import { colonyMarkOf, stationMarkOf, type SlotWorks } from '../ui/stripWorksRule'
import { formingNote, systemHistory } from '../ui/systemHistory'
import { impactNote } from '../ui/impactNotes'
import type { RogueCauses } from '../ui/rogueCauses'
import { indexOfId } from '../ui/selection'
import { hoverTextOf } from '../ui/tooltip'
import { remnantWords } from '../ui/remnantWords'
import { remnantBook } from '../render/remnantBook'
import { starMarks } from '../render/rare/markBook'
import type { SunFacts } from '../render/sunFacts'
import { discLoneName } from './rare/birthDiscs'
import { QUIET_NEUTRON_FLAG } from '../ui/describeKind'
import { isCentralHoleState } from '../galaxies/haloRows'
import { Flag, Kind } from '../sim/bodies'
import { pairFactsAt } from './selfFocus'
import { sunName } from './sunName'
import { rotationNow } from '../systems/spin'
import { endingLine, livingLine } from '../ui/yourStars'
import type { SimClient } from '../worker/client'
import { clockOf } from './frameIntake'
import type { FrameData } from '../worker/protocol'
import type { Naming } from './naming'
import { bodyDiscPx, type StarView } from '../render/starDisc'
import type { BodyView } from '../render/view'
import type { LifeBook, LifeFall, LifeTally } from './lifeBook'
import type { LifeRow } from '../features/life/frame'
import { lifeCardLines, lifeStory, peopledLife, type LifeCardLines, type LifeLoss } from '../ui/describeLife'

/* With a frame's or a view's other columns, a pair's two stars each have a place of their own. */
export interface Positions extends Partial<StarView> {
  count: number
  x: ArrayLike<number>
  y: ArrayLike<number>
}

/* The first station over a world, and whose it is or was. */
export interface StationAt {
  civ: number
  look: StationLook
}

export interface WorldLookupDeps {
  seed: number
  client: Pick<SimClient, 'latest'>
  naming: Pick<Naming, 'hostSpecOf'>
  names: Pick<NameBook, 'recordOfBody'>
  galaxies: Pick<GalaxyTracker, 'galaxyNameOfBody'>
  rogueCauses: Pick<RogueCauses, 'get'>
  life?: Pick<LifeBook, 'rowOf' | 'rungOf' | 'lossOf' | 'fallOf' | 'tally'>
  civ?: { markOf(hostId: number, sysId: number, planet: number): CivLook | undefined; dwellersAt?(hostId: number, planet: number): string | undefined; colonyAt?(hostId: number, sysId: number, planet: number): ColonyLook | null; moonBaseAt?(sysId: number, planet: number, moon: number): ColonyLook | null; stationAt?(sysId: number, planet: number): StationAt | null }
}

/* Stateless reads of the world behind a body id: its system, host spec, light, planet state and the text the tooltips and the Your Stars rows show. Every member is an arrow property so a caller may hold it bare. */

export class WorldLookup {
  private readonly followOffset: Offset = { dx: 0, dy: 0 }
  private readonly anchor: Point = { x: 0, y: 0 }
  private readonly d: WorldLookupDeps
  /* The live impactor with this row key (LB-129), handed over by the impact wiring; none until then. */
  comets: (key: number) => ImpactItem | undefined = () => undefined
  /* The impactor of a slot that has landed and is in its afterglow (the flash), handed over the same way. */
  landed: (slot: number) => ImpactItem | undefined = () => undefined

  constructor(deps: WorldLookupDeps) {
    this.d = deps
  }

  readonly systemIdOfBody = (bodyId: number): number => {
    const frame = this.d.client.latest
    const index = frame ? indexOfId(frame.id, frame.count, bodyId) : -1
    return index < 0 || !frame ? bodyId : hostSystemId(frame, index)
  }

  /* The named system as impacts left it: every classification reader takes its planets from here (or from the scene's own effectiveSpec), so a flipped world reads the same everywhere. */
  readonly hostSpecOf = (sysId: number, bodyId?: number): SystemSpec => {
    const frame = this.d.client.latest
    const at = frame && bodyId !== undefined ? indexOfId(frame.id, frame.count, bodyId) : -1
    return effectiveSpec(this.d.naming.hostSpecOf(sysId, bodyId), frame && at >= 0 ? hostTraits(frame, at) : 0, frame && at >= 0 ? hostClimate(frame, at) : 0, frame && at >= 0 ? hostCeiling(frame, at) : 0)
  }

  /* The worlds a view round this star is framed by. */
  readonly systemAround = (starId: number): SystemSpec => {
    const spec = this.hostSpecOf(this.systemIdOfBody(starId), starId)
    const frame = this.d.client.latest
    const at = frame ? indexOfId(frame.id, frame.count, starId) : -1
    return frame && at >= 0 ? withoutLostWide(spec, hostMask(frame, at), hostCut(frame, at), hostForming(frame, at)) : spec
  }

  readonly hostAt = (frame: FrameData, index: number): SystemSpec => effectiveSpec(this.d.naming.hostSpecOf(hostSystemId(frame, index), frame.id[index]), hostTraits(frame, index), hostClimate(frame, index), hostCeiling(frame, index))

  readonly slotAt = (frame: FrameData, hostIndex: number, planetIndex: number): SlotReading => readSlot(frame, hostIndex, this.hostAt(frame, hostIndex), planetIndex)

  /* The slot of a planet by its host's body id, read from the latest frame; absent when the host is not in it. */
  readonly slotOfStar = (starId: number, planetIndex: number): SlotReading => {
    const frame = this.d.client.latest
    const at = frame ? indexOfId(frame.id, frame.count, starId) : -1
    return frame && at >= 0 ? this.slotAt(frame, at, planetIndex) : { state: 'absent', planet: undefined }
  }

  readonly lightMassOf = (frame: FrameData, index: number): number => lightMassAt(this.d.seed, frame, index, frame.id[index], frame.mass[index])

  readonly hostAged = (frame: FrameData, index: number): AgedHost => ageHost(frame.mass[index], pairAt(this.d.seed, frame, index, frame.id[index]), hostTimeOf(frame, index))

  readonly hostLightOf = (frame: FrameData, index: number): StarLight => {
    const host = this.hostAged(frame, index)
    return habitabilityLight(host.mass, host.pair)
  }

  /* The host's look, and with a planet index the rung its life has reached (0 for none): the sim's life table gives it, and a world with no row is lifeless. */
  readonly hostLookOf = (frame: FrameData, index: number, planetIndex?: number): PlanetLook => {
    const host = this.hostAged(frame, index)
    const look: PlanetLook = { metals: frame.z[index], age: frame.age[index], tone: starTone(host.pair === null ? host.mass : host.pair.lightMass), lum: habitabilityLight(host.mass, host.pair).lum }
    if (planetIndex === undefined || this.d.life === undefined) {
      return look
    }
    const civ = this.civOf(frame, index, planetIndex)
    return { ...look, life: this.d.life.rungOf(frame.id[index], planetIndex), ...(civ === undefined ? {} : { civ }) }
  }

  /* How a civilisation shows on this world, or undefined when none does. */
  readonly civOf = (frame: FrameData, index: number, planetIndex: number): CivLook | undefined => this.d.civ?.markOf(frame.id[index], hostSystemId(frame, index), planetIndex)

  /* The colony that stands on this world, or its ruins; null for none. */
  readonly colonyOf = (frame: FrameData, index: number, planetIndex: number): ColonyLook | null => this.d.civ?.colonyAt?.(frame.id[index], hostSystemId(frame, index), planetIndex) ?? null

  /* The base on one of its moons; null for none. */
  readonly moonBaseOf = (frame: FrameData, index: number, planetIndex: number, moon: number): ColonyLook | null => this.d.civ?.moonBaseAt?.(hostSystemId(frame, index), planetIndex, moon) ?? null

  /* The station over this world and the colony on it as the card's row marks them, or null for neither; under a deck of cloud a colony shows nothing. */
  readonly worksOf = (frame: FrameData, index: number, planet: PlanetSpec, state: PlanetState, colony: ColonyLook | null): SlotWorks | null => {
    const station = this.d.civ?.stationAt?.(hostSystemId(frame, index), planet.index) ?? null
    const settled = colony === null || isCloudClass(state.cls) ? null : colony
    if (station === null && settled === null) {
      return null
    }
    return {
      station: station === null ? null : stationMarkOf(station.look, civWord(this.d.seed, station.civ)),
      colony: settled === null ? null : colonyMarkOf(settled, this.d.civ?.dwellersAt?.(frame.id[index], planet.index) ?? ''),
    }
  }

  readonly lifeCardOf = (frame: FrameData, index: number, planetIndex: number): LifeCardLines => {
    const { life } = this.d
    return life === undefined ? {} : lifeCardLines(life.rowOf(frame.id[index], planetIndex), life.lossOf(frame.id[index], planetIndex), frame.epochTime, frame.time)
  }

  /* What the World tab's ladder reads: the sim's row, a loss and the last setback heard this session. */
  readonly lifeFactsOf = (frame: FrameData, index: number, planetIndex: number): { life?: LifeRow; loss?: LifeLoss; fall?: LifeFall } => {
    const book = this.d.life
    if (book === undefined) {
      return {}
    }
    const id = frame.id[index]
    const life = book.rowOf(id, planetIndex)
    const loss = book.lossOf(id, planetIndex)
    const fall = book.fallOf(id, planetIndex)
    return { ...(life === undefined ? {} : { life }), ...(loss === undefined ? {} : { loss }), ...(fall === undefined ? {} : { fall }) }
  }

  get hasLife(): boolean {
    return this.d.life !== undefined
  }

  readonly lifeRungOf = (hostId: number, planetIndex: number): number => this.d.life?.rungOf(hostId, planetIndex) ?? 0

  /* The worlds with life, those under ice and the minds among them, around a galaxy's stars. */
  readonly lifeTallyOf = (members: ReadonlySet<number> | null, slotsOf: (hostId: number) => readonly number[] | undefined): LifeTally => this.d.life?.tally(members, slotsOf) ?? { worlds: 0, ice: 0, minds: 0 }

  /* The word a world's life goes by ('' for none), for a tooltip. */
  readonly lifeWordOf = (hostId: number, planetIndex: number): string => lifeStory(this.d.life?.rowOf(hostId, planetIndex))

  /* The same word, or the people that live there now in place of the wild life. */
  readonly dwellerWordOf = (hostId: number, planetIndex: number): string => {
    const story = this.lifeWordOf(hostId, planetIndex)
    return story === '' ? story : (peopledLife({ story }, this.d.civ?.dwellersAt?.(hostId, planetIndex)).story ?? story)
  }

  readonly worldStateOf = (p: PlanetSpec, frame: FrameData, index: number): PlanetState => planetStateFor(p, this.hostLightOf(frame, index))

  /* What impacts did to this world, from how its effective spec differs from the one the generator made; undefined when nothing visible changed. */
  readonly impactNoteOf = (planet: PlanetSpec, frame: FrameData, index: number, sysId: number): string | undefined => {
    const base = systemOfStar(this.d.seed, sysId).planets.find((p) => p.index === planet.index)
    const note = base === undefined ? undefined : impactNote(base, planet, this.worldStateOf(base, frame, index).cls, this.worldStateOf(planet, frame, index).cls)
    return note === 'oceans delivered by impacts' && (((hostHandOf(frame, frame.id[index])?.comet ?? 0) >>> planet.index) & 1) !== 0 ? 'oceans from your comet' : note
  }

  readonly siblingStrip = (frame: FrameData, index: number, spec: SystemSpec, sysId: number, mask: number, cut: number, current?: number, savedOf?: (sysId: number, planetIndex: number) => boolean): StripSystem => {
    const forming = hostForming(frame, index)
    const host = forming === 0 ? spec : { ...spec, planets: conceivedPlanets(spec.planets, forming) }
    const conditions = host.planets.map((p) => slotStatus(p, mask, cut, forming))
    const states = host.planets.map((p) => this.worldStateOf(p, frame, index))
    const colony = host.planets.map((p) => this.colonyOf(frame, index, p.index))
    const strip: StripSystem = {
      key: frame.id[index],
      starSeed: starSystemSeed(this.d.seed, sysId),
      look: this.hostLookOf(frame, index),
      ...(this.d.civ === undefined ? {} : { civ: host.planets.map((p) => this.civOf(frame, index, p.index)), colony, works: host.planets.map((p, k) => (conditions[k] === null ? this.worksOf(frame, index, p, states[k], colony[k]) : null)) }),
      ...(this.d.life === undefined ? {} : { life: host.planets.map((p) => this.d.life?.rungOf(frame.id[index], p.index) ?? 0), lifeWords: host.planets.map((p) => this.dwellerWordOf(frame.id[index], p.index)) }),
      planets: host.planets,
      states,
      statuses: host.planets.map((p, k) => {
        const entry = this.d.rogueCauses.get(sysId, p.index)
        const rogue = conditions[k] === 'stripped' && findRogue(frame, sysId, p.index) >= 0
        return lostSlotStatus(conditions[k], entry?.cause, rogue)
      }),
    }
    if (savedOf !== undefined) {
      strip.saved = host.planets.map((p) => savedOf(sysId, p.index))
    }
    if (current !== undefined) {
      strip.current = forming === 0 ? current : host.planets.findIndex((p) => p.index === current)
    }
    const changed = hostTraits(frame, index) === 0 && hostClimate(frame, index) === 0 ? [] : host.planets.map((p) => this.impactNoteOf(p, frame, index, sysId))
    if (forming !== 0) {
      const bornAt = hostBornAt(frame, index)
      const systemAge = bornAt >= 0 ? frame.time - bornAt : frame.age[index]
      strip.notes = host.planets.map((p, k) => (conditions[k] === 'forming' ? formingNote(this.d.seed, sysId, p, systemAge) : (changed[k] ?? '')))
    } else if (changed.some((note) => note !== undefined)) {
      strip.notes = changed.map((note) => note ?? '')
    }
    const lost = conditions.filter((condition) => condition === 'stripped' || condition === 'engulfed').length
    strip.history = systemHistory({ worldSeed: this.d.seed, sysId, planets: host.planets, lost, impacts: { time: frame.time, bornAt: hostBornAt(frame, index), hit: hostHit(frame, index) } })
    return strip
  }

  /* How large a body of the view is drawn. */
  readonly discPx = (view: BodyView, index: number, zoom: number): number => bodyDiscPx(view, index, zoom, this.d.seed)

  /* The pair a body is, by its id, null for a lone star or a body that is gone. */
  readonly pairOf = (bodyId: number): PairDisplay | null => {
    const frame = this.d.client.latest
    const at = frame ? indexOfId(frame.id, frame.count, bodyId) : -1
    return frame && at >= 0 ? pairAt(this.d.seed, frame, at, bodyId) : null
  }

  /* Where a star is, one of a pair (`sun`) or the pair as a whole; `zoom` when it is asked for another zoom than the view's, as by a flight for its end. A star the pair no longer has is the one that is left. */
  readonly starWorld = (starId: number, view: Positions, systemTime: number, out: Point, zoom = view.pairs?.zoom ?? 0, sun?: SunIndex, lead?: SunIndex): boolean => {
    const at = view.id === undefined ? -1 : indexOfId(view.id, view.count, starId)
    if (at < 0) {
      return false
    }
    if (view.radius !== undefined && (view.pairStage?.[at] ?? 0) > 0) {
      pairStarPlace(out, view as Positions & StarView, at, starId, { sun, lead, zoom, seed: this.d.seed, t: systemTime, spec: this.systemAround(starId) })
      return true
    }
    bodyPlaceInto(out, view, at)
    return true
  }

  /* What a star's worlds circle. The page's view has it as the star's place; a frame as the sim sent it has a pair on its common centre, though the worlds of a mid or wide one circle A. */
  private worldsMiddle(starId: number, at: number, view: Positions, systemTime: number, out: Point, zoom = Z0): void {
    out.x = view.x[at]
    out.y = view.y[at]
    if (view.pairs === undefined && (view.pairStage?.[at] ?? 0) > 0 && this.pairOf(starId)?.regime !== 'close') {
      this.starWorld(starId, view, systemTime, out, zoom, 0)
    }
  }

  readonly focusWorld = (b: CloseBody, view: Positions, systemTime: number, out: Point, zoom?: number): boolean => {
    if (b.planetIndex === null) {
      return this.starWorld(b.starId, view, systemTime, out, zoom, b.sun)
    }
    if (view.id === undefined) {
      return false
    }
    const at = indexOfId(view.id, view.count, b.starId)
    const spec = this.systemAround(b.starId)
    const planet = spec.planets[b.planetIndex]
    if (at < 0 || planet === undefined || this.slotOfStar(b.starId, b.planetIndex).state !== 'present') {
      return false
    }
    this.worldsMiddle(b.starId, at, view, systemTime, out, zoom)
    if (b.comet !== undefined) {
      const item = this.comets(b.comet)
      if (item === undefined) {
        return false
      }
      out.x += item.dx
      out.y += item.dy
      return true
    }
    drawnOffsetInto(this.followOffset, planet.x, planet.e, planet.omega, planet.m0, planet.period, systemTime)
    out.x += this.followOffset.dx
    out.y += this.followOffset.dy
    const moonIndex = b.moonIndex
    const moon = moonIndex === null ? undefined : planet.moons[moonIndex]
    if (moon !== undefined && moonIndex !== null) {
      moonAnchorInto(this.anchor, 0, 0, moonWorldOrbit(spec, b.planetIndex, moonIndex), moon, systemTime)
      out.x += this.anchor.x
      out.y += this.anchor.y
    }
    return true
  }

  readonly quietFlag = (frame: FrameData, index: number): number => (frame.kind[index] === Kind.NeutronStar && !rotationNow(Kind.NeutronStar, frame.mass[index], frame.age[index], 0, frame.rot[index], frame.rotAge[index]).pulsar ? QUIET_NEUTRON_FLAG : 0)

  /* What the pointer says of a body, a rare star by what makes it rare (LB-144). */
  private bodyHover(frame: FrameData, index: number): string {
    const [id, kind, mass, pair] = [frame.id[index], frame.kind[index], frame.mass[index], pairAt(this.d.seed, frame, index, frame.id[index])]
    const flags = frame.flags[index] | this.quietFlag(frame, index)
    const rare = kind === Kind.Star && pair === null ? (discLoneName(id, false) ?? rareKindWord(kindName(kind, flags, mass), starMarks.of(id))) : undefined
    const name = rare ?? remnantWords.nameOf(id, { hole: remnantBook.shownHole(id), neutron: remnantBook.shownNeutron(id) })
    return hoverTextOf(kind, mass, flags, frame.progenitor[index], pair, isCentralHoleState(frame.holeState[index]), name)
  }

  private sunHover({ id, mass, giant, dwarf }: SunFacts): string {
    const [kind, flags] = [dwarf ? Kind.WhiteDwarf : Kind.Star, giant ? Flag.Giant : 0]
    return hoverTextOf(kind, mass, flags, 0, null, false, dwarf ? undefined : rareKindWord(kindName(kind, flags, mass), starMarks.of(id)))
  }

  readonly hoverOf = (frame: FrameData, index: number, sun?: SunIndex): string => {
    const star = sun === undefined ? undefined : pairFactsAt(this.d.seed, frame, index, sun, false)?.suns[sun]
    const base = star !== undefined ? this.sunHover(star) : this.bodyHover(frame, index)
    const rec = this.d.names.recordOfBody(frame.id[index])
    if (rec === undefined) {
      return base
    }
    return namedHoverText({ name: star === undefined || sun === undefined ? displayName(rec) : sunName(displayName(rec), sun), tag: systemOfStar(this.d.seed, rec.origin).designation }, base)
  }

  readonly stateOfStar = (rec: NameRecord): string => {
    if (rec.ended !== undefined) {
      return endingLine(rec, clockOf(this.d.client.latest))
    }
    const frame = this.d.client.latest
    const index = frame && rec.body !== null ? indexOfId(frame.id, frame.count, rec.body) : -1
    const kind = frame && index >= 0 ? kindName(frame.kind[index], frame.flags[index], frame.mass[index]) : ''
    const galaxy = rec.body === null ? undefined : this.d.galaxies.galaxyNameOfBody(rec.body)
    return livingLine(kind, galaxy)
  }
}
