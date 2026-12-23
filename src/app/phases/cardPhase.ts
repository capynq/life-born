import type { PlanetSpec, PlanetState } from '../../systems/types'
import { shownHistory, shownMorph } from '../galaxyKind'
import { morphLabel } from '../../galaxies/morphology'
import { Flag, Kind } from '../../sim/bodies'
import { moonKind, planetSeed } from '../../surface'
import { type Offset, cardSystem, conceivedPlanets, drawnOffsetInto, formingCount, hostCut, hostForming, hostMask, hostSystemId, presentPlanets, starSystemSeed, visibleSpec } from '../../systems'
import { pairAt, primaryMassOf, turningMassOf } from '../../systems/pairDisplay'
import { BINARY_KIND, cardLines, endedStatusText, galaxyCardLines, moonCardLines, pairCardLine, pairStageText, planetCardLines, rogueCardLines, systemSummary, tagLivingStar } from '../../ui/describe'
import { moonStripOf } from '../../ui/moonStrip'
import { lifeIceLine, lifeMindsLine, lifeOnSuffix, peopledLife } from '../../ui/describeLife'
import { galaxyFact, moonFact, planetFact, starFact } from '../../ui/focusFacts'
import { portraitLookOf } from '../portraitLook'
import { selfCardLine } from '../../ui/selfCardLines'
import { describeHole, describeNeutron, remnantWords } from '../../ui/remnantWords'
import { selfKindOf } from '../../render/selfKind'
import { rotationNow } from '../../systems/spin'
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
import type { WorldLookup } from '../worldLookup'
import type { TickContext } from '../tickContext'
import type { CivCardFacts, CivPage } from '../civWiring'
import type { CardPlace } from '../../ui/cardFrame'
import type { CardIcon } from '../../ui/cardIcons'
import { worldPicture } from '../../ui/worldFacts'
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
const NO_HOST = { designation: '', planets: [], belts: [] }

/* The card's kind picture for a body that is not a planet or moon. */
function kindIcon(kind: number, flags: number, pair: boolean): CardIcon {
  if (kind === Kind.Star) {
    return pair ? 'binary' : 'star'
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

  private selfClose(kind: number, flags: number): void {
    this.d.card.setSelfClose(selfKindOf(kind, flags) !== null && this.d.closeUp.closeShown())
  }

  show(c: TickContext, frame: FrameData): void {
    const { params, scene, cam, selection, card, naming, galaxyWatch, rogueCauses, settingsUi, selector, lookup, markers, closeUp, savedBook, fateEnd, ended } = this.d
    morphBook.tick(c.at, this.d.speed.paused)
    card.setEnded(fateEnd.ended)
    if (card.renaming && naming.renameStale()) {
      card.cancelRename()
    }
    const { at, realTime, index, status, systemAlpha, view, systemTime, trackedGalaxy, galaxyNow } = c
    let civ: CivCardFacts | null = null
    let galaxyCiv: string | null = null
    let galaxyShare: ShareView | null = null
    let traffic: TrafficView | null = null
    let place: CardPlace | null = null
    let handSlot: number | null = null
    let home: WorldPlace | null = null
    let noting = false
    const portrait = index >= 0 && selector.planet === null ? portraitLookOf(params.seed, frame, index, this.d.civPage.layer, realTime) : null
    card.setStarPortrait(portrait, realTime)
    if (index >= 0) {
      c.labelStarId = selection.id ?? undefined
      const ref = refFor(selection.id, selector.planet)
      const savedWorld = (system: number, planetIndex: number): boolean => savedBook.planetSaved(system, planetIndex)
      card.setBookmarked(ref !== null && savedBook.hasRef(ref))
      const starMarker = markers.bodyMarker(view, index)
      c.selected = starMarker
      const sysId = hostSystemId(frame, index)
      const rogueHere = frame.kind[index] === Kind.Planet && (frame.flags[index] & Flag.Rogue) !== 0
      const shown = cardSystem(params.seed, frame.kind[index], frame.sysId[index], frame.id[index], rogueHere)
      const host = shown === null ? NO_HOST : lookup.hostSpecOf(sysId, rogueHere ? undefined : frame.id[index])
      const mask = hostMask(frame, index)
      const cut = hostCut(frame, index)
      const forming = hostForming(frame, index)
      const impactor = selector.planet?.comet === undefined ? undefined : lookup.comets(selector.planet.comet)
      if (selector.planet !== null && systemAlpha >= SYSTEM_SHOWN_ALPHA) {
        c.selected = impactor === undefined ? markers.planetMarker(view, index, sysId, selector.planet.index, systemTime, selector.planet.moon).marker : { x: view.x[index] + impactor.dx, y: view.y[index] + impactor.dy, r: COMET_MARK_PX / this.d.camera.zoom, px: COMET_MARK_PX }
      }
      cam.followStar(at, view, index, frame.id[index], systemTime)
      if (impactor !== undefined && selector.planet !== null) {
        showCometCard(card, impactor, host.planets.find((p) => p.index === impactor.slot)?.name ?? '', selection.following, closeUp.closeShown())
      } else if (selector.planet !== null) {
        const planet = host.planets[selector.planet.index]
        const hostName = host.designation
        const mass = lookup.lightMassOf(frame, index)
        const planetInfo = lookup.worldStateOf(planet, frame, index)
        const planetYears = keplerYears(planetInfo.aAU, mass)
        const planetStrip = shown === null ? undefined : lookup.siblingStrip(frame, index, host, sysId, mask, cut, selector.planet.index, savedWorld)
        let moonPortrait: { spec: PlanetSpec; state: PlanetState; seed: number } | null = null
        if (selector.planet.moon !== null && planet.moons[selector.planet.moon] !== undefined) {
          const moonLines = moonCardLines(planet.moons[selector.planet.moon], planet.name, planetYears, planet.period, moonKind(planet.moons[selector.planet.moon], planetInfo.cls, planetSeed(starSystemSeed(params.seed, sysId), selector.planet.index), selector.planet.moon))
          moonLines.naming = naming.namingOfSubject({ kind: 'planet', sysId, hostId: frame.id[index], index: selector.planet.index, moon: selector.planet.moon })
          c.focusFact = moonFact(moonLines)
          card.setKind('moon')
          const moons = moonStripOf(frame.id[index], planetSeed(starSystemSeed(params.seed, sysId), selector.planet.index), planet, planetInfo, selector.planet.moon)
          card.showMoon(moonLines, selection.following, planet.name, moons)
          const moonSpec = moons.planets.find((spec) => spec.index === selector.planet?.moon)
          moonPortrait = moonSpec === undefined ? null : { spec: moonSpec, state: moons.states[moonSpec.index], seed: moons.starSeed }
        } else {
          const look = lookup.hostLookOf(frame, index, selector.planet.index)
          const morph = morphBook.track(`g:${planetSeed(starSystemSeed(params.seed, sysId), selector.planet.index)}`, worldLookOf(planet, planetInfo.cls, look, planetInfo.tempK), look.lum ?? 1)
          const shownInfo = { ...planetInfo, cls: shownLookOf(morph.latch).cls, tempK: shownTempOf(morph.latch, morph.running, planetInfo.tempK) }
          noting = morph.running && morph.cause === 'impact'
          const planetLines = planetCardLines(planet, shownInfo, hostName, lookup.hostLightOf(frame, index), mass, lookup.impactNoteOf(planet, frame, index, sysId))
          planetLines.naming = naming.namingOfSubject({ kind: 'planet', sysId, hostId: frame.id[index], index: selector.planet.index, moon: null })
          civ = this.d.civPage.cardFor(frame, index, selector.planet.index, at)
          const life = peopledLife(lookup.lifeCardOf(frame, index, selector.planet.index), civ.dwellers)
          planetLines.life = life.story
          planetLines.lifeStep = life.step
          planetLines.lifeSpan = life.span
          traffic = this.d.civPage.trafficFor(frame, index, presentPlanets(host.planets, mask, cut, forming), selector.planet.index)
          place = { key: `p:${frame.id[index]}:${selector.planet.index}`, sys: sysId, planet: selector.planet.index, word: 'World', icon: 'world' }
          card.setKind('world')
          c.focusFact = planetFact(planetLines)
          card.showPlanet(
            planetLines,
            selection.following,
            hostName,
            planet.moons.map((m) => m.name),
            planetStrip,
          )
          handSlot = selector.planet.index
          home = { sysId, slot: planet.index }
          card.setWorld(worldPicture({ planet, state: shownInfo, light: lookup.hostLightOf(frame, index), tone: look.tone, ...lookup.lifeFactsOf(frame, index, selector.planet.index), epochNow: frame.epochTime, gameNow: frame.time, peopled: civ?.dwellers !== undefined }))
        }
        const inClose = closeUp.closeShown()
        card.setCloseUp({ inClose, clouds: settingsUi.clouds && selector.planet.moon === null })
        if (moonPortrait === null) {
          card.portrait.show(planet, planetInfo.cls, starSystemSeed(params.seed, sysId), selector.planet.index, planetInfo.tempK, lookup.hostLookOf(frame, index, selector.planet.index))
        } else {
          card.portrait.show(moonPortrait.spec, moonPortrait.state.cls, moonPortrait.seed, moonPortrait.spec.index, moonPortrait.state.tempK)
        }
        card.portrait.setWorld(this.d.worldViews.paintFor(home))
        drawnOffsetInto(this.portraitOffset, planet.x, planet.e, planet.omega, planet.m0, planet.period, systemTime)
        if (!inClose) {
          card.portrait.frame(systemTime, portraitLightInto(this.portraitLight, this.portraitOffset), at)
        }
      } else if (frame.kind[index] === Kind.Planet && (frame.flags[index] & Flag.Rogue) !== 0) {
        const origin = rogueCauses.get(sysId, frame.rogueIdx[index])?.origin ?? host.designation
        const cause = rogueCauses.get(sysId, frame.rogueIdx[index])?.cause ?? 'ejected'
        const rogueLines = rogueCardLines(host.planets.find((p) => p.index === frame.rogueIdx[index])?.massEarth, frame.age[index], origin, frame.rogueIdx[index], cause)
        rogueLines.naming = naming.namingOfSubject({ kind: 'rogue', sysId, hostId: frame.id[index], index: frame.rogueIdx[index], title: rogueLines.title })
        if (rogueLines.naming !== undefined && rogueLines.naming.name !== rogueLines.title && rogueLines.kind !== undefined) {
          rogueLines.kind = `Rogue planet · ${rogueLines.kind}`
        }
        card.show(rogueLines, selection.following, false)
        card.setKind('rogue')
        this.selfClose(frame.kind[index], frame.flags[index])
      } else {
        const visible = visibleSpec(host, mask, cut, undefined, forming)
        const strip = shown === null ? undefined : lookup.siblingStrip(frame, index, host, sysId, mask, cut, undefined, savedWorld)
        const states = strip === undefined ? [] : visible.planets.map((p) => lookup.worldStateOf(p, frame, index))
        const heart = frame.kind[index] === Kind.BlackHole ? galaxyWatch.heartTitle(frame.id[index]) : null
        const pair = pairAt(params.seed, frame, index, frame.id[index])
        const lines = cardLines(
          frame.kind[index],
          frame.mass[index],
          frame.flags[index] | lookup.quietFlag(frame, index),
          frame.age[index],
          frame.life[index],
          naming.namingOf(frame.id[index], frame.kind[index], host.designation),
          { progenitor: frame.progenitor[index], lifeMass: pair === null ? undefined : primaryMassOf(pair), pair: pair ?? undefined, central: heart !== null },
        )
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
          lines.barren = barrenLine(frame.z[index], host.planets, frame.sysBarren[index])
        }
        if (frame.kind[index] === Kind.WhiteDwarf && visible.planets.length > 0) {
          lines.kind = 'White dwarf · frozen worlds'
        }
        if (pair !== null) {
          lines.kind = BINARY_KIND
          lines.pair = pairCardLine(pair)
          lines.stage = pairStageText(pair, (frame.flags[index] & Flag.Giant) !== 0) ?? lines.stage
          if (pair.stage === 'commonEnvelope') {
            lines.life = undefined
          }
        }
        const turning = rotationNow(frame.kind[index], turningMassOf(frame.mass[index], pair), frame.age[index], frame.life[index], frame.rot[index], frame.rotAge[index])
        lines.spin = selfCardLine(frame.kind[index], turning, frame.feed[index], frame.holeJet[index] === 1)
        if (pair !== null) {
          tagLivingStar(lines, pair)
        }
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
        c.focusFact = starFact(lines.kind, presentPlanets(host.planets, mask, cut, forming).length, formatYearsShort(yearsOf(frame.age[index])))
        civ = this.d.civPage.cardFor(frame, index, null, at)
        traffic = this.d.civPage.trafficFor(frame, index, visible.planets)
        place = { key: `s:${frame.id[index]}`, sys: sysId, planet: null, word: pair === null ? 'Star' : 'Stars', icon: kindIcon(frame.kind[index], frame.flags[index], pair !== null) }
        card.setKind(place.icon)
        card.show(
          lines,
          selection.following,
          false,
          shown === null ? undefined : systemSummary(forming === 0 ? host : { ...host, planets: conceivedPlanets(host.planets, forming) }, states, formingCount(host.planets, forming)),
          strip,
        )
        this.selfClose(frame.kind[index], frame.flags[index])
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
        galaxyCiv = this.d.civPage.galaxyLine(trackedGalaxy.members)
        galaxyShare = this.d.civPage.galaxyShare(trackedGalaxy.members, galaxyNow.stars)
        c.focusFact = galaxyFact(galaxyLines)
        card.setKind('galaxy')
        card.setBookmarked(false)
        card.showGalaxy(galaxyLines, galaxyWatch.sel.following)
        card.setGalaxyModel(scene.forms.modelOf(trackedGalaxy.uid))
      if (galaxyWatch.sel.following) {
        cam.followGalaxy(at, galaxyWatch.sel.uid, galaxyNow.x, galaxyNow.y, frame.period)
      }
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
    card.setPlace(place, civ?.view ?? null, civ?.note, galaxyCiv ?? undefined)
    card.setSwarm(civ?.swarm ?? null)
    card.setTraffic(traffic)
    card.setShare(galaxyShare)
  }
}
