import './ui/style.css'
import { ART_SCALE, COSMIC } from './config'
import { Kind } from './sim/bodies'
import { hostCut, hostMask, hostSystemId, hostsSystem, lostCause, planetStateFor, type PlanetState, type StarLight } from './systems'
import { fateScale } from './features/fate'
import { AttachCarry, Camera, FollowCentre, FollowMemory, ViewGlide, ZOOM_STEP, flightMs, panPathLength, storedNow, zoomPathLength, type FlyEnv, type Point2, type ViewPose } from './render/camera'
import { edgeTargetOf } from './render/pairs'
import { EdgeMarker } from './ui/edgeMarker'
import { HudBoxes } from './ui/hudBoxes'
import { clampToFree } from './render/edgeClamp'
import { moonMove, selectionMove, stripMove, type SelectionMove } from './render/selectionMove'
import {
  CloseGlide,
  Z0,
  backStop,
  bodyRadiusPx,
  diveStop,
  cardCloseStep,
  doubleClickStep,
  dropsLock,
  familyZoom,
  lockedMaxZoom,
  keyTurn,
  type TipBody,
  moonBasePx,
  stopOf,
  turnedViewLon,
  wheelLockAction,
  type CloseBody,
  type CloseTarget,
  type Stop,
} from './render/closeup'
import { buildCloseScene, CloseRigs, moonWorldOrbit, type CloseScene } from './render/closeScene'
import { ringSpecFor } from './surface/rings'

import { pickWithClose, type PickHit, type PickView } from './render/pick'
import { Presenter } from './render/present'
import { SceneRenderer, clampedRadiusPx, type BodyMarker } from './render/scene'
import { MOON_DOT_PX, moonAnchorInto, moonBoundPx, moonDrawPx, moonOrbitsBlendPx, moonWorldOrbitsPx, planetAnchorInto, planetRadiusPx, zoomToRevealMoons, type Point } from './render/planets'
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
import { HabitabilityCache, HabitableHold, NO_HABITABLE_NOW, NO_HABITABLE_WORLDS, ONLY_HABITABLE_WORLD, OverlayPrefs, WorldCycle, habitabilityLight, habitabilityLostNote, isHabitable, summarizeStar, worldKey, type WorldCandidate } from './render/planetOverlay'
import { actionForKey, allowedWhileHelp, escapeStep, type Action } from './ui/actions'
import { reducedMotion } from './ui/motion'
import { loadSettings, nebulaeOf, selectGasOf, updateSettings } from './ui/settings'
import { SettingsUi } from './app/settingsWiring'
import { kindName, namedHoverText } from './ui/describe'

import { lightMassAt, pairAt } from './systems/pairDisplay'
import { CosmicCalendar, pickCalendarEntry } from './ui/calendar'

import { GalaxyLabels } from './ui/galaxyLabels'
import {
  drawnOffsetInto,
  starSystemSeed,
  systemOfStar,
  type Offset,
  type PlanetSpec,
} from './systems'
import { ControlBar } from './ui/controls'
import { BodyTooltip, attachElementTip, createTipLayer, hoverTextOf } from './ui/tooltip'
import { RogueCauses } from './ui/rogueCauses'
import { InfoCard } from './ui/infoCard'
import { Toasts } from './ui/toasts'
import { Hints } from './ui/hints'
import { HelpOverlay } from './ui/help'
import { Onboarding } from './ui/onboarding'
import { FeedWiring } from './app/feedWiring'
import { say } from './ui/messages'
import { lostSlotStatus, type StripSystem } from './ui/planetStrip'
import type { SystemSpec } from './systems/types'
import { YourStars, endingLine, livingLine } from './ui/yourStars'
import { findHostStar, resolveSubject, type FeedEntry, type FeedWorld } from './ui/feedPolicy'
import { SystemLabels } from './ui/systemLabels'

import { Selection, indexOfId, lockFollowBody, retarget } from './ui/selection'
import { SpeedControl, SpeedLag, resumeSpeed, speedFromSearch } from './ui/speed'
import { browserStorage } from './ui/storage'
import { SINGULARITY_REACH_ART } from './render/bangFx'
import { firstLightLines } from './render/opening'
import { FIRST_CLOSEUP, FIRST_GALAXY, FIRST_STAR, FIRST_WORLD, TitleCard, type TitleBeat } from './ui/titleCard'
import { Milestones, type FirstKind } from './ui/milestones'
import { displayName, type NameRecord } from './names/book'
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
import { createLoopState, type FlightJob, type Focus, type SelectionSnapshot } from './app/loopState'

const FIT_FRACTION = 0.45
const FIRST_BEATS: Record<FirstKind, TitleBeat> = { star: FIRST_STAR, galaxy: FIRST_GALAXY, habitable: FIRST_WORLD, closeup: FIRST_CLOSEUP }

const OFF_SCREEN_FRACTION = 0.45
const CLEAR_LOG_MAX = 200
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
        clearSelection(reason)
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
      clearSelection('card-close')
    },
    onSelectMoon: (index) => {
      const frame = client.latest
      const starId = selection.id
      if (!frame || starId === null || ls.planetSel === null) {
        return
      }
      const at = indexOfId(frame.id, frame.count, starId)
      if (at < 0 || !hostsSystem(frame.kind[at], frame.sysId[at])) {
        return
      }
      const host = hostAt(frame, at)
      const planet = host.planets[ls.planetSel.index]
      if (planet === undefined || planet.moons[index] === undefined) {
        return
      }
      if (travelTo({ starId, planetIndex: ls.planetSel.index, moonIndex: index })) {
        return
      }
      const move = moveTo(starId)
      const framing = camera.framesSystem(systemOfStar(params.seed, systemIdOfBody(starId)))
      const revealSpec = systemOfStar(params.seed, starId)
      const revealPlanet = ls.planetSel.index
      const revealZoom = zoomToRevealMoons(revealSpec, revealPlanet)
      selectMoon(starId, revealPlanet, index)
      if (moonMove(move, framing, camera.zoom, revealZoom) === 'glide') {
        glideToPlanet(revealZoom)
      }
    },
    onBackToPlanet: () => {
      if (selection.id === null || ls.planetSel === null) {
        return
      }
      selectPlanet(selection.id, ls.planetSel.index, ls.planetSel.name)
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
      const planet = hostAt(frame, at).planets[index]
      if (planet === undefined || lostCause(planet, hostMask(frame, at), hostCut(frame, at)) !== null) {
        return
      }
      if (travelTo({ starId, planetIndex: index, moonIndex: null })) {
        return
      }
      const move = moveTo(starId)
      const framing = camera.framesSystem(systemOfStar(params.seed, systemIdOfBody(starId)))
      selectPlanet(starId, index, planet.name)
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
        selectStar(selection.id)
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
    systemOf: (bodyId) => systemIdOfBody(bodyId),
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
    selectGalaxyUid(uid)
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
    planetName: (starId, index) => systemAround(starId).planets[index]?.name ?? '',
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
    const b = bodyOfSelection()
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

  const selectedStarIndex = (): number => {
    const frame = client.latest
    if (!frame || selection.id === null) {
      return -1
    }
    const index = indexOfId(frame.id, frame.count, selection.id)
    return index >= 0 && hostsSystem(frame.kind[index], frame.sysId[index]) ? index : -1
  }

  const clearLog: { reason: string; at: number; star: number | null; planet: string | null; following: boolean; galaxy: number | null }[] = []
  const selectionSnapshot = (): SelectionSnapshot => ({
    star: selection.id,
    planet: ls.planetSel?.name ?? null,
    following: selection.following || (galaxyWatch.sel?.following ?? false),
    galaxy: galaxyWatch.sel?.uid ?? null,
  })
  const noteClear = (reason: string, before: SelectionSnapshot = selectionSnapshot()): void => {
    clearLog.push({ reason, at: Math.round(now()), star: before.star, planet: before.planet, following: before.following, galaxy: before.galaxy })
    if (clearLog.length > CLEAR_LOG_MAX) {
      clearLog.shift()
    }
  }

  const clearSelection = (reason: string, before?: SelectionSnapshot): void => {
    noteClear(reason, before)
    ls.planetSel = null
    galaxyWatch.drop()
    selection.clear()
  }

  const stopFollowing = (reason: string): void => {
    if (selectionSnapshot().following) {
      noteClear(reason)
    }
    selection.stopFollowing()
    if (galaxyWatch.sel !== null) {
      galaxyWatch.sel.following = false
    }
  }

  const galaxyFitZoom = (radius: number): number =>
    Math.min(camera.maxZoom, Math.max(camera.minZoom, (Math.min(artW, artH) * FIT_FRACTION) / Math.max(radius, 1)))

  const selectGalaxyUid = (uid: number): void => {
    if (selection.id !== null) {
      noteClear('select-galaxy')
    }
    ls.planetSel = null
    selection.clear()
    galaxyWatch.select(uid)
    milestones.markDone('galaxy')
  }

  const hostSpecOf = (sysId: number, bodyId?: number): SystemSpec => naming.hostSpecOf(sysId, bodyId)
  const systemAround = (starId: number): SystemSpec => hostSpecOf(systemIdOfBody(starId), starId)
  const hostAt = (frame: FrameData, index: number): SystemSpec => hostSpecOf(hostSystemId(frame, index), frame.id[index])

  const currentPlanetName = (): string => {
    if (ls.planetSel === null || selection.id === null) {
      return ''
    }
    return systemAround(selection.id).planets[ls.planetSel.index]?.name ?? ls.planetSel.name
  }

  const hoverOf = (frame: FrameData, index: number): string => {
    const base = hoverTextOf(frame.kind[index], frame.mass[index], frame.flags[index])
    const rec = names.recordOfBody(frame.id[index])
    if (rec === undefined) {
      return base
    }
    return namedHoverText({ name: displayName(rec), tag: systemOfStar(params.seed, rec.origin).designation }, base)
  }

  client.onFeed = (records: readonly FeedRecord[]) => {
    persist.noteFeed(records)
    naming.noteFeed(records)
  }
  scene.nameSystem = (sysId, starId) => hostSpecOf(sysId, starId)

  client.onSave = (save) => persist.onSave(save)
  persist.bindPageEvents()

  const crumbPort: CrumbPort = {
    starId: () => selection.id,
    planet: () => ls.planetSel,
    galaxyUid: () => galaxyWatch.sel?.uid,
    galaxyNameOfSelection: () => (galaxyWatch.sel !== null && galaxyWatch.sel.name !== '' ? galaxyWatch.sel.name : null),
    galaxyOfStarUid: (starId) => galaxyWatch.ofStar(starId)?.uid,
    galaxyOfStarName: (starId) => galaxyWatch.ofStar(starId)?.name ?? null,
    bodyTitle: (starId) => naming.bodyTitle(starId),
    moonName: (starId, planetIndex, moonIndex) => systemAround(starId).planets[planetIndex]?.moons[moonIndex]?.name ?? null,
    planetName: () => currentPlanetName(),
    stop: () => currentStop(),
    resetView: () => {
      resetView()
    },
    selectGalaxy: (uid) => {
      selectGalaxyUid(uid)
    },
    dive: () => {
      dive()
    },
    selectStar: (id) => {
      selectStar(id)
    },
    selectPlanet: (starId, planetIndex, name) => {
      selectPlanet(starId, planetIndex, name)
    },
    closeInto: (body) => {
      closeInto(body)
    },
    leaveTo: (to) => {
      leaveTo(to)
    },
  }

  const followKept = (): boolean => selection.following || (galaxyWatch.sel?.following ?? false)

  const moveTo = (starId: number): SelectionMove =>
    selectionMove({
      sameSystem: selection.id !== null && systemIdOfBody(selection.id) === systemIdOfBody(starId),
      following: selection.following,
      followsBody: selection.followsBody,
      closeUp: ls.closeBody !== null || closeTravel !== null,
    })

  const selectStar = (id: number): void => {
    const keepFollow = followKept()
    ls.planetSel = null
    galaxyWatch.drop()
    retarget(selection, id, keepFollow)
  }

  const selectPlanet = (starId: number, planetIndex: number, name: string): void => {
    const keepFollow = followKept()
    galaxyWatch.drop()
    retarget(selection, starId, keepFollow, true)
    ls.planetSel = { index: planetIndex, name, moon: null }
  }

  const selectMoon = (starId: number, planetIndex: number, moonIndex: number): void => {
    const keepFollow = followKept()
    galaxyWatch.drop()
    const planet = systemAround(starId).planets[planetIndex]
    retarget(selection, starId, keepFollow, true)
    ls.planetSel = { index: planetIndex, name: planet.name, moon: moonIndex }
  }

  const selectHit = (frame: PickView, hit: PickHit): void => {
    if (hit.kind === 'planet') {
      if (travelTo({ starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: null })) {
        return
      }
      const p = hostSpecOf(hostSystemId(frame, hit.starIndex), hit.starId).planets[hit.planetIndex]
      selectPlanet(hit.starId, hit.planetIndex, p.name)
      return
    }
    if (hit.kind === 'moon') {
      if (travelTo({ starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: hit.moonIndex })) {
        return
      }
      selectMoon(hit.starId, hit.planetIndex, hit.moonIndex)
      return
    }
    selectStar(frame.id[hit.index])
  }

  const followCentre = new FollowCentre()
  const followOffset: Offset = { dx: 0, dy: 0 }

  const systemIdOfBody = (bodyId: number): number => {
    const frame = client.latest
    const index = frame ? indexOfId(frame.id, frame.count, bodyId) : -1
    return index < 0 || !frame ? bodyId : hostSystemId(frame, index)
  }

  const lightMassOf = (frame: FrameData, index: number): number => lightMassAt(params.seed, frame, index, frame.id[index], frame.mass[index])
  const hostLightOf = (frame: FrameData, index: number): StarLight => habitabilityLight(frame.mass[index], pairAt(params.seed, frame, index, frame.id[index]))
  const worldStateOf = (p: PlanetSpec, frame: FrameData, index: number): PlanetState => planetStateFor(p, hostLightOf(frame, index))
  const siblingStrip = (frame: FrameData, index: number, host: SystemSpec, sysId: number, mask: number, cut: number, current: number): StripSystem => {
    return {
      key: frame.id[index],
      starSeed: starSystemSeed(params.seed, sysId),
      planets: host.planets,
      states: host.planets.map((p) => worldStateOf(p, frame, index)),
      statuses: host.planets.map((p) => {
        const entry = rogueCauses.get(sysId, p.index)
        return lostSlotStatus(lostCause(p, mask, cut), entry?.cause, entry?.rogue ?? false)
      }),
      current,
    }
  }

  const hitAt = (view: BodyView, frame: FrameData, ax: number, ay: number, at: number, time: number, touch = false): PickHit | null =>
    pickWithClose(
      {
        count: frame.count,
        id: frame.id,
        kind: frame.kind,
        x: view.x,
        y: view.y,
        radius: frame.radius,
        flags: frame.flags,
        sysId: frame.sysId,
        sysMask: frame.sysMask,
        sysCut: frame.sysCut,
        selectGas: selectGasOn,
      },
      camera,
      ax,
      ay,
      time,
      params.seed,
      at / 1000,
      touch,
      ls.shownClose,
    )

  const pickDrawn = (ax: number, ay: number, touch: boolean): PickHit | null =>
    intake.drawn === null ? null : pickWithClose(intake.drawn.pick, camera, ax, ay, intake.drawn.systemTime, params.seed, intake.drawn.at / 1000, touch, ls.shownClose)

  const planetAnchor: Point = { x: 0, y: 0 }
  const drawnPlanetPx = (planet: PlanetSpec): number => bodyRadiusPx(planetRadiusPx(planet.radiusEarth), camera.zoom)
  const planetMarker = (
    view: BodyView,
    starIndex: number,
    starId: number,
    planetIndex: number,
    t: number,
    moonIndex: number | null = null,
  ): { marker: BodyMarker; planet: PlanetSpec; name: string } => {
    const host = hostSpecOf(starId, view.id ? view.id[starIndex] : undefined)
    const planet = host.planets[planetIndex]
    const sx = camera.worldToScreenX(view.x[starIndex])
    const sy = camera.worldToScreenY(view.y[starIndex])
    planetAnchorInto(planetAnchor, sx, sy, camera.zoom, planet, t)
    const radiusPx = drawnPlanetPx(planet)
    const moon = moonIndex === null ? undefined : planet.moons[moonIndex]
    if (moon !== undefined && moonIndex !== null) {
      const orbit = moonOrbitsBlendPx(radiusPx, planet, moonBoundPx(host, planetIndex, camera.zoom), camera.zoom, moonOrbitScratch)[moonIndex]
      moonAnchorInto(planetAnchor, planetAnchor.x, planetAnchor.y, orbit, moon, t)
      const moonPx = Math.max(MOON_DOT_PX, moonDrawPx(planetRadiusPx(planet.radiusEarth), moon, planet.radiusEarth, camera.zoom))
      return {
        marker: { x: camera.screenToWorldX(planetAnchor.x), y: camera.screenToWorldY(planetAnchor.y), r: moonPx / camera.zoom, px: moonPx },
        planet,
        name: moon.name,
      }
    }
    return {
      marker: {
        x: camera.screenToWorldX(planetAnchor.x),
        y: camera.screenToWorldY(planetAnchor.y),
        r: radiusPx / camera.zoom,
        px: radiusPx,
      },
      planet,
      name: planet.name,
    }
  }

  const bodyMarker = (view: BodyView, index: number, realTime: number): BodyMarker => {
    const size = Math.max(1, view.radius[index] * camera.zoom)
    const flags = view.flags ? view.flags[index] : 0
    return {
      x: view.x[index],
      y: view.y[index],
      r: view.radius[index],
      px: clampedRadiusPx(view.kind[index], flags, size, realTime),
    }
  }

  const bodyOfSelection = (): CloseBody | null =>
    selection.id === null || ls.planetSel === null ? null : { starId: selection.id, planetIndex: ls.planetSel.index, moonIndex: ls.planetSel.moon }

  const starOfSelection = (): TipBody | null => (selection.id === null || ls.planetSel !== null ? null : { starId: selection.id, planetIndex: null, moonIndex: null })

  const glidingToward = (at: number): boolean => (glide.active && ls.job !== null && ls.job.arrive !== 'return' && ls.job.arrive !== 'place') || at < ls.transferUntil

  const bodyKey = (b: CloseBody): string => (b.moonIndex === null ? `p${b.starId}:${b.planetIndex}` : `m${b.starId}:${b.planetIndex}:${b.moonIndex}`)

  const closeTargetOf = (b: CloseBody): CloseTarget | null => {
    const frame = client.latest
    const at = frame ? indexOfId(frame.id, frame.count, b.starId) : -1
    const planet = systemAround(b.starId).planets[b.planetIndex]
    if (!frame || at < 0 || planet === undefined) {
      return null
    }
    const base = planetRadiusPx(planet.radiusEarth)
    if (b.moonIndex !== null) {
      const moon = planet.moons[b.moonIndex]
      return moon === undefined ? null : { basePx: moonBasePx(base, moon.radiusEarth, planet.radiusEarth), ringOuter: 0 }
    }
    const ring = ringSpecFor(planet, worldStateOf(planet, frame, at).cls)
    return { basePx: base, ringOuter: ring?.outer ?? 0 }
  }

  const closeMaxOf = (b: CloseBody): number => lockedMaxZoom(closeTargetOf(b), artW, artH)

  const familyZoomOf = (b: CloseBody): number => {
    const spec = systemAround(b.starId)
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
    const b = bodyOfSelection()
    camera.maxZoom = b !== null && selection.followsBody ? closeMaxOf(b) : Z0
  }

  const inCloseLock = (): boolean => ls.planetSel !== null && selection.followsBody && camera.zoom > Z0

  const closeShift: Point2 = { x: 0, y: 0 }
  const buildCloseFocus = (frame: FrameData, view: BodyView, systemTime: number): CloseScene | null => {
    if (ls.planetSel === null || selection.id === null) {
      return null
    }
    const starId = selection.id
    const at = indexOfId(frame.id, frame.count, starId)
    if (at < 0) {
      return null
    }
    const placed = focusWorld({ starId, planetIndex: ls.planetSel.index, moonIndex: ls.planetSel.moon }, view, systemTime, closeShift)
    return buildCloseScene(closeRigs, {
      shiftX: placed ? (closeShift.x - camera.x) * camera.zoom : 0,
      shiftY: placed ? (closeShift.y - camera.y) * camera.zoom : 0,
      starId,
      spec: systemAround(starId),
      starSeed: starSystemSeed(params.seed, systemIdOfBody(starId)),
      planetIndex: ls.planetSel.index,
      moonIndex: ls.planetSel.moon ?? -1,
      mass: lightMassOf(frame, at),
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
    if (bodyOfSelection() === null) {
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

  const focusWorld = (
    b: CloseBody,
    view: { count: number; id?: ArrayLike<number>; x: ArrayLike<number>; y: ArrayLike<number> },
    systemTime: number,
    out: Point,
  ): boolean => {
    if (view.id === undefined) {
      return false
    }
    const at = indexOfId(view.id, view.count, b.starId)
    const spec = systemAround(b.starId)
    const planet = spec.planets[b.planetIndex]
    if (at < 0 || planet === undefined) {
      return false
    }
    drawnOffsetInto(followOffset, planet.x, planet.e, planet.omega, planet.m0, planet.period, systemTime)
    out.x = view.x[at] + followOffset.dx
    out.y = view.y[at] + followOffset.dy
    const moonIndex = b.moonIndex
    const moon = moonIndex === null ? undefined : planet.moons[moonIndex]
    if (moon !== undefined && moonIndex !== null) {
      moonAnchorInto(planetAnchor, 0, 0, moonWorldOrbit(spec, b.planetIndex, moonIndex), moon, systemTime)
      out.x += planetAnchor.x
      out.y += planetAnchor.y
    }
    return true
  }

  const startClose = (goal: CloseBody | null, toZoom: number, goalStop: Stop): void => {
    glide.cancel()
    ls.job = null
    closeGlide.cancel()
    ls.closeGoal = goal
    closeGoalStop = goalStop
    if (goal !== null && intake.drawn !== null && focusWorld(goal, intake.drawn.pick, intake.drawn.systemTime, focusAt)) {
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
    const b = bodyOfSelection()
    if (b === null) {
      return
    }
    ls.closeBody = null
    if (to === 'family') {
      startClose(b, familyZoomOf(b), 'family')
    } else {
      startClose(b, camera.systemFrameZoom(systemAround(b.starId)), 'system')
    }
  }

  const sameBody = (a: CloseBody, b: CloseBody): boolean => a.starId === b.starId && a.planetIndex === b.planetIndex && a.moonIndex === b.moonIndex

  const applyBody = (b: CloseBody): void => {
    if (b.moonIndex === null) {
      selectPlanet(b.starId, b.planetIndex, systemAround(b.starId).planets[b.planetIndex].name)
    } else {
      selectMoon(b.starId, b.planetIndex, b.moonIndex)
    }
  }

  /* Deep (family or close) body switches keep their depth: one flight from the body in view to the next, the selection
     swapping at the widest point of the path where both bodies are smallest. */
  const travelTo = (target: CloseBody): boolean => {
    const from = bodyOfSelection()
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
    const b = bodyOfSelection()
    if (b === null || b.moonIndex === null) {
      return
    }
    const parent: CloseBody = { starId: b.starId, planetIndex: b.planetIndex, moonIndex: null }
    if (travelTo(parent)) {
      return
    }
    selectPlanet(parent.starId, parent.planetIndex, systemAround(parent.starId).planets[parent.planetIndex].name)
  }

  const parentMarker = new EdgeMarker(ui, tips, toParent)
  const hudBoxes = new HudBoxes(ui)
  const PARENT_MARK_INSET_PX = 14
  const PARENT_MARK_CLEAR_PAD_PX = 10
  const updateParentMarker = (): void => {
    const b = bodyOfSelection()
    if (intake.drawn === null || b === null || b.moonIndex === null || ls.closeBody === null || closeTravel !== null || closeGlide.active || glide.active) {
      parentMarker.hide()
      return
    }
    const out = { x: 0, y: 0 }
    if (!focusWorld({ starId: b.starId, planetIndex: b.planetIndex, moonIndex: null }, intake.drawn.pick, intake.drawn.systemTime, out)) {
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
    const name = systemAround(b.starId).planets[b.planetIndex].name
    parentMarker.show(free.x, free.y, Math.atan2(hit.dy, hit.dx), name, `Up to ${name}`)
  }

  const zoomBy = (ax: number, ay: number, factor: number): void => {
    userCancel()
    bangFx.cancelDolly()
    const zoomBefore = camera.zoom
    const action = wheelLockAction({ factor, zoom: zoomBefore, hasBody: bodyOfSelection() !== null, followsBody: selection.followsBody })
    if (action === 'enter') {
      enterLock()
    } else if (action === 'blocked') {
      onCloseupBlocked()
    }
    if (ls.planetSel !== null && selection.followsBody) {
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
      ls.closeBody = bodyOfSelection()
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
  const focusKeyOf = (f: Focus): string => (f.kind === 'star' ? `s${f.id}` : f.kind === 'body' ? bodyKey(f.body) : f.kind === 'galaxy' ? `g${f.uid}` : 'place')
  const resolveFocus = (f: Focus, view: { count: number; id?: ArrayLike<number>; x: ArrayLike<number>; y: ArrayLike<number> }, systemTime: number, out: Point2): boolean => {
    if (f.kind === 'body') {
      return focusWorld(f.body, view, systemTime, out)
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
    const frameZoom = camera.systemFrameZoom(systemOfStar(params.seed, systemIdOfBody(starId)))
    if (f.kind === 'body' && f.body.moonIndex !== null) {
      return Math.min(camera.maxZoom, Math.max(frameZoom, zoomToRevealMoons(systemAround(starId), f.body.planetIndex)))
    }
    return frameZoom
  }
  const selectionFocus = (): Focus | null => {
    if (galaxyWatch.sel !== null) {
      return galaxyWatch.selected() === undefined ? null : { kind: 'galaxy', uid: galaxyWatch.sel.uid }
    }
    const body = bodyOfSelection()
    if (body !== null) {
      return { kind: 'body', body }
    }
    return selection.id === null ? null : { kind: 'star', id: selection.id }
  }
  const followedFocus = (): Focus | null => {
    if (galaxyWatch.sel !== null && galaxyWatch.sel.following) {
      return { kind: 'galaxy', uid: galaxyWatch.sel.uid }
    }
    if (!selection.following || selection.id === null) {
      return null
    }
    const body = selection.followsBody ? (ls.closeBody ?? bodyOfSelection()) : null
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
    const planet = systemAround(world.starId).planets[world.planetIndex]
    if (!frame || index < 0 || planet === undefined) {
      return
    }
    const state = worldStateOf(planet, frame, index)
    if (isHabitable(state)) {
      return
    }
    toasts.push([say('noLongerHabitable', planet.name, habitabilityLostNote(state, hostLightOf(frame, index)))])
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
      applyBody(done.swap)
    }
    if (done.arrive === 'close' || done.arrive === 'family') {
      closeTravel = null
      enterLock()
      ls.closeBody = done.arrive === 'close' ? bodyOfSelection() : null
    } else if (galaxyWatch.sel !== null) {
      galaxyWatch.sel.following = true
    } else if (selection.following) {
      selection.setFollowBody(ls.planetSel !== null)
    } else {
      selection.toggleFollow(ls.planetSel !== null)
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
      stopFollowing('flight-cancel')
      return
    }
    ls.followSpanMs = flightMs(panPathLength((Math.hypot(flyGoal.x - camera.x, flyGoal.y - camera.y) * camera.zoom) / viewMinPx()))
    followMemory.set(target.kind === 'galaxy' ? followMemory.key : focusKeyOf(target))
  }

  const flyToSelection = (zoom?: number): void => {
    const to = selectionFocus()
    if (to === null) {
      return
    }
    startFlight({ from: attachedNow(), to, zoom: zoom ?? diveZoomOf(to), arrive: 'follow', swap: null })
  }

  const glideToPlanet = (revealZoom = 0): void => {
    const zoom = camera.stripZoom(selection.id === null ? undefined : systemOfStar(params.seed, systemIdOfBody(selection.id)))
    flyToSelection(Math.min(camera.maxZoom, Math.max(zoom, revealZoom)))
  }

  const dive = (): void => {
    const diveable = galaxyWatch.sel !== null ? galaxyWatch.selected() !== undefined : selectedStarIndex() >= 0
    if (!diveable) {
      return
    }
    if (returnPose === null) {
      rememberReturn()
    }
    flyToSelection()
  }

  const backOut = (): void => {
    stopFollowing('back-out')
    if (returnPose === null) {
      cancelMotion()
      camera.zoomAt(camera.viewW / 2, camera.viewH / 2, 1 / ZOOM_STEP)
      return
    }
    startFlight({ from: attachedNow(), to: { kind: 'place', x: returnPose.x, y: returnPose.y, scale: returnScale }, zoom: returnPose.zoom, arrive: 'return', swap: null })
  }

  const diveIn = (): void => {
    const b = bodyOfSelection()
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
    if (to === null || bodyOfSelection() === null) {
      backOut()
      return
    }
    leaveTo(to)
  }

  const closeButtonPress = (): void => {
    const b = bodyOfSelection()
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
      clearSelection('reset-view')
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
    const here = bodyOfSelection()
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
    selectPlanet(pick.id, pick.bestIndex, systemAround(pick.id).planets[pick.bestIndex].name)
    if (returnPose === null) {
      rememberReturn()
    }
    startFlight({ from, to: { kind: 'body', body: world }, zoom: familyZoomOf(world), arrive: 'family', swap: null })
  }

  const glideToPlace = (x: number, y: number, reason: string, time?: number): void => {
    const from = attachedNow()
    clearSelection(reason)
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
      selectGalaxyUid(subject.uid)
      dive()
      return
    }
    if (target.starId === undefined) {
      return
    }
    const host = target.starId
    if (subject.kind === 'planet' && subject.planetIndex !== undefined) {
      const planet = systemAround(host).planets[subject.planetIndex]
      if (planet !== undefined) {
        selectPlanet(host, subject.planetIndex, planet.name)
        dive()
        return
      }
    }
    selectStar(host)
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
    selectStar(body)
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
          selection.toggleFollow(ls.planetSel !== null)
        }
        break
      case 'deselect':
        switch (escapeStep({ helpOpen: help.isOpen, calendarOpen: calendar.isOpen, logOpen: feed.isOpen, following: selectionSnapshot().following, settingsOpen: settingsPanel.isOpen, uiHidden: settingsPanel.uiHidden, closeUp: currentStop() !== 'system' })) {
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
            stopFollowing('key-escape')
            break
          case 'deselect':
            cancelMotion()
            clearSelection('key-deselect')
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
      stopFollowing('pan')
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
      const hit = pickDrawn(ax, ay, touch)
      if (!frame || intake.drawn === null || hit === null) {
        if (selectionSnapshot().following) {
          if (!followHintShown) {
            followHintShown = true
            toasts.hint(FOLLOW_CLICK_HINT)
          }
          return
        }
        clearSelection('click-empty')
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
      const hit = pickDrawn(ax, ay, touch)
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
      const picked = bodyOfSelection()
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

  const stateOfStar = (rec: NameRecord): string => {
    if (rec.ended !== undefined) {
      return endingLine(rec)
    }
    const frame = client.latest
    const index = frame && rec.body !== null ? indexOfId(frame.id, frame.count, rec.body) : -1
    const kind = frame && index >= 0 ? kindName(frame.kind[index], frame.flags[index]) : ''
    const galaxy = rec.body === null ? undefined : galaxies.galaxyNameOfBody(rec.body)
    return livingLine(kind, galaxy)
  }
  const endingOfSelection = (): string | undefined => (selection.id === null ? undefined : names.endingOf(selection.id))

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
      selectStar,
      clearSelection,
      noteClear,
      selectionSnapshot,
      selectedStarIndex,
      bodyOfSelection,
      starOfSelection,
      endingOfSelection,
      currentPlanetName,
      currentStop,
      inCloseLock,
      syncMaxZoom,
      cancelMotion,
      startFlight,
      startClose,
      arrive,
      applyBody,
      attachedKey,
      bodyKey,
      focusKeyOf,
      focusWorld,
      resolveFocus,
      followedFocus,
      diveZoomOf,
      offScreenAt,
      glidingToward,
      buildCloseFocus,
      updateParentMarker,
      diveHint,
      systemIdOfBody,
      hostSpecOf,
      hostLightOf,
      lightMassOf,
      worldStateOf,
      siblingStrip,
      planetMarker,
      bodyMarker,
      hitAt,
      hoverOf,
      stateOfStar,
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
        planet: () => ls.planetSel,
        selectStar,
        selectPlanet,
        selectMoon,
        selectGalaxy: selectGalaxyUid,
        dropPlanet: () => { ls.planetSel = null },
        followLargestGalaxy: () => {
          const largest = [...galaxies.list].sort((a, b) => b.count - a.count)[0]
          if (largest !== undefined) {
            selectGalaxyUid(largest.uid)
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
      planetAnchor,
      systemAround,
      hostAt,
      worldState: worldStateOf,
      clearLog: () => clearLog,
      shownClose: () => ls.shownClose,
    })
  }
  loop.start()
}

void bootSaves(start).catch(showBootError)
