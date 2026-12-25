import { loneDiscOf } from '../../render/birthDisc/loneBook'
import { starMarks } from '../../render/rare/markBook'
import { birthDiscCard, loneDiscLines } from '../../ui/birthDiscCard'
import { trojanCard } from '../../ui/trojanCard'
import { wornPlanet, wornWorldCard } from '../../ui/wornWorldCard'
import { rareStarLines } from '../../ui/rareWords'
import type { PlanetSpec, PlanetState } from '../../systems/types'
import { discLoneName } from '../rare/birthDiscs'
import { shownHistory, shownMorph } from '../galaxyKind'
import { morphLabel } from '../../galaxies/morphology'
import { ADRIFT, aroundOf } from '../../render/living/around'
import { Flag, Kind } from '../../sim/bodies'
import { moonKind, planetSeed } from '../../surface'
import { type Offset, cardSystem, conceivedPlanets, drawnOffsetInto, formingCount, hostCut, hostForming, hostMask, hostSystemId, presentPlanets, starSystemSeed, visibleSpec } from '../../systems'
import { pairAt } from '../../systems/pairDisplay'
import { cardLines, endedStatusText, galaxyCardLines, moonCardLines, planetCardLines, rogueCardLines, systemSummary } from '../../ui/describe'
import { moonStripOf } from '../../ui/moonStrip'
import type { SystemPlace, SystemRowView } from '../../ui/systemRow'
import type { MoonKeysView } from '../../ui/moonKeys'
import { lifeIceLine, lifeMindsLine, lifeOnSuffix, peopledLife } from '../../ui/describeLife'
import { galaxyFact, moonFact, planetFact, starFact } from '../../ui/focusFacts'
import { PairCard } from '../pairCard'
import { portraitLookOf } from '../portraitLook'
import { platesHold } from '../selfFocus'
import { keepsPicture, shownSun } from '../shownSun'
import { selfCardLine } from '../../ui/selfCardLines'
import { describeHole, describeNeutron, remnantWords } from '../../ui/remnantWords'
import { selfKindOf } from '../../render/selfKind'
import { isBrownDwarf } from '../../systems/rareStars'
import { rotationNow } from '../../systems/spin'
import { metalsBlock } from '../../systems/formation'
import { barrenLine, galaxyMetalLines, metalsLine, metalsTip } from '../../ui/describeMetals'
import { refFor } from '../savedBodies'
import { type Vec2, portraitLightInto } from '../../ui/portrait'
import { formatYearsShort, keplerYears, yearsOf } from '../../ui/timeScale'
import type { FrameData } from '../../worker/protocol'
import { clockOf } from '../frameIntake'
import { Camera, SYSTEM_SHOWN_ALPHA } from '../../render/camera'
import type { SceneRenderer } from '../../render/scene'
import type { SavedBook } from '../savedBodies'
import type { InfoCard } from '../../ui/infoCard'
import type { FateEndLatch } from '../../ui/fate'
import type { RogueCauses } from '../../ui/rogueCauses'
import type { SelectionView } from '../../ui/selection'
import type { GalaxyWatch } from '../galaxies'
import type { Naming } from '../naming'
import type { SettingsUi } from '../settingsWiring'
import type { CameraControl } from '../cameraControl'
import type { CloseUp } from '../closeUp'
import type { EndedStar } from '../endedStar'
import type { Markers } from '../markers'
import type { SelectionControl } from '../selectionControl'
import { originSpecOf } from '../originSpec'
import type { WorldLookup } from '../worldLookup'
import type { TickContext } from '../tickContext'
import type { CivCardFacts, CivPage } from '../civWiring'
import type { CardPlace } from '../../ui/cardFrame'
import type { CardIcon } from '../../ui/cardIcons'
import { worldPicture } from '../../ui/worldFacts'
import { ROGUE_TEMP_K, rogueClassOf } from '../../render/closeRogue'
import { roguePath, starPath } from '../../ui/lifePath'
import type { SpeedControl } from '../../ui/speed'
import { morphBook } from '../../render/morphBook'
import { worldLookOf } from '../../render/morphSlot'
import { shownLookOf, shownTempOf } from '../../surface/morph'
import type { HandWiring } from '../handWiring'
import type { TrafficView } from '../../ui/trafficRow'
import type { ShareView } from '../../ui/shareBar'
import type { WorldViews } from '../worldViews'
import type { WorldPlace } from '../worldWatch'
import { showCometCard } from '../cometCard'

const COMET_MARK_PX = 2
const NO_MOON = -1
const NO_HOST = { designation: '', planets: [], belts: [] }

/* The card's kind picture for a body that is not a planet or moon. */
function kindIcon(kind: number, flags: number, mass: number, pair: boolean): CardIcon {
  if (kind === Kind.Star) {
    return pair ? 'binary' : isBrownDwarf(mass) ? 'brown' : 'star'
  }
  if (kind === Kind.WhiteDwarf) {
    return 'dwarf'
  }
  if (kind === Kind.NeutronStar) {
    return 'neutron'
  }
  if (kind === Kind.BlackHole) {
    return 'hole'
  }
  return kind === Kind.Planet && (flags & Flag.Rogue) !== 0 ? 'rogue' : 'cloud'
}

/* A world without a sun: its picture keeps one light. */
const STILL = { dx: 0, dy: 0 }

export interface CardPhaseDeps {
  params: { seed: number }
  camera: Camera
  scene: SceneRenderer
  cam: CameraControl
  selection: SelectionView
  card: InfoCard
  savedBook: Pick<SavedBook, 'hasRef' | 'planetSaved'>
  naming: Naming
  galaxyWatch: GalaxyWatch
  rogueCauses: RogueCauses
  settingsUi: SettingsUi
  selector: SelectionControl
  lookup: WorldLookup
  markers: Markers
  closeUp: CloseUp
  fateEnd: Pick<FateEndLatch, 'ended'>
  ended: Pick<EndedStar, 'offer'>
  civPage: Pick<CivPage, 'cardFor' | 'galaxyLine' | 'galaxyShare' | 'layer' | 'trafficFor'>
  speed: Pick<SpeedControl, 'paused'>
  hand: Pick<HandWiring, 'cardOf'>
  worldViews: Pick<WorldViews, 'sync' | 'cardFor' | 'paintFor' | 'nameAt'>
}

export class CardPhase {
  private readonly portraitOffset: Offset = { dx: 0, dy: 0 }
  private readonly portraitLight: Vec2 = { x: 0, y: 0 }
  private readonly d: CardPhaseDeps

  constructor(deps: CardPhaseDeps) {
    this.d = deps
  }

  /* `pictured`: its picture stays close by (keepsPicture). */
  private selfClose(kind: number, flags: number, pictured = false): void {
    this.d.card.setSelfClose(!pictured && selfKindOf(kind, flags) !== null && this.d.closeUp.closeShown())
  }

  private pairAt({ view, systemTime }: TickContext, frame: FrameData, index: number): PairCard | null {
    const { params, naming, lookup, civPage } = this.d
    const id = frame.id[index]
    const pair = pairAt(params.seed, frame, index, id)
    if (pair === null) {
      return null
    }
    const title = lookup.hostSpecOf(hostSystemId(frame, index), id).designation
    const named = naming.namingOf(id, frame.kind[index], title)
    return PairCard.of({ seed: params.seed, frame, index, pair, t: systemTime, name: named?.name ?? title, naming: named, pairs: view.pairs, civs: civPage.layer })
  }

  /* The part of the selection the picture needs: its marker, and the camera's hold on it. */
  private mark(c: TickContext, frame: FrameData): void {
    const { cam, selection, galaxyWatch, selector, lookup, markers } = this.d
    const { at, index, systemAlpha, view, systemTime, trackedGalaxy, galaxyNow } = c
    morphBook.tick(at, this.d.speed.paused)
    if (index >= 0) {
      c.labelStarId = selection.id ?? undefined
      c.selected = markers.bodyMarker(view, index, selector.sun)
      const impactor = selector.planet?.comet === undefined ? undefined : lookup.comets(selector.planet.comet)
      if (selector.planet !== null && systemAlpha >= SYSTEM_SHOWN_ALPHA) {
        c.selected = impactor === undefined ? markers.planetMarker(view, index, hostSystemId(frame, index), selector.planet.index, systemTime, selector.planet.moon).marker : { x: view.x[index] + impactor.dx, y: view.y[index] + impactor.dy, r: COMET_MARK_PX / this.d.camera.zoom, px: COMET_MARK_PX }
      }
      cam.followStar(at, view, index, frame.id[index], systemTime)
    } else if (trackedGalaxy !== undefined && galaxyWatch.sel?.following === true && galaxyNow !== null) {
      cam.followGalaxy(at, galaxyWatch.sel.uid, galaxyNow.x, galaxyNow.y, frame.period)
    }
  }

  /* An arriving universe's first ticks only mark the selection; its card comes once the rail stands, where it then stays. */
  show(c: TickContext, frame: FrameData): void {
    this.mark(c, frame)
    if (c.arriving > 0) {
      return
    }
    const { params, scene, selection, card, naming, galaxyWatch, rogueCauses, settingsUi, selector, lookup, closeUp, savedBook, fateEnd, ended } = this.d
    card.setEnded(fateEnd.ended)
    if (card.renaming && naming.renameStale()) {
      card.cancelRename()
    }
    const { at, realTime, index, status, systemTime, trackedGalaxy, galaxyNow } = c
    let civ: CivCardFacts | null = null
    let galaxyCiv: string | null = null
    let galaxyShare: ShareView | null = null
    let traffic: TrafficView | null = null
    let place: CardPlace | null = null
    let handSlot: number | null = null
    let home: WorldPlace | null = null
    let noting = false
    const duo = index >= 0 ? this.pairAt(c, frame, index) : null
    const sun = duo === null ? null : shownSun(selector, closeUp)
    const own = duo === null || sun === null ? null : duo.sun(sun)
    /* One star's name is its pair's, so nothing is typed on its card. */
    if (own !== null && card.renaming) {
      card.cancelRename()
    }
    const portrait = index < 0 || selector.planet !== null ? null : (own?.look ?? duo?.look ?? portraitLookOf(params.seed, frame, index, this.d.civPage.layer, realTime))
    card.setStarPortrait(portrait, realTime)
    if (index >= 0) {
      const ref = refFor(selection.id, selector.planet)
      const savedWorld = (system: number, planetIndex: number): boolean => savedBook.planetSaved(system, planetIndex)
      card.setBookmarked(ref !== null && savedBook.hasRef(ref))
      const sysId = hostSystemId(frame, index)
      const rogueHere = frame.kind[index] === Kind.Planet && (frame.flags[index] & Flag.Rogue) !== 0
      const shown = cardSystem(params.seed, frame.kind[index], frame.sysId[index], frame.id[index], rogueHere)
      const host = shown === null ? NO_HOST : rogueHere ? originSpecOf(lookup, frame, index) : lookup.hostSpecOf(sysId, frame.id[index])
      const mask = hostMask(frame, index)
      const cut = hostCut(frame, index)
      const forming = hostForming(frame, index)
      const impactor = selector.planet?.comet === undefined ? undefined : lookup.comets(selector.planet.comet)
      if (impactor !== undefined && selector.planet !== null) {
        const struck = host.planets.find((p) => p.index === impactor.slot)
        if (struck !== undefined) {
          const { cls, tempK } = lookup.worldStateOf(struck, frame, index)
          card.target.colony = lookup.colonyOf(frame, index, struck.index)
          card.target.show(struck, cls, starSystemSeed(params.seed, sysId), struck.index, tempK, lookup.hostLookOf(frame, index, struck.index))
          drawnOffsetInto(this.portraitOffset, struck.x, struck.e, struck.omega, struck.m0, struck.period, systemTime)
          card.target.frame(systemTime, portraitLightInto(this.portraitLight, this.portraitOffset), at)
        }
        showCometCard(card, impactor, struck?.name ?? '', selection.following, closeUp.closeShown())
      } else if (selector.planet !== null) {
        const planet = host.planets[selector.planet.index]
        const hostName = host.designation
        const mass = lookup.lightMassOf(frame, index)
        const planetInfo = lookup.worldStateOf(planet, frame, index)
        const planetYears = keplerYears(planetInfo.aAU, mass)
        const planetStrip = shown === null ? undefined : lookup.siblingStrip(frame, index, host, sysId, mask, cut, selector.planet.index, savedWorld)
        const { index: slot, moon } = selector.planet
        const starIcon = kindIcon(frame.kind[index], frame.flags[index], frame.mass[index], duo !== null)
        const moons = moonStripOf(frame.id[index], planetSeed(starSystemSeed(params.seed, sysId), slot), planet, planetInfo, moon ?? NO_MOON)
        const rowAt = (at: SystemPlace, keys: MoonKeysView): SystemRowView => ({ at, planet: slot, star: { icon: starIcon, name: hostName }, suns: duo?.keys(null), moons: keys })
        let moonPortrait: { spec: PlanetSpec; state: PlanetState; seed: number } | null = null
        if (selector.planet.moon !== null && planet.moons[selector.planet.moon] !== undefined) {
          const moonLines = moonCardLines(planet.moons[selector.planet.moon], planet.name, planetYears, planet.period, moonKind(planet.moons[selector.planet.moon], planetInfo.cls, planetSeed(starSystemSeed(params.seed, sysId), selector.planet.index), selector.planet.moon))
          moonLines.naming = naming.namingOfSubject({ kind: 'planet', sysId, hostId: frame.id[index], index: selector.planet.index, moon: selector.planet.moon })
          c.focusFact = moonFact(moonLines)
          card.setKind('moon')
          card.showMoon(moonLines, selection.following)
          card.setSystem(planetStrip, rowAt('moon', { tips: moons.tips ?? [], current: moon }))
          card.setWorld(worldPicture({ planet, state: planetInfo, light: lookup.hostLightOf(frame, index), tone: lookup.hostLookOf(frame, index, slot).tone, epochNow: frame.epochTime, gameNow: frame.time }))
          const moonSpec = moons.planets.find((spec) => spec.index === selector.planet?.moon)
          moonPortrait = moonSpec === undefined ? null : { spec: moonSpec, state: moons.states[moonSpec.index], seed: moons.starSeed }
        } else {
          const look = lookup.hostLookOf(frame, index, selector.planet.index)
          const morph = morphBook.track(`g:${planetSeed(starSystemSeed(params.seed, sysId), selector.planet.index)}`, worldLookOf(planet, planetInfo.cls, look, planetInfo.tempK), look.lum ?? 1)
          const shownInfo = { ...planetInfo, cls: shownLookOf(morph.latch).cls, tempK: shownTempOf(morph.latch, morph.running, planetInfo.tempK) }
          noting = morph.running && morph.cause === 'impact'
          const planetLines = planetCardLines(wornPlanet(planet), shownInfo, hostName, lookup.hostLightOf(frame, index), mass, lookup.impactNoteOf(planet, frame, index, sysId))
          planetLines.naming = naming.namingOfSubject({ kind: 'planet', sysId, hostId: frame.id[index], index: selector.planet.index, moon: null })
          civ = this.d.civPage.cardFor(frame, index, selector.planet.index, at)
          const life = peopledLife(lookup.lifeCardOf(frame, index, selector.planet.index), civ.dwellers)
          planetLines.life = life.story
          planetLines.lifeStep = life.step
          planetLines.lifeSpan = life.span
          traffic = this.d.civPage.trafficFor(frame, index, presentPlanets(host.planets, mask, cut, forming), selector.planet.index)
          place = { key: `p:${frame.id[index]}:${selector.planet.index}`, sys: sysId, planet: selector.planet.index }
          const discAges = birthDiscCard(planetLines, planet)
          wornWorldCard(planetLines, planet, frame.time - Math.max(0, frame.sysBornAt[index]))
          trojanCard(planetLines, planet, frame.mass[index])
          card.setKind('world')
          c.focusFact = planetFact(planetLines)
          card.showPlanet(planetLines, selection.following)
          card.setPath(discAges)
          card.setSystem(planetStrip, rowAt('planet', { tips: moons.tips ?? [], current: null }))
          handSlot = selector.planet.index
          home = { sysId, slot: planet.index }
          card.setWorld(worldPicture({ planet, state: shownInfo, light: lookup.hostLightOf(frame, index), tone: look.tone, ...lookup.lifeFactsOf(frame, index, selector.planet.index), epochNow: frame.epochTime, gameNow: frame.time, peopled: civ?.dwellers !== undefined }))
        }
        const inClose = closeUp.closeShown()
        card.setCloseUp({ inClose, clouds: settingsUi.clouds && selector.planet.moon === null })
        card.portrait.living.around = moonPortrait === null ? aroundOf(frame.id[index], frame.kind[index] === Kind.Star, host, planet) : undefined
        if (moonPortrait === null) {
          card.portrait.show(planet, planetInfo.cls, starSystemSeed(params.seed, sysId), selector.planet.index, planetInfo.tempK, lookup.hostLookOf(frame, index, selector.planet.index))
        } else {
          card.portrait.show(moonPortrait.spec, moonPortrait.state.cls, moonPortrait.seed, moonPortrait.spec.index, moonPortrait.state.tempK)
        }
        card.portrait.setWorld(this.d.worldViews.paintFor(home))
        card.portrait.colony = moonPortrait === null ? lookup.colonyOf(frame, index, planet.index) : lookup.moonBaseOf(frame, index, planet.index, selector.planet.moon ?? -1)
        drawnOffsetInto(this.portraitOffset, planet.x, planet.e, planet.omega, planet.m0, planet.period, systemTime)
        if (!inClose) {
          card.portrait.frame(systemTime, portraitLightInto(this.portraitLight, this.portraitOffset), at)
        }
      } else if (frame.kind[index] === Kind.Planet && (frame.flags[index] & Flag.Rogue) !== 0) {
        const origin = rogueCauses.get(sysId, frame.rogueIdx[index])?.origin ?? host.designation
        const cause = rogueCauses.get(sysId, frame.rogueIdx[index])?.cause ?? 'ejected'
        const lost = host.planets.find((p) => p.index === frame.rogueIdx[index])
        const rogueLines = rogueCardLines(lost?.massEarth, frame.age[index], origin, frame.rogueIdx[index], cause)
        rogueLines.naming = naming.namingOfSubject({ kind: 'rogue', sysId, hostId: frame.id[index], index: frame.rogueIdx[index], title: rogueLines.title })
        if (rogueLines.naming !== undefined && rogueLines.naming.name !== rogueLines.title && rogueLines.kind !== undefined) {
          rogueLines.kind = `Rogue planet · ${rogueLines.kind}`
        }
        card.show(loneDiscLines(rogueLines, discLoneName(frame.id[index], true), true), selection.following, false)
        card.setPath(roguePath(origin, cause))
        card.setSystem(undefined, null)
        card.setKind('rogue')
        this.selfClose(frame.kind[index], frame.flags[index])
        if (lost !== undefined) {
          const disc = loneDiscOf(frame.id[index])
          card.setAdrift(disc !== null)
          card.portrait.living.around = ADRIFT
          card.portrait.colony = null
          card.portrait.show(lost, rogueClassOf(lost), starSystemSeed(params.seed, sysId), lost.index, ROGUE_TEMP_K, undefined, disc)
          card.portrait.frame(systemTime, portraitLightInto(this.portraitLight, STILL), at)
        }
      } else {
        const visible = visibleSpec(host, mask, cut, undefined, forming)
        const strip = shown === null ? undefined : lookup.siblingStrip(frame, index, host, sysId, mask, cut, undefined, savedWorld)
        const states = strip === undefined ? [] : visible.planets.map((p) => lookup.worldStateOf(p, frame, index))
        const heart = frame.kind[index] === Kind.BlackHole ? galaxyWatch.heartTitle(frame.id[index]) : null
        const plain = cardLines(
          frame.kind[index],
          frame.mass[index],
          frame.flags[index] | lookup.quietFlag(frame, index),
          frame.age[index],
          frame.life[index],
          naming.namingOf(frame.id[index], frame.kind[index], host.designation),
          { progenitor: frame.progenitor[index], pair: duo?.pair, central: heart !== null },
        )
        const lines = frame.kind[index] === Kind.Star && duo === null ? rareStarLines(plain, starMarks.of(frame.id[index]), false) : plain
        if (frame.kind[index] === Kind.BlackHole) {
          lines.kind = heart === null ? 'Stellar black hole' : `Supermassive black hole · ${heart}`
        }
        lines.notes = naming.notesOf(frame.id[index])
        if (frame.kind[index] === Kind.Star) {
          lines.metals = metalsLine(frame.z[index])
          lines.metalsTip = metalsTip(frame.z[index])
        } else if (frame.kind[index] === Kind.WhiteDwarf || frame.kind[index] === Kind.NeutronStar) {
          lines.metals = metalsLine(frame.z[index], true)
          lines.metalsTip = metalsTip(frame.z[index])
        }
        if (shown !== null) {
          lines.barren = barrenLine(frame.z[index], host.planets, frame.sysBarren[index], (p) => metalsBlock(params.seed, sysId, p, frame.z[index]))
        }
        if (frame.kind[index] === Kind.WhiteDwarf && visible.planets.length > 0) {
          lines.kind = 'White dwarf · frozen worlds'
        }
        const turning = rotationNow(frame.kind[index], frame.mass[index], frame.age[index], frame.life[index], frame.rot[index], frame.rotAge[index])
        lines.spin = selfCardLine(frame.kind[index], turning, frame.feed[index], frame.holeJet[index] === 1)
        if (portrait?.hole !== undefined) {
          describeHole(lines, remnantWords.hole(frame.id[index], portrait.hole), portrait.hole.lambda, frame.feed[index])
        }
        if (portrait?.neutron !== undefined) {
          const { shown: parts } = portrait.neutron
          describeNeutron(lines, remnantWords.neutron(frame.id[index], parts), parts, turning.periodS, frame.age[index])
        }
        if (shown === null && frame.sysId[index] >= 0) {
          lines.kind = 'Planets lost in the collapse'
        }
        const said = own?.linesWith(lines) ?? duo?.whole(lines, visible.planets.length > 0) ?? lines
        c.focusFact = starFact(said.kind, presentPlanets(host.planets, mask, cut, forming).length, formatYearsShort(yearsOf(frame.age[index])))
        civ = this.d.civPage.cardFor(frame, index, null, at)
        traffic = this.d.civPage.trafficFor(frame, index, visible.planets)
        place = { key: `s:${frame.id[index]}${selector.sunChosen ? `:${selector.sun}` : ''}`, sys: sysId, planet: null }
        const disced = discLoneName(frame.id[index], false)
        const icon = disced === null ? kindIcon(frame.kind[index], frame.flags[index], frame.mass[index], duo !== null) : 'brownDisc'
        card.setKind(own?.icon ?? icon)
        card.show(
          loneDiscLines(said, disced, false),
          selection.following,
          false,
          shown === null ? undefined : systemSummary(forming === 0 ? host : { ...host, planets: conceivedPlanets(host.planets, forming) }, states, formingCount(host.planets, forming)),
        )
        card.setPath(own?.path ?? (duo === null ? starPath({ kind: frame.kind[index], flags: frame.flags[index], mass: frame.mass[index], heart: heart !== null }) : []))
        card.setSystem(strip, { at: 'star', planet: null, star: { icon, name: host.designation }, suns: duo?.keys(sun), moons: null })
        this.selfClose(frame.kind[index], frame.flags[index], keepsPicture(frame.kind[index], duo !== null, civ.view !== null))
      }
    } else if (trackedGalaxy !== undefined && galaxyWatch.sel !== null && galaxyNow !== null) {
      const painted = shownMorph(scene.forms, trackedGalaxy)
      const galaxyLines = galaxyCardLines({ name: trackedGalaxy.name, tag: trackedGalaxy.tag }, morphLabel(painted, trackedGalaxy.size), galaxyNow, galaxyWatch.haloFacts(trackedGalaxy.uid), galaxyWatch.holeFacts(trackedGalaxy, galaxyNow), scene.borders.outerCountOf(galaxyWatch.sel.uid), shownHistory(galaxyWatch.historyOf(trackedGalaxy.uid, clockOf(frame)), painted, trackedGalaxy), galaxyWatch.recordOf(trackedGalaxy.uid))
        const metals = galaxyWatch.metalsOf(trackedGalaxy.uid)
        if (metals !== null) {
          const shown = galaxyMetalLines(metals)
          galaxyLines.metals = shown.metals
          galaxyLines.band = shown.band
        }
        galaxyLines.naming = naming.namingOfSubject({ kind: 'galaxy', uid: trackedGalaxy.uid })
        const tally = lookup.lifeTallyOf(trackedGalaxy.members, galaxyWatch.habitableSlotsOf)
        galaxyLines.habitable += lifeOnSuffix(tally.worlds)
        galaxyLines.ice = lifeIceLine(tally.ice) || undefined
        galaxyLines.minds = lifeMindsLine(tally.minds) || undefined
        if (galaxyLines.tally !== undefined) {
          galaxyLines.tally = { ...galaxyLines.tally, ice: String(tally.ice), minds: String(tally.minds) }
        }
        galaxyCiv = this.d.civPage.galaxyLine(trackedGalaxy.members)
        galaxyShare = this.d.civPage.galaxyShare(trackedGalaxy.members, galaxyNow.stars)
        c.focusFact = galaxyFact(galaxyLines)
        card.setKind('galaxy')
        card.setBookmarked(false)
        card.showGalaxy(galaxyLines, galaxyWatch.sel.following)
        card.setGalaxyModel(scene.forms.modelOf(trackedGalaxy.uid))
    } else if (selection.id !== null && status === 'absorbed') {
      card.showEnded(endedStatusText(selector.endingOfSelection()), ended.offer(frame))
      card.setKind(null)
    } else {
      card.hide()
    }
    this.d.worldViews.sync(home, realTime)
    card.setHome(this.d.worldViews.cardFor(home), (cell) => this.d.worldViews.nameAt(home, cell))
    card.setCity(this.d.closeUp.city?.card() ?? null)
    card.setHand(this.d.hand.cardOf(frame, index, handSlot, noting))
    card.setSwarm(duo !== null && sun !== null && !platesHold({ sun, pair: duo.pair }) ? null : (civ?.swarm ?? null))
    card.setTraffic(traffic)
    card.setShare(galaxyShare)
    card.setPlace(place, civ?.view ?? null, civ?.note, galaxyCiv ?? undefined)
  }
}
