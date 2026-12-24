import type { SimEvent } from '../engine/events'
import { STAGE } from '../systems/civ/config'
import { HueBook } from '../render/civHues'
import type { ColonyLook } from '../render/colonies/colonyRule'
import { moonBaseOf } from '../render/mining/miningRule'
import type { CivScene } from '../render/territoryScene'
import type { CraftLeg, SystemCraft } from '../render/trafficTypes'
import type { FrameData } from '../worker/protocol'
import { CivBook } from './civBook'
import { CivFx } from './civFx'
import type { CivNods } from './civNods'
import { CivMapBuilder, type CivAnchor, type CivSceneInput, type WorldLabel } from './civMap'
import { CivShapes } from './civShapes'
import { SwarmIndex } from './civSwarms'
import { hueOrFixed, SwarmScene } from './swarmScene'
import { CraftScene } from './craftScene'
import { GuardScene, type WatchedLog } from './guardScene'
import { SightScene } from './sightScene'
import { StationScene } from './stationScene'
import type { TripRows } from './tripBook'
import { TripScene } from './tripScene'
import type { StationAt } from './worldLookup'
import type { WorldWatch } from './worldWatch'
import { YardScene } from './yardScene'
import { RULES } from './zoomLadder'

export type { CivAnchor, CivSceneInput, WorldLabel } from './civMap'

/* The civ layer on the map (LB-9 C4, LB-124 map A): reads the sim's civ tables and events, keeps each civ's shape (CivShapes, rebuilt only when the tables change) and builds each tick's screen-space scene (CivMapBuilder). A civ's hue is unique among the civs in view and as unlike theirs as the hues allow (HueBook); a civ out of view still holds one, picked against the civs of its galaxy, so the rail, the banners, the globe and the map agree. */

export interface CivTally {
  live: number
  starfaring: number
  lights: number
  ended: number
}

/* A civ counts as in view when anything of it is drawn: every mark reaches at most this far past the screen edge. */
const IN_VIEW_PAD = 30
const RELEASE_EVERY_S = 1
const SAMPLE_LIMIT = 600
const NO_ROWS: WorldWatch['rows'] = []

export class CivLayer {
  readonly book = new CivBook()
  readonly fx = new CivFx()
  readonly hues = new HueBook()
  readonly shapes = new CivShapes()
  /* Which peoples are nods to classic science fiction, set by CivPage, which has the newest frame. */
  nods: CivNods | null = null
  /* The swarm table (W5), synced by CivPage from the client's store. */
  readonly swarms = new SwarmIndex()
  private readonly swarmScene = new SwarmScene()
  private readonly craftScene = new CraftScene()
  private readonly stationScene = new StationScene()
  private readonly guardScene = new GuardScene()
  private readonly yardScene = new YardScene()
  private readonly sightScene: SightScene
  /* The home worlds' records, set by CivPage: which are at war, and the log of the watched one. */
  worldWatch: Pick<WorldWatch, 'rows' | 'watched' | 'detailOf'> | null = null
  private warRows = NO_ROWS
  readonly trips = new TripScene()
  readonly map: CivMapBuilder
  readonly buildMs: number[] = []
  readonly drawMs: number[] = []
  readonly readMs: number[] = []
  readonly domMs: number[] = []
  private releaseAt = 0

  /* `seed` is the universe's. */
  constructor(seed = 0) {
    this.sightScene = new SightScene(seed, (civ) => this.nods?.nodOf(civ) ?? null)
    this.map = new CivMapBuilder(this.book, this.fx, this.hues, this.shapes)
  }

  get seen(): boolean {
    return this.map.seen
  }

  get anchors(): readonly CivAnchor[] {
    return this.map.anchors
  }

  get worlds(): readonly WorldLabel[] {
    return this.map.worlds
  }

  noteEvent(event: SimEvent, at: number): void {
    switch (event.type) {
      case 'civFounded':
        this.fx.pulse(event.sysId, event.civ, event.parent >= 0 ? 'split' : 'found', at)
        return
      case 'civPattern':
        if (event.phase === 'end') {
          this.fx.phase.delete(event.civ)
        } else {
          this.fx.phase.set(event.civ, event.phase === 'phase' ? 1 : 0)
        }
        return
      case 'civContact':
        this.fx.pulse(-1, event.civ, 'meet', at)
        this.fx.pulse(-1, event.other, 'meet', at)
        return
      case 'civEnded': {
        const info = this.book.civs.get(event.civ)
        const home = info === undefined ? -1 : this.book.homeSysOf(info)
        if (home >= 0) {
          this.fx.embers.push({ sys: home, civ: event.civ, born: at })
        }
        return
      }
      default:
        return
    }
  }

  observe(frame: FrameData, at: number): void {
    const begin = performance.now()
    const rows = this.worldWatch?.rows ?? NO_ROWS
    const read = this.book.read(frame)
    if (read || rows !== this.warRows) {
      this.warRows = rows
      this.guardScene.read(this.book, rows)
    }
    if (read) {
      this.fx.noteRead(this.book, at)
      this.shapes.sync(this.book)
      push(this.readMs, performance.now() - begin)
    }
  }

  tally(): CivTally {
    const b = this.book
    let starfaring = 0
    for (const info of b.civs.values()) {
      if (info.stage === STAGE.starfaring) {
        starfaring++
      }
    }
    let lights = 0
    for (let r = 0; r < b.count; r++) {
      if (!b.isMark(r)) {
        lights++
      }
    }
    return { live: b.civs.size, starfaring, lights, ended: b.ended.size }
  }

  inViewCivs(): number[] {
    return [...this.map.inView].sort((p, q) => p - q)
  }

  noteDrawn(ms: number): void {
    push(this.drawMs, ms)
  }

  noteDom(ms: number): void {
    push(this.domMs, ms)
  }

  /* The scene for this tick, or null when there is nothing to draw (no civ yet, and inside a system none that ended): the layer then writes no pixel. */
  scene(input: CivSceneInput): CivScene | null {
    const b = this.book
    const fx = this.fx
    if (b.civs.size === 0 && b.count === 0 && fx.embers.length === 0 && fx.fades.length === 0 && fx.pulses.length === 0 && this.swarms.size === 0 && (b.epitaphs.size === 0 || !RULES.systemCraft.shown(input))) {
      this.map.seen = false
      this.map.anchors.length = 0
      this.map.worlds.length = 0
      return null
    }
    const begin = performance.now()
    fx.step(b, input.at, input.still === true)
    this.shapes.sync(b)
    this.map.placeRows(input)
    this.assignHues(input)
    this.map.plated = this.swarms.plated
    const out = this.map.build(input)
    out.swarms = this.swarms.byHost
    this.swarmScene.sync(b, this.swarms, this.hues)
    out.swarmHue = this.swarmScene.hues
    out.homeRings = this.swarmScene.rings
    out.swarmSpin = fx.clock.flow
    this.placeCraft(out, input)
    this.release(input.at)
    push(this.buildMs, performance.now() - begin)
    return out
  }

  /* The watched system's trip table (TripWatch's store): its trips are drawn one for one at a slow clock. */
  setTrips(rows: TripRows): void {
    this.trips.attach(rows)
  }

  /* One star's craft by its body id, for the card at any zoom. */
  craftAt(host: number): SystemCraft | undefined {
    this.craftScene.sync(this.book, this.swarms, this.hues, this.fx.phase)
    return this.craftScene.craft.get(host)
  }

  /* The base on a moon of a people's seat, or null for none. */
  moonBaseAt(sys: number, slot: number, moon: number): ColonyLook | null {
    this.stationScene.sync(this.book, this.hues, this.fx.phase)
    const seat = this.stationScene.homes.get(sys)?.find((s) => s.slot === slot)
    return seat === undefined ? null : moonBaseOf(seat.looks[0], moon, seat.hue)
  }

  /* The first station over a world and whose it is, or null for none. */
  stationAt(sys: number, slot: number): StationAt | null {
    this.stationScene.sync(this.book, this.hues, this.fx.phase)
    const seat = this.stationScene.homes.get(sys)?.find((s) => s.slot === slot)
    return seat === undefined ? null : { civ: seat.civ, look: seat.looks[0] }
  }

  /* The launch legs placed this tick. */
  get craftLegs(): readonly CraftLeg[] {
    return this.craftScene.legs
  }

  /* A stamp of one star's craft, for the card's cache. */
  craftKey(host: number): string {
    const c = this.craftAt(host)
    return c === undefined ? '' : `${c.hops}.${c.busy}.${c.habitats}.${c.builders}.${Math.round(c.swarm * 100)}`
  }

  private readonly civHue = (civ: number): number => hueOrFixed(this.hues, civ)

  /* The system view's craft (LB-133 step 6): only where the ladder shows them, so the map and galaxy zooms pay nothing. */
  private placeCraft(out: CivScene, input: CivSceneInput): void {
    const shown = RULES.systemCraft.shown(input)
    out.craftAlpha = shown ? RULES.systemCraft.alpha(input) : 0
    out.craftYears = this.fx.clock.years
    out.craftPace = this.fx.clock.pace
    this.trips.step(this.book.worldYear, input.still === true ? 0 : this.book.yearsPerSecond, input.at)
    this.trips.into(out)
    if (!shown) {
      out.craft = this.craftScene.craft
      this.craftScene.legs.length = 0
      out.craftLegs = this.craftScene.legs
      return
    }
    this.craftScene.sync(this.book, this.swarms, this.hues, this.fx.phase)
    this.craftScene.placeLegs(this.book, this.fx, input.view, this.civHue)
    out.civHue = this.civHue
    out.craft = this.craftScene.craft
    out.craftLegs = this.craftScene.legs
    this.stationScene.sync(this.book, this.hues, this.fx.phase)
    out.stations = this.stationScene.homes
    out.stationClock = this.stationScene.clock(this.book.worldYear, this.fx.clock.flow)
    const still = input.still === true
    out.mineClock = still ? 0 : this.fx.clock.flow
    this.guardScene.sync(this.book, this.hues, this.watchedLog(), out.stationClock, still)
    out.guards = this.guardScene.sites
    this.yardScene.sync(this.book, this.craftScene, this.hues, out.stationClock, still)
    out.yards = this.yardScene.sites
    this.sightScene.sync(this.book, this.guardScene.sites, this.hues, out.stationClock, still)
    out.sights = this.sightScene.sites
    out.worldYear = this.book.worldYear
  }

  private watchedLog(): WatchedLog | null {
    const world = this.worldWatch?.watched ?? null
    const detail = world === null ? null : (this.worldWatch?.detailOf(world.sysId, world.slot) ?? null)
    return world === null || detail === null ? null : { civ: detail.civ, sysId: world.sysId, slot: world.slot, log: detail.log }
  }

  private assignHues(input: CivSceneInput): void {
    const b = this.book
    const map = this.map
    const seen = map.inView
    seen.clear()
    for (let r = 0; r < b.count; r++) {
      if (!seen.has(b.civ[r]) && map.onScreen(input, r, IN_VIEW_PAD)) {
        seen.add(b.civ[r])
      }
    }
    for (const info of b.civs.values()) {
      if (!seen.has(info.id) && map.screen(input, b.capitalSysOf(info), IN_VIEW_PAD) !== null) {
        seen.add(info.id)
      }
    }
    for (const e of this.fx.embers) {
      if (!seen.has(e.civ) && map.screen(input, e.sys, IN_VIEW_PAD) !== null) {
        seen.add(e.civ)
      }
    }
    const parentOf = (civ: number): number => b.civs.get(civ)?.parent ?? -1
    const peersOf = (civ: number): number[] => {
      const galaxy = b.civs.get(civ)?.galaxy ?? -1
      return galaxy < 0 ? [] : [...b.civs.values()].filter((info) => info.galaxy === galaxy).map((info) => info.id)
    }
    this.hues.assign([...seen].sort((p, q) => p - q), parentOf, (civ) => b.civs.get(civ)?.lights ?? 0, peersOf)
    const rest: number[] = []
    for (const civ of b.civs.keys()) {
      if (!seen.has(civ) && this.hues.hueOf(civ) < 0) {
        rest.push(civ)
      }
    }
    if (rest.length > 0) {
      this.hues.fill(rest.sort((p, q) => (b.civs.get(q)?.lights ?? 0) - (b.civs.get(p)?.lights ?? 0) || p - q), seen, parentOf, peersOf)
    }
  }

  /* A civ gives its hue back once it has ended and nothing of it still shows. */
  private release(at: number): void {
    if (at < this.releaseAt) {
      return
    }
    this.releaseAt = at + RELEASE_EVERY_S
    for (const civ of this.hues.holders()) {
      if (!this.book.civs.has(civ) && !this.fx.holds(civ)) {
        this.hues.release(civ)
      }
    }
  }
}

function push(list: number[], ms: number): void {
  list.push(ms)
  if (list.length > SAMPLE_LIMIT) {
    list.shift()
  }
}
