import './ui/style.css'
import { ART_SCALE } from './config'
import { Kind } from './sim/bodies'
import { hostCut, hostMask, hostSystemId, hostsSystem, lostCause } from './systems'
import { Camera, ZOOM_STEP } from './render/camera'
import { HudBoxes } from './ui/hudBoxes'
import { moonMove, selectionMove, stripMove, type SelectionMove } from './render/selectionMove'
import { doubleClickStep } from './render/closeup'

import { type PickHit, type PickView } from './render/pick'
import { Presenter } from './render/present'
import { SceneRenderer } from './render/scene'
import { zoomToRevealMoons } from './render/planets'
import { nearImage } from './render/period'
import { SimClient } from './worker/client'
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
import { HabitabilityCache, HabitableHold, OverlayPrefs, summarizeStar, type WorldCandidate } from './render/planetOverlay'
import { actionForKey, allowedWhileHelp, escapeStep, type Action } from './ui/actions'
import { reducedMotion } from './ui/motion'
import { loadSettings, nebulaeOf, selectGasOf, updateSettings } from './ui/settings'
import { SettingsUi } from './app/settingsWiring'

import { pairAt } from './systems/pairDisplay'
import { CosmicCalendar, pickCalendarEntry } from './ui/calendar'

import { GalaxyLabels } from './ui/galaxyLabels'
import { systemOfStar } from './systems'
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
import { findHostStar, type FeedWorld } from './ui/feedPolicy'
import { SystemLabels } from './ui/systemLabels'

import { Selection, indexOfId } from './ui/selection'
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
import { focusKeyOf } from './app/focus'
import { WorldLookup } from './app/worldLookup'
import { Markers } from './app/markers'
import { CameraControl } from './app/cameraControl'
import { NextWorld } from './app/nextWorld'
import { FeedFocus } from './app/feedFocus'
import { CloseUp } from './app/closeUp'
import { SelectionControl } from './app/selectionControl'

const FIRST_BEATS: Record<FirstKind, TitleBeat> = { star: FIRST_STAR, galaxy: FIRST_GALAXY, habitable: FIRST_WORLD, closeup: FIRST_CLOSEUP }

const FOLLOW_CLICK_HINT = 'Esc stops following'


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
      lastTouchAt: () => cam.lastTouchAt,
      flyPlace: (x, y, reason, time, zoom) => {
        cam.flyPlace(x, y, reason, time, zoom)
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
      if (closeUp.travelTo({ starId, planetIndex: selector.planet.index, moonIndex: index })) {
        return
      }
      const move = moveTo(starId)
      const framing = camera.framesSystem(systemOfStar(params.seed, lookup.systemIdOfBody(starId)))
      const revealSpec = systemOfStar(params.seed, starId)
      const revealPlanet = selector.planet.index
      const revealZoom = zoomToRevealMoons(revealSpec, revealPlanet)
      selector.selectMoon(starId, revealPlanet, index)
      if (moonMove(move, framing, camera.zoom, revealZoom) === 'glide') {
        cam.glideToPlanet(revealZoom)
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
      if (closeUp.travelTo({ starId, planetIndex: index, moonIndex: null })) {
        return
      }
      const move = moveTo(starId)
      const framing = camera.framesSystem(systemOfStar(params.seed, lookup.systemIdOfBody(starId)))
      selector.selectPlanet(starId, index, planet.name)
      if (stripMove(move, framing) === 'glide') {
        cam.glideToPlanet()
      }
    },
    onCloseButton: () => {
      closeUp.closeButtonPress()
    },
    onToggleClouds: () => {
      settingsUi.setClouds(!settingsUi.clouds)
    },
    onBack: () => {
      if (selection.id !== null) {
        if (cam.job !== null) {
          cam.cancelMotion()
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
  const feedWiring = new FeedWiring({ ui, storage, cosmos, display: toastDisplay, world: feedWorld, port: { quiet: () => quietOn, speed: () => speed.speed, focus: (entry) => feedFocus.focusEntry(entry), flushStories: () => naming.flushStories() } })
  const feed = feedWiring.feed
  const toasts = feedWiring.toasts
  const toastPolicy = feedWiring.policy
  const planetToasts = feedWiring.planets
  const overlayToasts = feedWiring.overlays
  const yourStars = new YourStars(
    (key) => {
      feedFocus.jumpToStar(key)
    },
    (key) => {
      feedFocus.showPlaceOf(key)
    },
    storage,
  )
  feed.mountStars(yourStars.node)
  const calendar = new CosmicCalendar(ui, tips, (entry) => {
    pickCalendarEntry(entry, feedWorld, {
      focus: (picked) => {
        feedFocus.focusEntry(picked)
      },
      gone: () => {
        toastDisplay.push([say('calendarGone').text])
      },
    })
  })
  const rogueCauses = new RogueCauses()
  const lookup = new WorldLookup({ seed: params.seed, client, naming, names, galaxies, rogueCauses })
  const selector = new SelectionControl({ model: selection, galaxyWatch, milestones, lookup, names, client, now: () => now() })
  const markers = new Markers({ seed: params.seed, camera, lookup, intake, selectGas: () => selectGasOn, shownClose: () => closeUp.shown })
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

  let quietOn = loadSettings(storage).quiet === true
  let selectGasOn = selectGasOf(loadSettings(storage))
  const closeHints = new CloseHints(storage, (text) => {
    if (!quietOn) {
      toasts.hint(text)
    }
  })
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
  let followHintShown = false
  const now = (): number => performance.now()
  const cam = new CameraControl({
    seed: params.seed,
    fate,
    worldScale: world.scale,
    resumeSelected: plan.kind === 'resume' ? plan.record.page.view.selectedBody !== null : null,
    camera,
    client,
    intake,
    selection,
    selector,
    galaxyWatch,
    galaxies,
    lookup,
    close: {
      body: () => closeUp.body,
      glideActive: () => closeUp.glide.active,
      cancelGlide: () => {
        closeUp.glide.cancel()
      },
      cancelMotion: () => {
        closeUp.cancelMotion()
      },
      arrived: (done) => {
        closeUp.arrived(done)
      },
    },
    anchorOf: (uid) => scene.borders.anchorOf(uid),
    familyArrived: () => {
      nextWorld.reportArrival()
    },
    now,
  })
  const closeUp = new CloseUp({
    seed: params.seed,
    ui,
    tips,
    client,
    camera,
    glide: cam.glide,
    intake,
    selection,
    selector,
    lookup,
    clouds: () => settingsUi.clouds,
    hudBoxes: { boxes: (at) => hudBoxes.boxes(at) },
    flight: cam,
    artW: () => cam.size.artW(),
    artH: () => cam.size.artH(),
    viewMinPx: () => cam.size.viewMinPx(),
    blocked: () => closeHints.fire('wheelBlocked'),
    now,
  })
  const nextWorld = new NextWorld({ client, camera, habitability, toasts, selector, lookup, cam, closeUp, now })
  const feedFocus = new FeedFocus({ feedWorld, names, selector, lookup, cam })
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
        cam.glide.setInstant(reduced)
        closeUp.glide.setInstant(reduced)
      },
    },
    applied: (settings) => {
      scene.cloudLevel = nebulaeOf(settings)
      selectGasOn = selectGasOf(settings)
    },
  })
  const settingsPanel = settingsUi.panel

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
    stop: () => closeUp.stop(),
    resetView: () => {
      cam.resetView()
    },
    selectGalaxy: (uid) => {
      selector.selectGalaxy(uid)
    },
    dive: () => {
      cam.dive()
    },
    selectStar: (id) => {
      selector.selectStar(id)
    },
    selectPlanet: (starId, planetIndex, name) => {
      selector.selectPlanet(starId, planetIndex, name)
    },
    closeInto: (body) => {
      closeUp.closeInto(body)
    },
    leaveTo: (to) => {
      closeUp.leaveTo(to)
    },
  }

  const moveTo = (starId: number): SelectionMove =>
    selectionMove({
      sameSystem: selection.id !== null && lookup.systemIdOfBody(selection.id) === lookup.systemIdOfBody(starId),
      following: selection.following,
      followsBody: selection.followsBody,
      closeUp: closeUp.deep,
    })

  const selectHit = (frame: PickView, hit: PickHit): void => {
    if (hit.kind === 'planet') {
      if (closeUp.travelTo({ starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: null })) {
        return
      }
      const p = lookup.hostSpecOf(hostSystemId(frame, hit.starIndex), hit.starId).planets[hit.planetIndex]
      selector.selectPlanet(hit.starId, hit.planetIndex, p.name)
      return
    }
    if (hit.kind === 'moon') {
      if (closeUp.travelTo({ starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: hit.moonIndex })) {
        return
      }
      selector.selectMoon(hit.starId, hit.planetIndex, hit.moonIndex)
      return
    }
    selector.selectStar(frame.id[hit.index])
  }

  const hudBoxes = new HudBoxes(ui)
  const zoomBy = (ax: number, ay: number, factor: number): void => {
    cam.userCancel()
    bangFx.cancelDolly()
    closeUp.zoomBy(ax, ay, factor)
    onboarding.notify('zoomed', now())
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
        cam.resetView()
        break
      case 'diveIn':
        closeUp.diveIn()
        break
      case 'diveOut':
        closeUp.backOutStep()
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
        nextWorld.go()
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
        closeUp.toParent()
        break
      case 'follow':
        if (galaxyWatch.sel !== null) {
          galaxyWatch.sel.following = !galaxyWatch.sel.following
        } else {
          selection.toggleFollow(selector.planet !== null)
        }
        break
      case 'deselect':
        switch (escapeStep({ helpOpen: help.isOpen, calendarOpen: calendar.isOpen, logOpen: feed.isOpen, following: selector.snapshot().following, settingsOpen: settingsPanel.isOpen, uiHidden: settingsPanel.uiHidden, closeUp: closeUp.stop() !== 'system' })) {
          case 'closeSettings': floating.close('settings'); break
          case 'showUi': settingsPanel.setHidden(false); break
          case 'closeHelp': floating.close('help'); break
          case 'closeCalendar': floating.close('calendar'); break
          case 'closeLog': floating.close('log'); break
          case 'leaveCloseUp':
            closeUp.leaveTo('system')
            break
          case 'stopFollowing':
            cam.cancelMotion()
            selector.stopFollowing('key-escape')
            break
          case 'deselect':
            cam.cancelMotion()
            selector.clear('key-deselect')
            break
        }
        break
    }
  }

  const resize = (): void => {
    const size = presenter.resize(window.innerWidth, window.innerHeight)
    scene.resize(size.artW, size.artH)
    cam.resize(size.artW, size.artH)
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
      if (closeUp.inLock()) {
        closeUp.turnBy(dx)
        return
      }
      bangFx.cancelDolly()
      cam.cancelMotion()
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
      if (cam.job !== null) {
        cam.userCancel()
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
      if (cam.job !== null) {
        cam.userCancel()
      }
      const frame = client.latest
      const hit = markers.pickDrawn(ax, ay, touch)
      if (!frame || intake.drawn === null || hit === null) {
        cam.backOut()
        return
      }
      const target: Parameters<typeof doubleClickStep>[0] = hit.kind === 'body' ? (intake.drawn.pick.kind[hit.index] === Kind.Star ? 'star' : 'body') : hit.kind
      const step = doubleClickStep(target)
      if (step === 'ignore') {
        return
      }
      selectHit(intake.drawn.pick, hit)
      if (closeUp.traveling) {
        return
      }
      const picked = selector.bodyOfSelection()
      if (step === 'close' && picked !== null) {
        closeUp.closeInto(picked)
      } else {
        cam.dive()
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
      if (help.isOpen || !closeUp.inLock() || (key !== 'ArrowLeft' && key !== 'ArrowRight')) {
        return false
      }
      closeUp.turnKey(key === 'ArrowRight' ? 1 : -1)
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
      selection,
      cam,
      closeUp,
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
      now,
      darkMatter: () => showDarkMatter,
      quiet: () => quietOn,
      selectGas: () => selectGasOn,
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
        stop: closeUp.stop(),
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
          flight: cam.job === null ? null : cam.job.arrive,
          flightMs: cam.job === null || !cam.glide.planned ? null : cam.glide.durationMs,
          flightFrom: cam.job === null || cam.job.from === null ? null : focusKeyOf(cam.job.from),
          lock: closeUp.inLock(),
          targetScreen: cam.focusScreen === null ? null : [cam.focusScreen.x * ART_SCALE, cam.focusScreen.y * ART_SCALE],
        }),
        pose: () => ({ x: camera.x, y: camera.y, zoom: camera.zoom }),
        setPose: (x: number, y: number, zoom: number) => { camera.x = x; camera.y = y; camera.zoom = zoom },
        maxZoom: () => camera.maxZoom,
        viewSize: () => ({ width: camera.viewW, height: camera.viewH }),
        worldToScreen: (x: number, y: number) => ({ x: camera.worldToScreenX(x), y: camera.worldToScreenY(y) }),
        systemZoom: (spec: SystemSpec) => camera.systemFrameZoom(spec),
        galaxyZoom: (radius: number) => cam.size.galaxyFitZoom(radius),
        cancelMotion: () => cam.cancelMotion(),
        rememberReturn: () => cam.back.remember(),
        dive: () => cam.dive(),
      },
      selection: {
        starId: () => selection.id,
        following: () => selection.following,
        followsBody: () => selection.followsBody,
        followKey: () => (selection.following ? cam.followingKey : null),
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
      probe: { arm: (wanted, mode, from, resolve) => { cam.armProbe(wanted, mode, from, resolve) } },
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
      shownClose: () => closeUp.shown,
    })
  }
  loop.start()
}

void bootSaves(start).catch(showBootError)
