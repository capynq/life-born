import './ui/style.css'
import { ART_SCALE, COSMIC } from './config'
import { Kind } from './sim/bodies'
import { hostCut, hostMask, hostSystemId, hostsSystem, lostCause } from './systems'
import { fateScale } from './features/fate'
import { AttachCarry, Camera, FollowCentre, FollowMemory, ViewGlide, ZOOM_STEP, flightMs, panPathLength, storedNow, zoomPathLength, type FlyEnv, type Point2, type ViewPose } from './render/camera'
import { edgeTargetOf } from './render/pairs'
import { EdgeMarker } from './ui/edgeMarker'
import { HudBoxes } from './ui/hudBoxes'
import { clampToFree } from './render/edgeClamp'
import { moonMove, selectionMove, stripMove, type SelectionMove } from './render/selectionMove'
import { CloseGlide, Z0, backStop, bodyRadiusPx, diveStop, cardCloseStep, doubleClickStep, dropsLock, familyZoom, lockedMaxZoom, keyTurn, moonBasePx, stopOf, turnedViewLon, wheelLockAction, type CloseBody, type CloseTarget, type Stop } from './render/closeup'
import { buildCloseScene, CloseRigs, type CloseScene } from './render/closeScene'
import { ringSpecFor } from './surface/rings'

import { type PickHit, type PickView } from './render/pick'
import { Presenter } from './render/present'
import { SceneRenderer } from './render/scene'
import { moonBoundPx, moonWorldOrbitsPx, planetRadiusPx, zoomToRevealMoons } from './render/planets'
import { ViewFraming } from './render/framing'
import { nearImage } from './render/period'
import type { BodyView } from './render/view'
import { SimClient } from './worker/client'
import type { FrameData } from './worker/protocol'
import type { FeedRecord } from './worker/feed'
import { Hud } from './ui/hud'
import { cameraReadoutOf, type CameraReadout } from './ui/devReadouts'
import { attachInput, ignoresKeyAfterBang, startsUniverse } from './ui/input'
import { FloatingPanels, RunPause } from './ui/panels'
import { parseParams, parseThreads, syncSeedUrl } from './ui/params'
import { maxHelperCount } from './sim/gravityPool'
import { Breadcrumb } from './ui/breadcrumb'
import { CloseHints } from './ui/closeHints'
import { runLab } from './app/labs'
import type { CrumbPort, DevPorts } from './app/ports'
import { crumbAct, pushSpeed } from './app/hudWiring'
import { installDevHooks } from './dev/hooks'
import { requireCanvas, requireElement } from './ui/dom'
import { HabitabilityCache, HabitableHold, NO_HABITABLE_NOW, NO_HABITABLE_WORLDS, ONLY_HABITABLE_WORLD, OverlayPrefs, WorldCycle, habitabilityLostNote, isHabitable, summarizeStar, worldKey, type WorldCandidate } from './render/planetOverlay'
import { actionForKey, allowedWhileHelp, escapeStep, type Action } from './ui/actions'
import { reducedMotion } from './ui/motion'
import { loadSettings, nebulaeOf, selectGasOf, updateSettings } from './ui/settings'
import { SettingsUi } from './app/settingsWiring'

import { pairAt } from './systems/pairDisplay'
import { CosmicCalendar, pickCalendarEntry } from './ui/calendar'

import { GalaxyLabels } from './ui/galaxyLabels'
import { starSystemSeed, systemOfStar } from './systems'
import { ControlBar } from './ui/controls'
import { BodyTooltip, attachElementTip, createTipLayer } from './ui/tooltip'
import { RogueCauses } from './ui/rogueCauses'
import { InfoCard } from './ui/infoCard'
import { Toasts } from './ui/toasts'
import { Hints } from './ui/hints'
import { HelpOverlay } from './ui/help'
import { Onboarding } from './ui/onboarding'
import { FeedWiring } from './app/feedWiring'
import { say } from './ui/messages'
import type { SystemSpec } from './systems/types'
import { YourStars } from './ui/yourStars'
import { findHostStar, resolveSubject, type FeedEntry, type FeedWorld } from './ui/feedPolicy'
import { SystemLabels } from './ui/systemLabels'

import { Selection, indexOfId, lockFollowBody } from './ui/selection'
import { SpeedControl, SpeedLag, resumeSpeed, speedFromSearch } from './ui/speed'
import { browserStorage } from './ui/storage'
import { SINGULARITY_REACH_ART } from './render/bangFx'
import { firstLightLines } from './render/opening'
import { FIRST_CLOSEUP, FIRST_GALAXY, FIRST_STAR, FIRST_WORLD, TitleCard, type TitleBeat } from './ui/titleCard'
import { Milestones, type FirstKind } from './ui/milestones'
import { Naming } from './app/naming'
import { universeKey, type UniverseOptions } from './save/format'
import type { BootPlan } from './save/boot'
import { SavePersistence, rememberResumeFailure } from './save/persist'
import { bootSaves, type StartEnv } from './save/startup'
import { showBootError } from './ui/bootError'
import { Opening } from './app/opening'
import { GalaxyWatch } from './app/galaxies'
import { FrameIntake } from './app/frameIntake'
import { FrameLoop } from './app/loop'
import { createLoopState } from './app/loopState'
import type { FlightJob, Focus } from './app/focus'
import { focusKeyOf, sameBody } from './app/focus'
import { WorldLookup } from './app/worldLookup'
import { Markers } from './app/markers'
import { SelectionControl } from './app/selectionControl'

const FIT_FRACTION = 0.45
const FIRST_BEATS: Record<FirstKind, TitleBeat> = { star: FIRST_STAR, galaxy: FIRST_GALAXY, habitable: FIRST_WORLD, closeup: FIRST_CLOSEUP }

const OFF_SCREEN_FRACTION = 0.45
const FOLLOW_CLICK_HINT = 'Esc stops following'


const moonOrbitScratch: number[] = []

function start(plan: BootPlan, env: StartEnv): void {
  const seed = plan.kind === 'resume' ? plan.record.seed : plan.seed
  const options: UniverseOptions = plan.kind === 'resume' ? plan.record.options : plan.options
  const params = { ...parseParams(location.search, () => seed), seed }
  syncSeedUrl(seed)
  if (runLab(params.lab)) {
    return
  }
  const storage = browserStorage()
  const world = { scale: options.scale, voidContrast: options.voidContrast }
  const persist = new SavePersistence({
    seed,
    options,
    store: env.store,
    resumed: plan.kind === 'resume' ? plan.record : null,
    readAutosave: () => loadSettings(storage).autosave !== false,
    writeAutosave: (on) => updateSettings(storage, { autosave: on }),
    setWorkerAutosave: (ms) => client.setAutosave(ms),
    requestSave: () => client.requestSave(),
    latest: () => client.latest,
    peekFeed: () => client.peekFeed(),
    pieces: () => ({
      names: names.exportState(),
      feed: feed.log.exportState(),
      galaxies: galaxies.exportState(),
      chronicle: galaxyWatch.chronicleState(),
      milestones: milestones.exportState(),
      toasts: toastPolicy.exportState(),
      rogueCauses: rogueCauses.exportState(),
      heartTitles: galaxyWatch.heartTitlesState(),
      haloPairs: galaxyWatch.haloPairsState(),
      view: { x: camera.x, y: camera.y, zoom: camera.zoom, speed: speed.speed, selectedBody: selection.id, following: selection.following },
    }),
    isHabitable: (id) => (habitability.get(id)?.habitable ?? 0) > 0,
    yourStars: () => names.adopted().filter((rec) => rec.ended === undefined).length,
    galaxyCount: () => galaxies.list.length,
    observeNames: (frame) => {
      naming.observeFrame(frame, now())
    },
    notify: (text) => toasts.hint(text),
    flashSaved: () => hud.flashSaved(),
  })
  const client = SimClient.create(seed, {
    world,
    threads: parseThreads(location.search, maxHelperCount()),
    spin: options.spin ?? undefined,
    binaries: options.binaries,
    halos: options.halos,
    smbh: options.smbh,
    keepBirthMass: options.keepBirthMass,
    envelopeEscapes: options.envelopeEscapes,
    bhRule: options.bhRule,
    quasar: options.quasar,
    cosmos: options.cosmos,
    fate: options.fate,
    resume: plan.kind === 'resume' ? { snapshot: plan.record.snapshot, host: plan.record.host } : undefined,
    autosaveMs: persist.autosaveMs,
  })
  client.onResumeFailed = (reason) => {
    console.warn(`Life-Born: could not resume the saved universe (${reason}); beginning it again`)
    rememberResumeFailure({ seed, options })
    location.reload()
  }
  const intake = new FrameIntake(client)
  const ls = createLoopState()

  const speed = new SpeedControl(speedFromSearch(location.search))
  const lag = new SpeedLag()
  let showDarkMatter = false
  const syncSpeed = (): void => {
    pushSpeed(client, speed)
  }
  syncSpeed()
  if (params.autobang) {
    client.command({ type: 'bang' })
  }

  const cosmos = options.cosmos
  const canvas = requireCanvas('view')
  const presenter = new Presenter(canvas)
  const scene = new SceneRenderer(1, 1, params.seed)
  scene.cloudLevel = nebulaeOf(loadSettings(storage))
  const camera = new Camera()
  const ui = requireElement('ui')
  const hud = new Hud(ui, browserStorage(), params.debug, cosmos)
  const tips = createTipLayer(ui)
  if (hud.scaleElement !== null) {
    attachElementTip(tips, hud.scaleElement)
  }
  const controls = new ControlBar(
    ui,
    (action) => {
      dispatch(action)
    },
    (rate) => {
      speed.setRate(rate)
      syncSpeed()
      onboarding.notify('speedChanged', now())
    },
    tips,
  )
  const hints = new Hints(ui, () => {
    onboarding.skip()
    toasts.hint('Tips off · ? then Show tips again brings them back')
  })
  const fate = options.fate
  const opening = new Opening({
    ui,
    tips,
    cosmos,
    fate,
    seed: params.seed,
    reducedMotion: reducedMotion(),
    port: {
      speed: () => speed.speed,
      setRate: (rate) => {
        speed.setRate(rate)
        syncSpeed()
      },
      toast: (messages) => {
        toasts.push(messages)
      },
      requestSave: () => {
        client.requestSave()
      },
      galaxyCount: () => galaxies.list.length,
      singularityAt: () => ({ x: camera.worldToScreenX(0), y: camera.worldToScreenY(0) }),
      zoom: () => camera.zoom,
      maxZoom: () => camera.maxZoom,
      lastTouchAt: () => ls.lastTouchAt,
      flyPlace: (x, y, reason, time, zoom) => {
        const from = attachedNow()
        selector.clear(reason)
        if (returnPose === null) {
          rememberReturn()
        }
        startFlight({ from, to: { kind: 'place', x, y, scale: scaleAtTime(time) }, zoom, arrive: 'place', swap: null })
      },
    },
  })
  const bangFx = opening.bang
  const fatePicker = opening.picker
  const fateDirector = opening.director
  const fateEnd = opening.end
  const card = new InfoCard(ui, {
    onRenameStart: () => {
      naming.beginRename()
    },
    checkName: (text) => naming.checkName(text),
    onRename: (text) => naming.rename(text),
    onRelease: () => {
      naming.rename('')
    },
    onFollow: () => {
      dispatch('follow')
    },
    onClose: () => {
      selector.clear('card-close')
    },
    onSelectMoon: (index) => {
      const frame = client.latest
      const starId = selection.id
      if (!frame || starId === null || selector.planet === null) {
        return
      }
      const at = indexOfId(frame.id, frame.count, starId)
      if (at < 0 || !hostsSystem(frame.kind[at], frame.sysId[at])) {
        return
      }
      const host = lookup.hostAt(frame, at)
      const planet = host.planets[selector.planet.index]
      if (planet === undefined || planet.moons[index] === undefined) {
        return
      }
      if (travelTo({ starId, planetIndex: selector.planet.index, moonIndex: index })) {
        return
      }
      const move = moveTo(starId)
      const framing = camera.framesSystem(systemOfStar(params.seed, lookup.systemIdOfBody(starId)))
      const revealSpec = systemOfStar(params.seed, starId)
      const revealPlanet = selector.planet.index
      const revealZoom = zoomToRevealMoons(revealSpec, revealPlanet)
      selector.selectMoon(starId, revealPlanet, index)
      if (moonMove(move, framing, camera.zoom, revealZoom) === 'glide') {
        glideToPlanet(revealZoom)
      }
    },
    onBackToPlanet: () => {
      if (selection.id === null || selector.planet === null) {
        return
      }
      selector.selectPlanet(selection.id, selector.planet.index, selector.planet.name)
    },
    onSelectPlanet: (index) => {
      const frame = client.latest
      const starId = selection.id
      if (!frame || starId === null) {
        return
      }
      const at = indexOfId(frame.id, frame.count, starId)
      if (at < 0 || !hostsSystem(frame.kind[at], frame.sysId[at])) {
        return
      }
      const planet = lookup.hostAt(frame, at).planets[index]
      if (planet === undefined || lostCause(planet, hostMask(frame, at), hostCut(frame, at)) !== null) {
        return
      }
      if (travelTo({ starId, planetIndex: index, moonIndex: null })) {
        return
      }
      const move = moveTo(starId)
      const framing = camera.framesSystem(systemOfStar(params.seed, lookup.systemIdOfBody(starId)))
      selector.selectPlanet(starId, index, planet.name)
      if (stripMove(move, framing) === 'glide') {
        glideToPlanet()
      }
    },
    onCloseButton: () => {
      closeButtonPress()
    },
    onToggleClouds: () => {
      settingsUi.setClouds(!settingsUi.clouds)
    },
    onBack: () => {
      if (selection.id !== null) {
        if (ls.job !== null) {
          cancelMotion()
        }
        selector.selectStar(selection.id)
        if (!selection.following) {
          selection.toggleFollow()
        }
      }
    },
  }, tips)
  const tooltip = new BodyTooltip(tips)
  const breadcrumb = new Breadcrumb(ui, (level) => {
    crumbAct(crumbPort, level)
  })
  const titleCard = new TitleCard(ui)
  const toastDisplay = new Toasts(ui)
  const runPause = new RunPause(() => !speed.paused, () => { speed.togglePause(); syncSpeed() })
  const help = new HelpOverlay(
    ui,
    {
      onShowTips: () => onboarding.reset(),
      onOpen: () => runPause.hold(),
      onClose: () => runPause.release(),
    },
    cosmos,
  )

  const naming = new Naming(seed, storage, `lifeborn.names.${universeKey(seed, options)}`, plan.kind === 'resume' ? plan.record.page.names : undefined, {
    latest: () => client.latest,
    selected: () => selection.id,
    quiet: () => quietOn,
    systemOf: (bodyId) => lookup.systemIdOfBody(bodyId),
    galaxyNameOfBody: (id) => galaxies.galaxyNameOfBody(id),
    heartTitleOf: (holeId) => galaxyWatch.heartTitle(holeId),
    massOf: (id) => intake.massOf(id),
    pushStory: (change, body) => {
      feed.pushStory(change, body)
    },
    toast: (messages) => {
      toasts.push(messages)
    },
    hint: (text) => {
      toasts.hint(text)
    },
  })
  const names = naming.book
  const onboarding = new Onboarding(storage)
  const milestones = new Milestones((kind) => {
    const messages = firstLightLines(kind, cosmos)
    if (messages.length > 0) {
      toasts.push(messages, opening.flyToMark)
    } else {
      titleCard.request(FIRST_BEATS[kind], performance.now())
    }
  })
  const selection = new Selection()
  const overlayPrefs = new OverlayPrefs(storage)
  const habitability = new HabitabilityCache(
    (_id, mass, sysId, mask, cut, pair) => summarizeStar(params.seed, sysId, mass, mask, cut, pair),
    (frame, index) => pairAt(params.seed, frame, index, frame.id[index]),
  )
  const worldCandidates: WorldCandidate[] = []
  const nextHold = new HabitableHold()
  const worldCycle = new WorldCycle()
  const systemLabels = new SystemLabels(ui)
  const galaxyWatch = new GalaxyWatch({
    seed: params.seed,
    ui,
    storage,
    bhRule: options.bhRule,
    haloPairs: plan.kind === 'resume' ? plan.record.page.haloPairs : undefined,
    heartTitles: plan.kind === 'resume' ? plan.record.page.heartTitles : undefined,
    port: {
      latest: () => client.latest,
      now: () => now(),
      holeState: (id) => intake.holeStateOf(id),
      blackHoleMass: (id) => intake.blackHoleMassOf(id),
      observed: (frame, at) => naming.observeFrame(frame, at),
      toast: (messages) => toasts.push(messages),
      feedGalaxies: (events) => feed.pushGalaxies(events),
      feedChronicle: (entries) => feed.pushChronicle(entries),
    },
  })
  const galaxies = galaxyWatch.tracker
  const galaxyLabels = new GalaxyLabels(ui, (uid) => {
    selector.selectGalaxy(uid)
  })
  const feedWorld: FeedWorld = {
    now: () => (client.latest ? client.latest.time : 0),
    bodyAt: (id) => {
      const frame = client.latest
      const index = frame ? indexOfId(frame.id, frame.count, id) : -1
      return frame && index >= 0
        ? { x: nearImage(frame.x[index], camera.x, frame.period), y: nearImage(frame.y[index], camera.y, frame.period), kind: frame.kind[index], sysId: frame.sysId[index], mass: frame.mass[index] }
        : undefined
    },
    hostStarOf: (sysId) => (client.latest ? findHostStar(client.latest, sysId) : undefined),
    systemHabitable: (sysId) => {
      const host = feedWorld.hostStarOf(sysId)
      return host !== undefined && (habitability.get(host)?.habitable ?? 0) > 0
    },
    galaxyAt: (uid) => {
      const galaxy = galaxies.find(uid)
      return galaxy === undefined ? undefined : { x: galaxy.cx, y: galaxy.cy }
    },
    galaxyUid: (name) => galaxies.list.find((g) => g.name === name)?.uid,
    haloName: (uid) => galaxies.haloName(uid),
    galaxyNameOfBody: (id) => galaxies.galaxyNameOfBody(id),
    designation: (starId) => names.baseOfBody(starId) ?? systemOfStar(params.seed, starId).designation,
    planetName: (starId, index) => lookup.systemAround(starId).planets[index]?.name ?? '',
  }
  const feedWiring = new FeedWiring({ ui, storage, cosmos, display: toastDisplay, world: feedWorld, port: { quiet: () => quietOn, speed: () => speed.speed, focus: (entry) => focusFeedEntry(entry), flushStories: () => naming.flushStories() } })
  const feed = feedWiring.feed
  const toasts = feedWiring.toasts
  const toastPolicy = feedWiring.policy
  const planetToasts = feedWiring.planets
  const overlayToasts = feedWiring.overlays
  const yourStars = new YourStars(
    (key) => {
      jumpToStar(key)
    },
    (key) => {
      showPlaceOf(key)
    },
    storage,
  )
  feed.mountStars(yourStars.node)
  const calendar = new CosmicCalendar(ui, tips, (entry) => {
    pickCalendarEntry(entry, feedWorld, {
      focus: (picked) => {
        focusFeedEntry(picked)
      },
      gone: () => {
        toastDisplay.push([say('calendarGone').text])
      },
    })
  })
  const rogueCauses = new RogueCauses()
  const lookup = new WorldLookup({ seed: params.seed, client, naming, names, galaxies, rogueCauses })
  const selector = new SelectionControl({ model: selection, galaxyWatch, milestones, lookup, names, client, now: () => now() })
  const markers = new Markers({ seed: params.seed, camera, lookup, intake, selectGas: () => selectGasOn, shownClose: () => ls.shownClose })
  if (plan.kind === 'resume') {
    onboarding.skip()
    const page = plan.record.page
    galaxyWatch.restore(page)
    if (page.milestones !== undefined) {
      milestones.importState(page.milestones)
    }
    if (page.toasts !== undefined) {
      toastPolicy.importState(page.toasts)
    }
    if (page.rogueCauses !== undefined) {
      rogueCauses.importState(page.rogueCauses)
    }
  }

  let artW = 1
  let artH = 1
  let fitted = false
  let closeGoalStop: Stop = 'system'
  const closeFixed = { x: 0, y: 0 }
  const focusAt = { x: 0, y: 0 }
  const closeGlide = new CloseGlide()
  let closeTravel: { to: CloseBody; close: boolean } | null = null
  const closeRigs = new CloseRigs()
  const followMemory = new FollowMemory()
  let quietOn = loadSettings(storage).quiet === true
  let selectGasOn = selectGasOf(loadSettings(storage))
  const closeHints = new CloseHints(storage, (text) => {
    if (!quietOn) {
      toasts.hint(text)
    }
  })
  const onCloseupBlocked = (): void => {
    closeHints.fire('wheelBlocked')
  }
  const setQuiet = (on: boolean): void => {
    quietOn = on
    updateSettings(storage, { quiet: on })
    settingsPanel.refresh()
    toasts.hint(on ? 'Quiet on · pop-ups hidden, the log keeps recording · Q brings them back' : 'Pop-ups back')
  }
  const DIVE_HINT_KEY = 'lifeborn.diveHint'
  const diveHint = (): void => {
    if (quietOn || storage.get(DIVE_HINT_KEY) !== null) {
      return
    }
    storage.set(DIVE_HINT_KEY, 'shown')
    toasts.hint('Backspace or the path above goes back')
  }
  const closeRadius = (): number => {
    const b = selector.bodyOfSelection()
    const target = b === null ? null : closeTargetOf(b)
    return target === null ? 0 : bodyRadiusPx(target.basePx, camera.zoom)
  }
  let followHintShown = false
  const now = (): number => performance.now()
  const fitZoom = (): number => (Math.min(artW, artH) * FIT_FRACTION) / (COSMIC.radius * world.scale)
  const framing = new ViewFraming(camera, () => galaxies.list, fitZoom, plan.kind === 'resume' ? plan.record.page.view.selectedBody !== null : null)

  let returnPose: ViewPose | null = null
  let returnScale = 1
  const currentScale = (): number => client.latest?.scale ?? 1
  const scaleAtTime = (time: number | undefined): number => {
    const latest = client.latest
    if (time === undefined || !latest) {
      return currentScale()
    }
    return fateScale(fate, Math.max(0, time - (latest.time - latest.epochTime)))
  }
  const rememberReturn = (): void => {
    returnPose = camera.pose()
    returnScale = currentScale()
  }
  const glide = new ViewGlide()
  const cancelMotion = (): void => {
    framing.release()
    closeTravel = null
    ls.job = null
    glide.cancel()
    closeGlide.cancel()
  }
  const settingsUi = new SettingsUi({
    ui,
    storage,
    tips,
    stats: { get: () => hud.stats, set: (on) => hud.setStats(on) },
    quiet: { get: () => quietOn, set: setQuiet },
    saves: persist,
    motion: {
      bang: (reduced) => {
        bangFx.setReducedMotion(reduced)
      },
      flights: (reduced) => {
        glide.setInstant(reduced)
        closeGlide.setInstant(reduced)
      },
    },
    applied: (settings) => {
      scene.cloudLevel = nebulaeOf(settings)
      selectGasOn = selectGasOf(settings)
    },
  })
  const settingsPanel = settingsUi.panel

  const galaxyFitZoom = (radius: number): number =>
    Math.min(camera.maxZoom, Math.max(camera.minZoom, (Math.min(artW, artH) * FIT_FRACTION) / Math.max(radius, 1)))

  client.onFeed = (records: readonly FeedRecord[]) => {
    persist.noteFeed(records)
    naming.noteFeed(records)
  }
  scene.nameSystem = (sysId, starId) => lookup.hostSpecOf(sysId, starId)

  client.onSave = (save) => persist.onSave(save)
  persist.bindPageEvents()

  const crumbPort: CrumbPort = {
    starId: () => selection.id,
    planet: () => selector.planet,
    galaxyUid: () => galaxyWatch.sel?.uid,
    galaxyNameOfSelection: () => (galaxyWatch.sel !== null && galaxyWatch.sel.name !== '' ? galaxyWatch.sel.name : null),
    galaxyOfStarUid: (starId) => galaxyWatch.ofStar(starId)?.uid,
    galaxyOfStarName: (starId) => galaxyWatch.ofStar(starId)?.name ?? null,
    bodyTitle: (starId) => naming.bodyTitle(starId),
    moonName: (starId, planetIndex, moonIndex) => lookup.systemAround(starId).planets[planetIndex]?.moons[moonIndex]?.name ?? null,
    planetName: () => selector.planetName(),
    stop: () => currentStop(),
    resetView: () => {
      resetView()
    },
    selectGalaxy: (uid) => {
      selector.selectGalaxy(uid)
    },
    dive: () => {
      dive()
    },
    selectStar: (id) => {
      selector.selectStar(id)
    },
    selectPlanet: (starId, planetIndex, name) => {
      selector.selectPlanet(starId, planetIndex, name)
    },
    closeInto: (body) => {
      closeInto(body)
    },
    leaveTo: (to) => {
      leaveTo(to)
    },
  }

  const moveTo = (starId: number): SelectionMove =>
    selectionMove({
      sameSystem: selection.id !== null && lookup.systemIdOfBody(selection.id) === lookup.systemIdOfBody(starId),
      following: selection.following,
      followsBody: selection.followsBody,
      closeUp: ls.closeBody !== null || closeTravel !== null,
    })

  const selectHit = (frame: PickView, hit: PickHit): void => {
    if (hit.kind === 'planet') {
      if (travelTo({ starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: null })) {
        return
      }
      const p = lookup.hostSpecOf(hostSystemId(frame, hit.starIndex), hit.starId).planets[hit.planetIndex]
      selector.selectPlanet(hit.starId, hit.planetIndex, p.name)
      return
    }
    if (hit.kind === 'moon') {
      if (travelTo({ starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: hit.moonIndex })) {
        return
      }
      selector.selectMoon(hit.starId, hit.planetIndex, hit.moonIndex)
      return
    }
    selector.selectStar(frame.id[hit.index])
  }

  const followCentre = new FollowCentre()

  const glidingToward = (at: number): boolean => (glide.active && ls.job !== null && ls.job.arrive !== 'return' && ls.job.arrive !== 'place') || at < ls.transferUntil

  const closeTargetOf = (b: CloseBody): CloseTarget | null => {
    const frame = client.latest
    const at = frame ? indexOfId(frame.id, frame.count, b.starId) : -1
    const planet = lookup.systemAround(b.starId).planets[b.planetIndex]
    if (!frame || at < 0 || planet === undefined) {
      return null
    }
    const base = planetRadiusPx(planet.radiusEarth)
    if (b.moonIndex !== null) {
      const moon = planet.moons[b.moonIndex]
      return moon === undefined ? null : { basePx: moonBasePx(base, moon.radiusEarth, planet.radiusEarth), ringOuter: 0 }
    }
    const ring = ringSpecFor(planet, lookup.worldStateOf(planet, frame, at).cls)
    return { basePx: base, ringOuter: ring?.outer ?? 0 }
  }

  const closeMaxOf = (b: CloseBody): number => lockedMaxZoom(closeTargetOf(b), artW, artH)

  const familyZoomOf = (b: CloseBody): number => {
    const spec = lookup.systemAround(b.starId)
    const planet = spec.planets[b.planetIndex]
    if (planet === undefined) {
      return Z0
    }
    const base = planetRadiusPx(planet.radiusEarth)
    let outer = 0
    for (const o of moonWorldOrbitsPx(base, planet, moonBoundPx(spec, b.planetIndex, Z0), moonOrbitScratch)) {
      outer = Math.max(outer, o)
    }
    return familyZoom(base, outer / Z0, artW, artH)
  }

  const syncMaxZoom = (): void => {
    const b = selector.bodyOfSelection()
    camera.maxZoom = b !== null && selection.followsBody ? closeMaxOf(b) : Z0
  }

  const inCloseLock = (): boolean => selector.planet !== null && selection.followsBody && camera.zoom > Z0

  const closeShift: Point2 = { x: 0, y: 0 }
  const buildCloseFocus = (frame: FrameData, view: BodyView, systemTime: number): CloseScene | null => {
    if (selector.planet === null || selection.id === null) {
      return null
    }
    const starId = selection.id
    const at = indexOfId(frame.id, frame.count, starId)
    if (at < 0) {
      return null
    }
    const placed = lookup.focusWorld({ starId, planetIndex: selector.planet.index, moonIndex: selector.planet.moon }, view, systemTime, closeShift)
    return buildCloseScene(closeRigs, {
      shiftX: placed ? (closeShift.x - camera.x) * camera.zoom : 0,
      shiftY: placed ? (closeShift.y - camera.y) * camera.zoom : 0,
      starId,
      spec: lookup.systemAround(starId),
      starSeed: starSystemSeed(params.seed, lookup.systemIdOfBody(starId)),
      planetIndex: selector.planet.index,
      moonIndex: selector.planet.moon ?? -1,
      mass: lookup.lightMassOf(frame, at),
      zoom: camera.zoom,
      time: systemTime,
      viewW: camera.viewW,
      viewH: camera.viewH,
      viewLon: ls.closeTurn,
      clouds: settingsUi.clouds,
      pair: pairAt(params.seed, frame, at, starId),
    })
  }

  const currentStop = (): Stop => (closeGlide.active ? closeGoalStop : stopOf(inCloseLock(), ls.closeBody !== null))

  const enterLock = (): void => {
    if (selector.bodyOfSelection() === null) {
      return
    }
    lockFollowBody(selection)
    syncMaxZoom()
  }

  const dropLock = (): void => {
    selection.setFollowBody(false)
    ls.closeBody = null
    syncMaxZoom()
  }

  const startClose = (goal: CloseBody | null, toZoom: number, goalStop: Stop): void => {
    glide.cancel()
    ls.job = null
    closeGlide.cancel()
    ls.closeGoal = goal
    closeGoalStop = goalStop
    if (goal !== null && intake.drawn !== null && lookup.focusWorld(goal, intake.drawn.pick, intake.drawn.systemTime, focusAt)) {
      closeFixed.x = focusAt.x
      closeFixed.y = focusAt.y
    } else {
      closeFixed.x = camera.x
      closeFixed.y = camera.y
    }
    const offScreens = (Math.hypot(closeFixed.x - camera.x, closeFixed.y - camera.y) * camera.zoom) / viewMinPx()
    closeGlide.start(camera.pose(), closeFixed.x, closeFixed.y, toZoom, now(), flightMs(zoomPathLength(camera.zoom, toZoom, offScreens)), true)
  }

  const closeInto = (b: CloseBody): void => {
    closeTravel = null
    enterLock()
    ls.closeBody = b
    startClose(b, closeMaxOf(b), 'close')
  }

  const leaveTo = (to: 'family' | 'system'): void => {
    closeTravel = null
    const b = selector.bodyOfSelection()
    if (b === null) {
      return
    }
    ls.closeBody = null
    if (to === 'family') {
      startClose(b, familyZoomOf(b), 'family')
    } else {
      startClose(b, camera.systemFrameZoom(lookup.systemAround(b.starId)), 'system')
    }
  }

  /* Deep (family or close) body switches keep their depth: one flight from the body in view to the next, the selection
     swapping at the widest point of the path where both bodies are smallest. */
  const travelTo = (target: CloseBody): boolean => {
    const from = selector.bodyOfSelection()
    if (from === null || (ls.closeBody === null && closeTravel === null && !inCloseLock())) {
      return false
    }
    if (closeTravel === null && sameBody(from, target)) {
      return false
    }
    const toClose = closeTravel !== null ? closeTravel.close : ls.closeBody !== null
    closeTravel = { to: target, close: toClose }
    ls.closeBody = null
    startFlight({
      from: { kind: 'body', body: from },
      to: { kind: 'body', body: target },
      zoom: toClose ? closeMaxOf(target) : familyZoomOf(target),
      arrive: toClose ? 'close' : 'family',
      swap: sameBody(from, target) ? null : target,
    })
    return true
  }

  const toParent = (): void => {
    const b = selector.bodyOfSelection()
    if (b === null || b.moonIndex === null) {
      return
    }
    const parent: CloseBody = { starId: b.starId, planetIndex: b.planetIndex, moonIndex: null }
    if (travelTo(parent)) {
      return
    }
    selector.selectPlanet(parent.starId, parent.planetIndex, lookup.systemAround(parent.starId).planets[parent.planetIndex].name)
  }

  const parentMarker = new EdgeMarker(ui, tips, toParent)
  const hudBoxes = new HudBoxes(ui)
  const PARENT_MARK_INSET_PX = 14
  const PARENT_MARK_CLEAR_PAD_PX = 10
  const updateParentMarker = (): void => {
    const b = selector.bodyOfSelection()
    if (intake.drawn === null || b === null || b.moonIndex === null || ls.closeBody === null || closeTravel !== null || closeGlide.active || glide.active) {
      parentMarker.hide()
      return
    }
    const out = { x: 0, y: 0 }
    if (!lookup.focusWorld({ starId: b.starId, planetIndex: b.planetIndex, moonIndex: null }, intake.drawn.pick, intake.drawn.systemTime, out)) {
      parentMarker.hide()
      return
    }
    const hit = edgeTargetOf(camera.worldToScreenX(out.x), camera.worldToScreenY(out.y), camera.viewW, camera.viewH, PARENT_MARK_INSET_PX)
    if (hit === null) {
      parentMarker.hide()
      return
    }
    const free = clampToFree(hit.x, hit.y, { left: PARENT_MARK_INSET_PX, top: PARENT_MARK_INSET_PX, right: camera.viewW - PARENT_MARK_INSET_PX, bottom: camera.viewH - PARENT_MARK_INSET_PX }, hudBoxes.boxes(now()), PARENT_MARK_CLEAR_PAD_PX)
    if (free === null) {
      parentMarker.hide()
      return
    }
    const name = lookup.systemAround(b.starId).planets[b.planetIndex].name
    parentMarker.show(free.x, free.y, Math.atan2(hit.dy, hit.dx), name, `Up to ${name}`)
  }

  const zoomBy = (ax: number, ay: number, factor: number): void => {
    userCancel()
    bangFx.cancelDolly()
    const zoomBefore = camera.zoom
    const action = wheelLockAction({ factor, zoom: zoomBefore, hasBody: selector.bodyOfSelection() !== null, followsBody: selection.followsBody })
    if (action === 'enter') {
      enterLock()
    } else if (action === 'blocked') {
      onCloseupBlocked()
    }
    if (selector.planet !== null && selection.followsBody) {
      camera.zoomAt(camera.viewW / 2, camera.viewH / 2, factor)
    } else {
      camera.zoomAt(ax, ay, factor)
    }
    if (dropsLock(zoomBefore, camera.zoom, selection.followsBody)) {
      dropLock()
    }
    const pinned = ls.closeBody
    if (pinned !== null && camera.zoom < familyZoomOf(pinned)) {
      ls.closeBody = null
    } else if (pinned === null && inCloseLock() && camera.zoom >= camera.maxZoom * (1 - 1e-9)) {
      ls.closeBody = selector.bodyOfSelection()
    }
    onboarding.notify('zoomed', now())
  }

  const viewMinPx = (): number => Math.max(1, Math.min(camera.viewW, camera.viewH))
  const flyEnv = (): FlyEnv => ({ period: client.latest ? client.latest.period : 0, viewMin: viewMinPx(), minZoom: camera.minZoom })
  const offScreenAt = (wx: number, wy: number): boolean =>
    Math.abs(camera.worldToScreenX(wx) - camera.viewW / 2) > camera.viewW * OFF_SCREEN_FRACTION ||
    Math.abs(camera.worldToScreenY(wy) - camera.viewH / 2) > camera.viewH * OFF_SCREEN_FRACTION
  const placeNow = (x: number, y: number, scale: number): Point2 => {
    const latest = client.latest
    const nowScale = latest ? latest.scale : scale
    const sx = storedNow(x, scale, nowScale)
    const sy = storedNow(y, scale, nowScale)
    return latest && latest.period > 0 ? { x: nearImage(sx, camera.x, latest.period), y: nearImage(sy, camera.y, latest.period) } : { x: sx, y: sy }
  }
  const resolveFocus = (f: Focus, view: { count: number; id?: ArrayLike<number>; x: ArrayLike<number>; y: ArrayLike<number> }, systemTime: number, out: Point2): boolean => {
    if (f.kind === 'body') {
      return lookup.focusWorld(f.body, view, systemTime, out)
    }
    if (f.kind === 'star') {
      const at = view.id === undefined ? -1 : indexOfId(view.id, view.count, f.id)
      if (at < 0) {
        return false
      }
      out.x = view.x[at]
      out.y = view.y[at]
      return true
    }
    if (f.kind === 'galaxy') {
      const galaxy = galaxies.find(f.uid)
      if (galaxy === undefined) {
        return false
      }
      const anchor = scene.borders.anchorOf(f.uid)
      const period = client.latest ? client.latest.period : 0
      out.x = anchor?.x ?? nearImage(galaxy.cx, camera.x, period)
      out.y = anchor?.y ?? nearImage(galaxy.cy, camera.y, period)
      return true
    }
    const place = placeNow(f.x, f.y, f.scale)
    out.x = place.x
    out.y = place.y
    return true
  }
  const diveZoomOf = (f: Focus): number => {
    if (f.kind === 'galaxy') {
      const galaxy = galaxies.find(f.uid)
      return galaxy === undefined ? camera.zoom : galaxyFitZoom(galaxy.radius)
    }
    if (f.kind === 'place') {
      return camera.systemViewZoom()
    }
    const starId = f.kind === 'star' ? f.id : f.body.starId
    const frameZoom = camera.systemFrameZoom(systemOfStar(params.seed, lookup.systemIdOfBody(starId)))
    if (f.kind === 'body' && f.body.moonIndex !== null) {
      return Math.min(camera.maxZoom, Math.max(frameZoom, zoomToRevealMoons(lookup.systemAround(starId), f.body.planetIndex)))
    }
    return frameZoom
  }
  const followedFocus = (): Focus | null => {
    if (galaxyWatch.sel !== null && galaxyWatch.sel.following) {
      return { kind: 'galaxy', uid: galaxyWatch.sel.uid }
    }
    if (!selection.following || selection.id === null) {
      return null
    }
    const body = selection.followsBody ? (ls.closeBody ?? selector.bodyOfSelection()) : null
    return body !== null ? { kind: 'body', body } : { kind: 'star', id: selection.id }
  }
  const attachedNow = (): Focus | null => (ls.job !== null ? (glide.pastWidest ? ls.job.to : ls.job.from) : ls.attached)
  const flyGoal: Point2 = { x: 0, y: 0 }
  const flyAnchor: Point2 = { x: 0, y: 0 }
  const attachCarry = new AttachCarry()
  const attachedKey = (): string => (ls.attached === null ? '' : focusKeyOf(ls.attached))

  /* Every camera jump is one flight: the start view rides the body it was on, the goal is re-resolved each frame,
     and the camera adopts the follow on arrival so nothing re-blends afterwards. */
  const startFlight = (next: FlightJob): void => {
    closeGlide.cancel()
    const anchored = next.from !== null && intake.drawn !== null && resolveFocus(next.from, intake.drawn.pick, intake.drawn.systemTime, flyAnchor)
    ls.job = { ...next, from: anchored ? next.from : null }
    glide.start(camera.pose(), now(), anchored ? { x: flyAnchor.x, y: flyAnchor.y } : null)
  }

  let nextArrival: CloseBody | null = null
  const reportNextArrival = (world: CloseBody): void => {
    const frame = client.latest
    const index = frame ? indexOfId(frame.id, frame.count, world.starId) : -1
    const planet = lookup.systemAround(world.starId).planets[world.planetIndex]
    if (!frame || index < 0 || planet === undefined) {
      return
    }
    const state = lookup.worldStateOf(planet, frame, index)
    if (isHabitable(state)) {
      return
    }
    toasts.push([say('noLongerHabitable', planet.name, habitabilityLostNote(state, lookup.hostLightOf(frame, index)))])
  }

  const arrive = (done: FlightJob): void => {
    ls.job = null
    if (done.arrive === 'family' && nextArrival !== null) {
      reportNextArrival(nextArrival)
      nextArrival = null
    }
    if (done.arrive === 'return') {
      returnPose = null
      ls.attached = null
      return
    }
    if (done.arrive === 'place') {
      ls.attached = null
      return
    }
    if (done.swap !== null) {
      selector.applyBody(done.swap)
    }
    if (done.arrive === 'close' || done.arrive === 'family') {
      closeTravel = null
      enterLock()
      ls.closeBody = done.arrive === 'close' ? selector.bodyOfSelection() : null
    } else if (galaxyWatch.sel !== null) {
      galaxyWatch.sel.following = true
    } else if (selection.following) {
      selection.setFollowBody(selector.planet !== null)
    } else {
      selection.toggleFollow(selector.planet !== null)
    }
    const key = focusKeyOf(done.to)
    followCentre.adopt(key)
    followMemory.set(key)
    ls.attached = done.to
  }

  const userCancel = (): void => {
    const flying = ls.job
    cancelMotion()
    if (flying === null) {
      return
    }
    const target = followedFocus()
    if (target === null) {
      return
    }
    if (intake.drawn === null || !resolveFocus(target, intake.drawn.pick, intake.drawn.systemTime, flyGoal) || offScreenAt(flyGoal.x, flyGoal.y)) {
      selector.stopFollowing('flight-cancel')
      return
    }
    ls.followSpanMs = flightMs(panPathLength((Math.hypot(flyGoal.x - camera.x, flyGoal.y - camera.y) * camera.zoom) / viewMinPx()))
    followMemory.set(target.kind === 'galaxy' ? followMemory.key : focusKeyOf(target))
  }

  const flyToSelection = (zoom?: number): void => {
    const to = selector.focusOf()
    if (to === null) {
      return
    }
    startFlight({ from: attachedNow(), to, zoom: zoom ?? diveZoomOf(to), arrive: 'follow', swap: null })
  }

  const glideToPlanet = (revealZoom = 0): void => {
    const zoom = camera.stripZoom(selection.id === null ? undefined : systemOfStar(params.seed, lookup.systemIdOfBody(selection.id)))
    flyToSelection(Math.min(camera.maxZoom, Math.max(zoom, revealZoom)))
  }

  const dive = (): void => {
    const diveable = galaxyWatch.sel !== null ? galaxyWatch.selected() !== undefined : selector.starIndex() >= 0
    if (!diveable) {
      return
    }
    if (returnPose === null) {
      rememberReturn()
    }
    flyToSelection()
  }

  const backOut = (): void => {
    selector.stopFollowing('back-out')
    if (returnPose === null) {
      cancelMotion()
      camera.zoomAt(camera.viewW / 2, camera.viewH / 2, 1 / ZOOM_STEP)
      return
    }
    startFlight({ from: attachedNow(), to: { kind: 'place', x: returnPose.x, y: returnPose.y, scale: returnScale }, zoom: returnPose.zoom, arrive: 'return', swap: null })
  }

  const diveIn = (): void => {
    const b = selector.bodyOfSelection()
    if (b === null) {
      dive()
      return
    }
    const stop = currentStop()
    const next = diveStop(stop)
    if (next === stop) {
      return
    }
    if (next === 'close') {
      closeInto(b)
      return
    }
    enterLock()
    startClose(b, familyZoomOf(b), 'family')
  }

  const backOutStep = (): void => {
    const to = backStop(currentStop())
    if (to === null || selector.bodyOfSelection() === null) {
      backOut()
      return
    }
    leaveTo(to)
  }

  const closeButtonPress = (): void => {
    const b = selector.bodyOfSelection()
    const step = cardCloseStep(currentStop(), b !== null)
    if (step === 'leave') {
      leaveTo('system')
    } else if (step === 'glide' && b !== null) {
      closeInto(b)
    } else {
      diveIn()
    }
  }

  const frameHome = (): void => {
    cancelMotion()
    returnPose = null
    framing.home()
  }

  const resetView = (): void => {
    frameHome()
    if (selection.id !== null || galaxyWatch.sel !== null) {
      selector.clear('reset-view')
    }
  }

  const nextHabitableWorld = (): void => {
    const frame = client.latest
    if (!frame || frame.epoch !== 'cosmos') {
      toasts.hint(NO_HABITABLE_WORLDS)
      return
    }
    habitability.refresh(frame, now(), true)
    const candidates: WorldCandidate[] = habitability.worlds(frame, worldCandidates)
    for (const c of candidates) {
      c.x = nearImage(c.x, camera.x, frame.period)
      c.y = nearImage(c.y, camera.y, frame.period)
    }
    const here = selector.bodyOfSelection()
    const pick = worldCycle.next(candidates, camera.x, camera.y, here === null ? null : worldKey(here.starId, here.planetIndex))
    if (pick === null) {
      toasts.hint(candidates.length > 0 ? ONLY_HABITABLE_WORLD : NO_HABITABLE_NOW)
      return
    }
    const world: CloseBody = { starId: pick.id, planetIndex: pick.bestIndex, moonIndex: null }
    nextArrival = world
    if (travelTo(world)) {
      return
    }
    const from = attachedNow()
    selector.selectPlanet(pick.id, pick.bestIndex, lookup.systemAround(pick.id).planets[pick.bestIndex].name)
    if (returnPose === null) {
      rememberReturn()
    }
    startFlight({ from, to: { kind: 'body', body: world }, zoom: familyZoomOf(world), arrive: 'family', swap: null })
  }

  const glideToPlace = (x: number, y: number, reason: string, time?: number): void => {
    const from = attachedNow()
    selector.clear(reason)
    if (returnPose === null) {
      rememberReturn()
    }
    startFlight({ from, to: { kind: 'place', x, y, scale: scaleAtTime(time) }, zoom: camera.systemViewZoom(), arrive: 'place', swap: null })
  }

  const focusFeedEntry = (entry: FeedEntry): void => {
    const subject = entry.subject
    const target = resolveSubject(subject, feedWorld)
    if (!target.present) {
      const x = entry.lastX ?? entry.x
      const y = entry.lastY ?? entry.y
      if (x === undefined || y === undefined) {
        return
      }
      glideToPlace(x, y, 'feed-focus-gone', entry.lastT ?? entry.time)
      return
    }
    if (subject.kind === 'galaxy' && subject.uid !== undefined) {
      selector.selectGalaxy(subject.uid)
      dive()
      return
    }
    if (target.starId === undefined) {
      return
    }
    const host = target.starId
    if (subject.kind === 'planet' && subject.planetIndex !== undefined) {
      const planet = lookup.systemAround(host).planets[subject.planetIndex]
      if (planet !== undefined) {
        selector.selectPlanet(host, subject.planetIndex, planet.name)
        dive()
        return
      }
    }
    selector.selectStar(host)
    if (subject.kind === 'rogue') {
      if (returnPose === null) {
        rememberReturn()
      }
      flyToSelection()
      return
    }
    dive()
  }

  const jumpToStar = (key: number): void => {
    const body = names.record(key)?.body
    if (body === undefined || body === null) {
      return
    }
    selector.selectStar(body)
    if (!selection.following) {
      selection.toggleFollow()
    }
    dive()
  }

  const showPlaceOf = (key: number): void => {
    const ended = names.record(key)?.ended
    if (ended !== undefined) {
      glideToPlace(ended.x, ended.y, 'show-place', ended.time)
    }
  }

  const floating = new FloatingPanels({ help, calendar, log: feed, settings: settingsPanel }, () => tips.clear())
  const dispatch = (action: Action): void => {
    bangFx.cancelDolly()
    if (help.isOpen && !allowedWhileHelp(action)) {
      return
    }
    switch (action) {
      case 'pause':
        speed.togglePause()
        syncSpeed()
        onboarding.notify('speedChanged', now())
        break
      case 'slower':
        speed.slower()
        syncSpeed()
        onboarding.notify('speedChanged', now())
        break
      case 'resetSpeed':
        speed.reset()
        syncSpeed()
        break
      case 'faster':
        speed.faster()
        syncSpeed()
        onboarding.notify('speedChanged', now())
        milestones.markDone('stars')
        break
      case 'toggleDarkMatter':
        showDarkMatter = !showDarkMatter
        onboarding.notify('darkMatterToggled', now())
        break
      case 'zoomIn':
        zoomBy(camera.viewW / 2, camera.viewH / 2, ZOOM_STEP)
        break
      case 'zoomOut':
        zoomBy(camera.viewW / 2, camera.viewH / 2, 1 / ZOOM_STEP)
        break
      case 'resetView':
        resetView()
        break
      case 'diveIn':
        diveIn()
        break
      case 'diveOut':
        backOutStep()
        break
      case 'clouds':
        settingsUi.setClouds(!settingsUi.clouds)
        break
      case 'help': floating.toggle('help'); break
      case 'planetOverlay':
        if (overlayPrefs.toggle()) {
          toasts.push(overlayToasts.onEnabled())
        }
        break
      case 'nextWorld':
        nextHabitableWorld()
        milestones.markDone('habitable')
        break
      case 'eventLog':
        if (floating.toggle('log')) {
          toastDisplay.clearEvents()
        }
        break
      case 'calendar':
        floating.toggle('calendar')
        break
      case 'yourStars':
        if (!feed.isOpen) {
          floating.toggle('log')
          toastDisplay.clearEvents()
        }
        yourStars.reveal()
        break
      case 'stats':
        hud.setStats(!hud.stats)
        break
      case 'quiet':
        setQuiet(!quietOn)
        break
      case 'settings': floating.toggle('settings'); break
      case 'hideUi':
        settingsPanel.toggleHidden()
        break
      case 'toParent':
        toParent()
        break
      case 'follow':
        if (galaxyWatch.sel !== null) {
          galaxyWatch.sel.following = !galaxyWatch.sel.following
        } else {
          selection.toggleFollow(selector.planet !== null)
        }
        break
      case 'deselect':
        switch (escapeStep({ helpOpen: help.isOpen, calendarOpen: calendar.isOpen, logOpen: feed.isOpen, following: selector.snapshot().following, settingsOpen: settingsPanel.isOpen, uiHidden: settingsPanel.uiHidden, closeUp: currentStop() !== 'system' })) {
          case 'closeSettings': floating.close('settings'); break
          case 'showUi': settingsPanel.setHidden(false); break
          case 'closeHelp': floating.close('help'); break
          case 'closeCalendar': floating.close('calendar'); break
          case 'closeLog': floating.close('log'); break
          case 'leaveCloseUp':
            leaveTo('system')
            break
          case 'stopFollowing':
            cancelMotion()
            selector.stopFollowing('key-escape')
            break
          case 'deselect':
            cancelMotion()
            selector.clear('key-deselect')
            break
        }
        break
    }
  }

  const resize = (): void => {
    const size = presenter.resize(window.innerWidth, window.innerHeight)
    artW = size.artW
    artH = size.artH
    scene.resize(artW, artH)
    camera.setView(artW, artH)
    if (!fitted) {
      fitted = true
      frameHome()
    }
  }
  resize()
  window.addEventListener('resize', resize)
  if (plan.kind === 'resume') {
    const view = plan.record.page.view
    camera.x = view.x
    camera.y = view.y
    camera.zoom = view.zoom
    speed.setRate(resumeSpeed(view.speed))
    syncSpeed()
  }
  if (env.notice !== null) {
    toasts.hint(env.notice)
  }
  if (plan.kind === 'resume') {
    const page = plan.record.page
    if (page.feed !== undefined) {
      feed.log.importState(page.feed)
    }
    feed.pushRecords(page.pendingFeed ?? [])
  }

  attachInput(canvas, {
    onPan: (dx, dy) => {
      if (inCloseLock()) {
        ls.closeTurn = turnedViewLon(ls.closeTurn, dx, closeRadius())
        return
      }
      bangFx.cancelDolly()
      cancelMotion()
      camera.panBy(dx, dy)
      selector.stopFollowing('pan')
      ls.pointer = null
      onboarding.notify('panned', now())
    },
    onZoom: (ax, ay, factor) => {
      zoomBy(ax, ay, factor)
    },
    onClick: (ax, ay, touch) => {
      bangFx.cancelDolly()
      if (ls.job !== null) {
        userCancel()
      }
      const frame = client.latest
      if (!frame || frame.epoch === 'singularity') {
        if (opening.singularityDistance(ax, ay) <= SINGULARITY_REACH_ART) {
          bangFx.press(now())
          return
        }
      }
      const hit = markers.pickDrawn(ax, ay, touch)
      if (!frame || intake.drawn === null || hit === null) {
        if (selector.snapshot().following) {
          if (!followHintShown) {
            followHintShown = true
            toasts.hint(FOLLOW_CLICK_HINT)
          }
          return
        }
        selector.clear('click-empty')
        return
      }
      selectHit(intake.drawn.pick, hit)
      onboarding.notify('selected', now())
    },
    onDoubleClick: (ax, ay, touch) => {
      bangFx.cancelDolly()
      if (ls.job !== null) {
        userCancel()
      }
      const frame = client.latest
      const hit = markers.pickDrawn(ax, ay, touch)
      if (!frame || intake.drawn === null || hit === null) {
        backOut()
        return
      }
      const target: Parameters<typeof doubleClickStep>[0] = hit.kind === 'body' ? (intake.drawn.pick.kind[hit.index] === Kind.Star ? 'star' : 'body') : hit.kind
      const step = doubleClickStep(target)
      if (step === 'ignore') {
        return
      }
      selectHit(intake.drawn.pick, hit)
      if (closeTravel !== null) {
        return
      }
      const picked = selector.bodyOfSelection()
      if (step === 'close' && picked !== null) {
        closeInto(picked)
      } else {
        dive()
      }
    },
    onHover: (ax, ay) => {
      ls.pointer = { x: ax, y: ay }
    },
    onHoverEnd: () => {
      ls.pointer = null
    },
    onKey: (key) => {
      const frame = client.latest
      if (ignoresKeyAfterBang(key, ls.bangAt, now())) return
      if (startsUniverse(key, !frame || frame.epoch === 'singularity', help.isOpen)) {
        bangFx.press(now())
        return
      }
      const action = actionForKey(key)
      if (action !== null) {
        dispatch(action)
      }
    },
    panBlocked: () => help.isOpen,
    turnKey: (key) => {
      if (help.isOpen || !inCloseLock() || (key !== 'ArrowLeft' && key !== 'ArrowRight')) {
        return false
      }
      ls.closeTurn = keyTurn(ls.closeTurn, key === 'ArrowRight' ? 1 : -1)
      return true
    },
  })

  const loop = new FrameLoop(
    {
      canvas,
      cosmos,
      params,
      client,
      intake,
      persist,
      camera,
      scene,
      presenter,
      framing,
      glide,
      closeGlide,
      closeRigs,
      followCentre,
      followMemory,
      attachCarry,
      selection,
      selector,
      lookup,
      markers,
      card,
      tooltip,
      toasts,
      hud,
      hudBoxes,
      hints,
      controls,
      calendar,
      feed,
      feedWiring,
      opening,
      bangFx,
      fatePicker,
      fateDirector,
      fateEnd,
      names,
      naming,
      galaxies,
      galaxyWatch,
      galaxyLabels,
      systemLabels,
      habitability,
      worldCandidates,
      nextHold,
      overlayPrefs,
      milestones,
      onboarding,
      toastPolicy,
      planetToasts,
      titleCard,
      breadcrumb,
      yourStars,
      rogueCauses,
      closeHints,
      settingsUi,
      speed,
      lag,
      crumbPort,
      closeFixed,
      focusAt,
      flyGoal,
      flyAnchor,
      now,
      darkMatter: () => showDarkMatter,
      quiet: () => quietOn,
      selectGas: () => selectGasOn,
      artMin: () => Math.min(artW, artH),
      fitZoom,
      viewMinPx,
      flyEnv,
      currentStop,
      inCloseLock,
      syncMaxZoom,
      cancelMotion,
      startFlight,
      startClose,
      arrive,
      attachedKey,
      resolveFocus,
      followedFocus,
      diveZoomOf,
      offScreenAt,
      glidingToward,
      buildCloseFocus,
      updateParentMarker,
      diveHint,
    },
    ls,
  )
  if (import.meta.env.DEV) {
    scene.borders.statsEnabled = true
    const cameraReadout = (): CameraReadout =>
      cameraReadoutOf({
        x: camera.x,
        y: camera.y,
        zoom: camera.zoom,
        stop: currentStop(),
        bodyFollow: selection.following,
        bodyId: selection.id ?? null,
        galaxyFollow: galaxyWatch.sel !== null && galaxyWatch.sel.following,
        galaxyUid: galaxyWatch.sel?.uid ?? null,
      })
    const ports: DevPorts = {
      frame: {
        latest: () => client.latest,
        simTime: () => client.latest?.time ?? 0,
        rendered: () => intake.rendered,
      },
      clock: { now },
      camera: {
        readout: cameraReadout,
        motion: () => ({
          flight: ls.job === null ? null : ls.job.arrive,
          flightMs: ls.job === null || !glide.planned ? null : glide.durationMs,
          flightFrom: ls.job === null || ls.job.from === null ? null : focusKeyOf(ls.job.from),
          lock: inCloseLock(),
          targetScreen: ls.focusScreen === null ? null : [ls.focusScreen.x * ART_SCALE, ls.focusScreen.y * ART_SCALE],
        }),
        pose: () => ({ x: camera.x, y: camera.y, zoom: camera.zoom }),
        setPose: (x: number, y: number, zoom: number) => { camera.x = x; camera.y = y; camera.zoom = zoom },
        maxZoom: () => camera.maxZoom,
        viewSize: () => ({ width: camera.viewW, height: camera.viewH }),
        worldToScreen: (x: number, y: number) => ({ x: camera.worldToScreenX(x), y: camera.worldToScreenY(y) }),
        systemZoom: (spec: SystemSpec) => camera.systemFrameZoom(spec),
        galaxyZoom: (radius: number) => galaxyFitZoom(radius),
        cancelMotion,
        rememberReturn,
        dive,
      },
      selection: {
        starId: () => selection.id,
        following: () => selection.following,
        followsBody: () => selection.followsBody,
        followKey: () => (selection.following ? followMemory.key : null),
        planet: () => selector.planet,
        selectStar: (id: number) => selector.selectStar(id),
        selectPlanet: (starId: number, planetIndex: number, name: string) => selector.selectPlanet(starId, planetIndex, name),
        selectMoon: (starId: number, planetIndex: number, moonIndex: number) => selector.selectMoon(starId, planetIndex, moonIndex),
        selectGalaxy: (uid: number) => selector.selectGalaxy(uid),
        dropPlanet: () => { selector.dropPlanet() },
        followLargestGalaxy: () => {
          const largest = [...galaxies.list].sort((a, b) => b.count - a.count)[0]
          if (largest !== undefined) {
            selector.selectGalaxy(largest.uid)
            if (galaxyWatch.sel !== null) {
              galaxyWatch.sel.following = true
            }
          }
        },
        toggleFollow: () => selection.toggleFollow(),
      },
      speed: {
        speed: () => speed.speed,
        step: (direction: 'faster' | 'slower') => dispatch(direction),
      },
      probe: { arm: (wanted, mode, from, resolve) => { ls.probe = { wanted, mode, from, samples: [], resolve } } },
    }
    installDevHooks(ports, {
      seed: params.seed,
      gravity: () => ({ threads: client.stats.gravityThreads ?? 0, pooled: client.stats.gravityPooled ?? 0 }),
      borderStats: () => scene.borders.lastStats(),
      borderAnchor: (uid) => scene.borders.anchorOf(uid),
      galaxyList: () => galaxies.list,
      galaxy: (uid) => galaxies.find(uid),
      selectedGalaxyUid: () => (galaxyWatch.sel === null ? null : galaxyWatch.sel.uid),
      labelledGalaxyUids: () => new Set(galaxyWatch.labelList.map((label) => label.uid)),
      haloRow: (uid) => galaxyWatch.haloRow(uid),
      blackHoleMass: (id) => intake.blackHoleMassOf(id),
      drawTimes: () => loop.drawTimes(),
      drawn: () => intake.drawn,
      planetAnchor: markers.anchor,
      systemAround: lookup.systemAround,
      hostAt: lookup.hostAt,
      worldState: lookup.worldStateOf,
      clearLog: () => selector.clearLog,
      shownClose: () => ls.shownClose,
    })
  }
  loop.start()
}

void bootSaves(start).catch(showBootError)
