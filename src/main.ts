import './ui/style.css'
import { ART_SCALE } from './config'
import { Camera } from './render/camera'
import { HudBoxes } from './ui/hudBoxes'

import { Presenter } from './render/present'
import { SceneRenderer } from './render/scene'
import { nearImage } from './render/period'
import { SimClient } from './worker/client'
import type { FeedRecord } from './worker/feed'
import { Hud } from './ui/hud'
import { cameraReadoutOf, type CameraReadout } from './ui/devReadouts'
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
import { reducedMotion } from './ui/motion'
import { loadSettings, nebulaeOf, updateSettings } from './ui/settings'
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
import { Input } from './app/input'
import { PageFlags } from './app/pageFlags'
import { buildActions } from './app/actionTable'
import { createCardHandlers } from './app/cardHandlers'
import { FrameIntake } from './app/frameIntake'
import { FrameLoop } from './app/loop'
import { focusKeyOf } from './app/focus'
import { WorldLookup } from './app/worldLookup'
import { Markers } from './app/markers'
import { CameraControl } from './app/cameraControl'
import { NextWorld } from './app/nextWorld'
import { FeedFocus } from './app/feedFocus'
import { CloseUp } from './app/closeUp'
import { SelectionControl } from './app/selectionControl'

const FIRST_BEATS: Record<FirstKind, TitleBeat> = { star: FIRST_STAR, galaxy: FIRST_GALAXY, habitable: FIRST_WORLD, closeup: FIRST_CLOSEUP }



function start(plan: BootPlan, env: StartEnv): void {
  const seed = plan.kind === 'resume' ? plan.record.seed : plan.seed
  const options: UniverseOptions = plan.kind === 'resume' ? plan.record.options : plan.options
  const params = { ...parseParams(location.search, () => seed), seed }
  syncSeedUrl(seed)
  if (runLab(params.lab)) {
    return
  }
  const storage = browserStorage()
  const flags = new PageFlags(storage, {
    refreshSettings: () => settingsPanel.refresh(),
    hint: (text) => toasts.hint(text),
  })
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

  const speed = new SpeedControl(speedFromSearch(location.search))
  const lag = new SpeedLag()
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
      input.dispatch(action)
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
  const card = new InfoCard(
    ui,
    createCardHandlers(() => ({ seed: params.seed, client, camera, naming, selection, selector, lookup, cam, closeUp, settingsUi, dispatch: (action) => { input.dispatch(action) } })),
    tips,
  )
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
    quiet: () => flags.quiet,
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
  const feedWiring = new FeedWiring({ ui, storage, cosmos, display: toastDisplay, world: feedWorld, port: { quiet: () => flags.quiet, speed: () => speed.speed, focus: (entry) => feedFocus.focusEntry(entry), flushStories: () => naming.flushStories() } })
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
  const markers = new Markers({ seed: params.seed, camera, lookup, intake, selectGas: () => flags.selectGas, shownClose: () => closeUp.shown })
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

  const closeHints = new CloseHints(storage, (text) => {
    flags.hintUnlessQuiet(text)
  })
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
    quiet: { get: () => flags.quiet, set: (on) => flags.setQuiet(on) },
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
      flags.applySettings(settings)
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

  const hudBoxes = new HudBoxes(ui)
  const floating = new FloatingPanels({ help, calendar, log: feed, settings: settingsPanel }, () => tips.clear())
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

  const actions = buildActions({
    speed,
    syncSpeed,
    onboarding,
    milestones,
    flags,
    hud,
    camera,
    cam,
    closeUp,
    selector,
    galaxyWatch,
    settingsUi,
    settingsPanel,
    overlayPrefs,
    overlayToasts,
    toasts,
    toastDisplay,
    nextWorld,
    floating,
    feed,
    yourStars,
    help,
    calendar,
    zoomBy: (ax, ay, factor) => {
      input.zoomBy(ax, ay, factor)
    },
    now,
  })
  const input = new Input({ canvas, camera, client, intake, cam, closeUp, selector, lookup, markers, opening, bangFx, onboarding, toasts, help, actions, now })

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
      input,
      darkMatter: () => flags.darkMatter,
      quiet: () => flags.quiet,
      selectGas: () => flags.selectGas,
      diveHint: () => {
        flags.diveHint()
      },
    },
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
        step: (direction: 'faster' | 'slower') => input.dispatch(direction),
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
