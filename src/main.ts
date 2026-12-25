import './ui/style.css'
import './ui/lowCard.css'
import './ui/people/peopleCard.css'
import './ui/rail.css'
import './ui/settings.css'
import './ui/stripWorks.css'
import './ui/rareList.css'
import './ui/menu/menu.css'
import { Camera } from './render/camera'
import { Presenter } from './render/present'
import { SceneRenderer } from './render/scene'
import type { FeedRecord } from './worker/feed'
import { Hud } from './ui/hud'
import { FloatingPanels, RunPause } from './ui/panels'
import { parseParams, syncSeedUrl } from './ui/params'
import { Breadcrumb } from './ui/breadcrumb'
import { CloseHints } from './ui/closeHints'
import { runLab } from './app/labs'
import { crumbAct } from './app/hudWiring'
import { InputClock } from './app/inputClock'
import { createEndedStar } from './app/endedStar'
import { requireCanvas, requireElement } from './ui/dom'
import { HabitabilityCache, HabitableHold, OverlayPrefs, summarizeStar, type WorldCandidate } from './render/planetOverlay'
import { reducedMotion } from './ui/motion'
import { directorOf, loadSettings, nebulaeOf, tourWorldsOf } from './ui/settings'
import { SettingsUi } from './app/settingsWiring'
import { pairAt } from './systems/pairDisplay'
import { GalaxyLabels } from './ui/galaxyLabels'
import { ControlBar } from './ui/controls'
import { BodyTooltip, attachElementTip, createTipLayer } from './ui/tooltip'
import { RogueCauses } from './ui/rogueCauses'
import { InfoCard } from './ui/infoCard'
import { Toasts } from './ui/toasts'
import { Hints } from './ui/hints'
import { HelpOverlay } from './ui/help'
import { Onboarding } from './ui/onboarding'
import { FeedWiring } from './app/feedWiring'
import { wireCodex } from './app/codexWiring'
import { SavedBook } from './app/savedBodies'
import { remnantLinks } from './app/bookmarkFollow'
import { SystemLabels } from './ui/systemLabels'
import { Selection } from './ui/selection'
import { SpeedControl, SpeedLag, speedFromSearch } from './ui/speed'
import { browserStorage } from './ui/storage'
import { OnceKeys } from './ui/onceKeys'
import { firstLightLines } from './render/opening'
import { FIRST_CLOSEUP, FIRST_GALAXY, FIRST_STAR, FIRST_WORLD, TitleCard, firstGalaxyBeat, type TitleBeat } from './ui/titleCard'
import { Milestones, type FirstKind } from './ui/milestones'
import { Naming } from './app/naming'
import { subjectOf } from './app/renameSubject'
import { universeKey, type UniverseOptions } from './save/format'
import type { BootPlan } from './save/boot'
import { bootSaves, type StartEnv } from './save/startup'
import { showBootError } from './ui/bootError'
import { Opening } from './app/opening'
import { bakedFirst } from './app/bangBake'
import { StartMenu } from './app/menu/startMenu'
import { aloneTouch } from './app/touch/aloneTouch'
import type { Touch } from './app/touch/touch'
import { byMode, warmStory } from './story/door'
import { openingPortOf } from './app/openingPort'
import { GalaxyWatch } from './app/galaxies'
import { Input } from './app/input'
import { startClient } from './app/clientBoot'
import { restoreFeed, restoreParts, restoreView } from './app/resume'
import { PlanetResume, lostAt } from './app/planetResume'
import { createPersistence } from './app/persistWiring'
import { createCrumbPort } from './app/crumbPort'
import { createFeedWorld } from './app/feedWorld'
import { PageFlags } from './app/pageFlags'
import { buildActions } from './app/actionTable'
import { createCardHandlers } from './app/cardHandlers'
import { FrameIntake } from './app/frameIntake'
import { FrameLoop } from './app/loop'
import { LateStory } from './app/lateStory'
import { SavedWorlds } from './app/savedWorlds'
import { LifeBook } from './app/lifeBook'
import { LifeWatch } from './app/lifeWatch'
import { CivPage } from './app/civWiring'
import { wireDevHooks } from './app/devWiring'
import { WorldLookup } from './app/worldLookup'
import { Markers } from './app/markers'
import { CameraControl } from './app/cameraControl'
import { ViewRoom } from './app/viewRoom'
import { NextWorld } from './app/nextWorld'
import { TourWorlds } from './app/tourWorlds'
import { FeedFocus } from './app/feedFocus'
import { CloseUp } from './app/closeUp'
import { worldViewsFor } from './app/worldViews'
import { citySurfaceFor } from './app/cityWiring'
import { ImpactWiring } from './app/impactWiring'
import { SelectionControl } from './app/selectionControl'
import { wireGalaxyTour } from './app/galaxyTourWiring'
import { PaceControl } from './app/paceControl'
import { ResumeGate, resumeNeedsGate } from './app/resumeGate'
import { TourToastGate } from './app/tourToasts'
import { GuideControl } from './ui/guideControl'
import { HandWiring, handRestored } from './app/handWiring'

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
  const persist = createPersistence(
    { seed, options, mode: env.mode, store: env.store, resumed: plan.kind === 'resume' ? plan.record : null, replaces: env.replaces, storage },
    () => ({ client, names, naming, feed, toasts, toastPolicy, galaxies, galaxyWatch, milestones, rogueCauses, camera, speed, selection, selector, habitability, hud, now, lateStory, savedBook, savedWorlds, hand, restingSpeed: () => opening.restingSpeed(civPage.restingSpeed(speed.speed)) }),
  )
  const client = startClient(seed, options, plan, persist.autosaveMs)
  const intake = new FrameIntake(client, env.onFirstFrame)

  const speed = new SpeedControl(speedFromSearch(location.search))
  const lag = new SpeedLag()
  const resumeGate = new ResumeGate(plan.kind === 'resume' && resumeNeedsGate(plan.record.page.view))
  const pace = new PaceControl({ client, speed, hold: () => null, gate: resumeGate })
  const syncSpeed = (): void => {
    pace.sync()
  }
  syncSpeed()
  if (params.autobang) {
    client.command({ type: 'bang' })
  }

  const canvas = requireCanvas('view')
  const presenter = new Presenter(canvas)
  const scene = new SceneRenderer(1, 1, params.seed)
  scene.cloudLevel = nebulaeOf(loadSettings(storage))
  scene.holes.defer()
  const camera = new Camera()
  const ui = requireElement('ui')
  const hud = new Hud(ui, browserStorage(), params.debug)
  const tips = createTipLayer(ui)
  attachElementTip(tips, hud.scaleElement)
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
  controls.setDevLog(params.debug === true)
  pace.onSync(() => controls.quick(pace.rate, speed.effective))
  const hints = new Hints(ui, tips, storage, () => { closeHints.leftCloseUp(); naming.hintAway() })
  const fate = options.fate
  const opening = new Opening({
    ui,
    skipParent: hints.extra,
    fate,
    seed: params.seed,
    speed,
    clock: hud.fateLine,
    port: openingPortOf(() => ({ speed, syncSpeed, toasts, client, camera, cam, intake, galaxies, selection, galaxyWatch, nextWorld, feed, input: inputClock })),
  })
  const bangFx = opening.bang
  const fatePicker = opening.picker
  const fateDirector = opening.director
  const fateEnd = opening.end
  const card = new InfoCard(ui, createCardHandlers(() => ({ client, camera, naming, selection, selector, lookup, cam, closeUp, settingsUi, ended: () => ended, civs: civPage, hand, dispatch: (action) => { input.dispatch(action) } })), tips)
  const tooltip = new BodyTooltip(tips)
  const breadcrumb = new Breadcrumb(ui, (level) => {
    crumbAct(crumbPort, level)
  })
  const titleCard = new TitleCard(ui)
  const toastDisplay = new Toasts(hints.column)
  const runPause = new RunPause(() => !speed.paused, () => { speed.togglePause(); syncSpeed() })
  const help = new HelpOverlay(
    ui,
    {
      onShowTips: () => { hints.turnOn(); onboarding.reset(); milestones.again(); closeHints.again(); naming.hintAgain() },
      onOpen: () => runPause.hold(),
      onClose: () => runPause.release(),
    },
    undefined,
    tips,
  )

  const naming = new Naming(seed, storage, `lifeborn.names.${universeKey(seed, options)}`, plan.kind === 'resume' ? plan.record.page.names : undefined, {
    latest: () => client.latest,
    selected: () => selection.id,
    saveOnce: (ref) => !savedBook.hasRef(ref) && savedBook.toggle(ref),
    subject: () => subjectOf({ selection, selector, galaxyWatch, lookup, rogueCauses, hasRecord: (id) => naming.book.recordOfBody(id) !== undefined, latest: () => client.latest }),
    galaxies: { find: (uid) => galaxyWatch.tracker.find(uid), autoNameOf: (uid) => galaxyWatch.tracker.autoNameOf(uid), otherNames: (uid) => galaxyWatch.otherNames(uid), rename: (uid, text) => { galaxyWatch.renameGalaxy(uid, text) } },
    quiet: () => flags.quiet || fateEnd.ended,
    tipsOn: () => hints.on,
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
    hint: (text) => toasts.hint(text),
  })
  const names = naming.book
  const onboarding = new Onboarding(storage)
  const milestones = new Milestones((kind) => {
    const messages = firstLightLines(kind)
    if (messages.length > 0) {
      toasts.push(messages, opening.flyToMark)
    } else {
      if (kind === 'habitable') {
        nextWorld.noteFirst()
      }
      titleCard.request(kind === 'galaxy' ? firstGalaxyBeat(galaxyWatch.firstGroup()) : FIRST_BEATS[kind], performance.now(), false, () => opening.flyToFirst(kind))
    }
  })
  const onces = new OnceKeys()
  const selection = new Selection()
  const overlayPrefs = new OverlayPrefs(storage)
  const habitability = new HabitabilityCache(
    (_id, mass, sysId, mask, cut, pair, forming, traits, climate) => summarizeStar(params.seed, sysId, mass, mask, cut, pair, forming, traits, climate),
    (frame, index) => pairAt(params.seed, frame, index, frame.id[index]),
  )
  const worldCandidates: WorldCandidate[] = []
  const nextHold = new HabitableHold()
  const systemLabels = new SystemLabels(ui)
  const galaxyWatch = new GalaxyWatch({
    seed: params.seed,
    ui,
    onces,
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
  const feedWorld = createFeedWorld({ seed: params.seed, client, camera, habitability, galaxies, names, lookup: { systemAround: (starId) => lookup.systemAround(starId), slotOfStar: (starId, index) => lookup.slotOfStar(starId, index), slotAt: (frame, at, index) => lookup.slotAt(frame, at, index), worldStateOf: (planet, frame, index) => lookup.worldStateOf(planet, frame, index) } })
  const savedBook = new SavedBook(() => names.adopted().filter((rec) => rec.ended === undefined).map((rec) => rec.body).filter((body): body is number => body !== null), (id) => lookup.systemIdOfBody(id))
  savedBook.importState(plan.kind === 'resume' ? plan.record.page.saved : undefined)
  const tourGate = new TourToastGate(camera, client)
  const feedWiring = new FeedWiring({ gate: tourGate, ui, storage, onces, display: toastDisplay, world: feedWorld, isBookmarked: (id) => savedBook.bookmarked(id), isPlanetSaved: (sysId, planet) => savedBook.planetSaved(sysId, planet), followBookmarks: (batch) => { savedBook.follow(remnantLinks(batch), (id) => names.heirOf(id)) }, port: { quiet: () => flags.quiet, speed: () => speed.speed, focus: (entry) => feedFocus.focusEntry(entry), flushStories: () => naming.flushStories() } })
  const feed = feedWiring.feed
  const toasts = feedWiring.toasts
  const lateStory = new LateStory({ log: feed.log, toasts, cards: titleCard, restored: plan.kind === 'resume' ? plan.record.page.lateStory : undefined })
  const toastPolicy = feedWiring.policy
  const planetToasts = feedWiring.planets
  const overlayToasts = feedWiring.overlays
  const codex = wireCodex({ ui, tips, world: feedWorld, toasts: toastDisplay, book: savedBook, focus: (target) => feedFocus.focusEntry(target),
    saved: () => ({ seed: params.seed, adopted: () => names.adopted(), latest: () => client.latest, lookup, bodyTitle: (id) => crumbPort.bodyTitle(id), bodyName: (ref) => names.bodyName(ref), endingOf: (id) => names.endingOf(id), civLineOf: (hostId, planet) => civPage.savedLine(hostId, planet),
      jumpToStar: (key) => feedFocus.jumpToStar(key), showPlaceOf: (key) => feedFocus.showPlaceOf(key), selectStar: (id) => selector.selectStar(id), release: () => { naming.rename('') }, releaseKey: (key) => { naming.releaseKey(key) } }) })
  feedWiring.watchStory(() => codex.isOpen && codex.tab === 'story')
  const rogueCauses = new RogueCauses()
  const lifeBook = new LifeBook()
  const lookup = new WorldLookup({ seed: params.seed, client, naming, names, galaxies, rogueCauses, life: lifeBook, civ: { markOf: (host, sys, planet) => civPage.looks.markOf(host, sys, planet), colonyAt: (host, sys, planet) => civPage.looks.colonyAt(host, sys, planet), moonBaseAt: (sys, planet, moon) => civPage.layer.moonBaseAt(sys, planet, moon), stationAt: (sys, planet) => civPage.layer.stationAt(sys, planet), dwellersAt: (host, planet) => civPage.dwellersAt(host, planet) } })
  const lifeWatch = new LifeWatch({ book: lifeBook, log: feed.log, toasts, world: feedWorld, saved: savedBook })
  const civPage = new CivPage({ seed: params.seed, ui, client, storage, saved: savedBook, systemOf: (id) => lookup.systemIdOfBody(id), log: feed.log, toasts, galaxies: () => galaxies.list, autopilot: () => galaxyTour.tour.autopilot || opening.busy, focus: (target) => feedFocus.focusEntry(target), lifeRung: (hostId, slot) => lifeBook.rungOf(hostId, slot), covered: () => floating.anyOpen || help.isOpen, pace, civTab: (sysId, planet) => card.requestCiv(sysId, planet) })
  const civs = civPage.layer
  resumeGate.attach({ latest: () => client.latest, read: () => civs.book.readFrame, now: () => now() })
  const hand = new HandWiring({ seed, ui, client, restored: plan.kind === 'resume' ? handRestored(plan.record) : undefined, log: feed.log, saved: savedBook, life: lifeBook, civs: civs.book, lookup, emblemOf: (civ) => civPage.presence.emblemOf(civ, false), planetName: (hostId, slot) => feedWorld.planetName(hostId, slot), toasts, paused: () => speed.paused })
  const savedWorlds = new SavedWorlds({ book: savedBook, lookup, log: feed.log, toasts, restored: plan.kind === 'resume' ? plan.record.page.outsideZone : undefined, lifeTold: (sysId, planet, nowMs) => lifeWatch.toldRecently(sysId, planet, nowMs), hasLife: (hostId, planet) => lifeBook.rungOf(hostId, planet) >= 1 })
  const selector = new SelectionControl({ model: selection, galaxyWatch, milestones, lookup, names, client, now: () => now() })
  const impacts = new ImpactWiring({ client, lookup, selector, speed, pace, watching: () => civPage.watchActive, busy: () => galaxyTour.tour.autopilot || opening.busy })
  civs.setTrips(impacts.trips.store)
  const markers = new Markers({ seed: params.seed, camera, lookup, intake, selectGas: () => flags.selectGas, shownClose: () => closeUp.shown, comets: () => impacts.look.set })
  restoreParts(plan, { onboarding, galaxyWatch, milestones, toastPolicy, rogueCauses })

  const closeHints = new CloseHints(storage, (text) => flags.hintUnlessQuiet(text), () => hints.on)
  const now = (): number => performance.now()
  const inputClock = new InputClock(window, now)
  const cam = new CameraControl({
    fate,
    worldScale: options.scale,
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
  const worldViews = worldViewsFor(params.seed, client, civPage, lookup)
  card.strip.homeOf = worldViews.closeWorld
  const closeUp = new CloseUp({
    seed: params.seed,
    client,
    camera,
    intake,
    selection,
    selector,
    lookup,
    clouds: () => settingsUi.clouds, world: worldViews.closeWorld, city: citySurfaceFor(params.seed, client, worldViews, lookup, camera, canvas),
    flight: cam,
    artW: () => cam.size.artW(),
    artH: () => cam.size.artH(),
    viewMinPx: () => cam.size.viewMinPx(),
    centres: () => galaxies.list,
    blocked: () => closeHints.fire('wheelBlocked'),
    now,
  })
  const ended = createEndedStar({ camera, cam, closeUp, selection, selector, names, galaxyWatch, galaxies, input: inputClock })
  const nextWorld = new NextWorld({ client, camera, habitability, toasts, selector, lookup, cam, closeUp, now })
  const tourWorlds = new TourWorlds({ client, camera, habitability, lookup, saved: savedBook, civs: civs.book, life: lifeBook, civLine: (hostId, slot) => civPage.savedLine(hostId, slot), now })
  const galaxyTour = wireGalaxyTour({ seed: params.seed, onces, gate: tourGate, forms: scene.forms, toasts, ui, tips, storage, search: location.search, reduced: reducedMotion(), now, camera, galaxies, galaxyWatch, tourWorlds, selector, cam, anchorOf: (uid) => scene.borders.anchorOf(uid), client, lookup, hudLine: hud.galaxyLine, hints, openFinder: () => { input.dispatch('galaxies') } })
  const feedFocus = new FeedFocus({ feedWorld, names, selector, lookup, cam })
  civPage.attachWatch({ tips, speed, syncSpeed, selector, cam, camera, controls, lifeWatch, now, world: worldViews, card, showUi: () => settingsPanel.setHidden(false) })
  opening.stage.hold.join({ pace, speed, controls, client, civ: () => civPage.hold })
  const settingsUi = new SettingsUi({
    ui,
    storage,
    tips,
    stats: { get: () => hud.stats, set: (on) => hud.setStats(on) },
    quiet: { get: () => flags.quiet, set: (on) => flags.setQuiet(on) },
    saves: persist,
    motion: {
      flights: (reduced) => {
        cam.glide.setInstant(reduced)
        closeUp.glide.setInstant(reduced)
      },
    },
    applied: (settings) => {
      scene.cloudLevel = nebulaeOf(settings)
      galaxyTour.tour.setSetting(directorOf(settings))
      galaxyTour.tour.setWorlds(tourWorldsOf(settings))
      flags.applySettings(settings)
    },
  })
  const settingsPanel = settingsUi.panel
  const room = new ViewRoom({ camera, whole: () => settingsPanel.uiHidden || opening.busy || (client.latest?.epoch ?? 'singularity') === 'singularity', still: reducedMotion, selected: () => selector.snapshot().star !== null || selector.snapshot().galaxy !== null })
  card.spot.onCover = (px) => room.coverBottom(px)
  selector.onSelect = () => room.expect()

  client.onFeed = (records: readonly FeedRecord[]) => naming.noteFeed(records)
  scene.nameSystem = (sysId, starId) => lookup.hostSpecOf(sysId, starId)

  client.onSave = (save) => persist.onSave(save)
  persist.bindPageEvents()

  const crumbPort = createCrumbPort({ selection, selector, galaxyWatch, naming, lookup, closeUp, cam, ended, rogueCauses, latest: () => client.latest })

  const floating = new FloatingPanels({ help, codex, log: feed, settings: settingsPanel, galaxies: galaxyTour.finder.panel }, () => tips.clear())
  const resize = (): void => {
    const size = presenter.resize(window.innerWidth, window.innerHeight)
    scene.resize(size.artW, size.artH)
    cam.resize(size.artW, size.artH)
  }
  resize()
  window.addEventListener('resize', resize)
  const planetResume = new PlanetResume(restoreView(plan, camera, speed, syncSpeed), { closeUp, lookup, lost: (starId, index, frame) => lostAt(lookup, starId, index, frame) })
  if (env.notice !== null) {
    toasts.hint(env.notice)
  }
  restoreFeed(plan, feed)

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
    ended,
    settingsUi,
    settingsPanel,
    overlayPrefs,
    overlayToasts,
    toasts,
    toastDisplay,
    nextWorld,
    floating,
    feed,
    help, hand, guides: new GuideControl(ui, tips, help),
    codex,
    savedBook,
    galaxyList: galaxyTour.finder.panel,
    civs: civPage,
    zoomBy: (ax, ay, factor) => {
      input.zoomBy(ax, ay, factor)
    },
    devLog: params.debug === true,
    now,
  })
  const input = new Input({ canvas, camera, client, intake, cam, closeUp, selector, markers, borders: scene.borders, opening, bangFx, onboarding, help, actions, now })

  const loop = new FrameLoop(
    {
      canvas,
      params,
      client,
      intake,
      persist,
      camera, room,
      scene,
      presenter,
      selection,
      cam,
      closeUp,
      selector,
      ended,
      planetResume,
      lookup,
      markers,
      card,
      tooltip,
      toasts,
      hud,
      hints,
      controls,
      codex,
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
      lateStory,
      breadcrumb,
      savedBook,
      savedWorlds,
      lifeWatch,
      civs, civPage, hand, worldViews, impacts,
      rogueCauses,
      closeHints,
      settingsUi,
      speed,
      lag,
      crumbPort,
      now,
      input, flags,
      ...galaxyTour,
      floating, help, pace,
    },
  )
  if (import.meta.env.DEV) {
    wireDevHooks({ seed: params.seed, client, intake, camera, scene, selection, selector, galaxyWatch, speed, cam, closeUp, input, markers, lookup, loop, now, finale: opening.finale, bang: opening.stage, pace, civs, hand, worldViews, impacts, room })
  }
  loop.start()
}

const menu = new StartMenu(() => requireElement('ui'), warmStory)
const touchOf = (seed: number): Touch => menu.touch ?? aloneTouch(requireElement('ui'), seed)
void bootSaves(bakedFirst(menu.handsOver(byMode(start, touchOf, showBootError)), showBootError), menu.show).catch(showBootError)
