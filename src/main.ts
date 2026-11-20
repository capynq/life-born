import './ui/style.css'
import { ART_SCALE, COSMIC, SMBH } from './config'
import { Flag, Kind } from './sim/bodies'
import { cardSystem, countRogues, findRogue, hostCut, hostMask, hostSystemId, hostsSystem, lostCause, planetStateFor, visibleSpec, type PlanetState, type StarLight } from './systems'
import { fateScale } from './features/fate'
import { AttachCarry, Camera, FLIGHT_MIN_MS, FollowCentre, FollowMemory, ViewGlide, ZOOM_STEP, flightMs, panPathLength, storedNow, systemViewAlpha, zoomPathLength, type FlyEnv, type Point2, type ViewPose } from './render/camera'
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
  lostBodyExit,
  hidesFocusTip,
  keyTurn,
  type TipBody,
  moonBasePx,
  settledTurn,
  stopOf,
  turnedViewLon,
  wheelLockAction,
  type CloseBody,
  type CloseTarget,
  type Stop,
} from './render/closeup'
import { buildCloseScene, CloseRigs, moonWorldOrbit, type CloseScene } from './render/closeScene'
import { ringSpecFor } from './surface/rings'
import { C } from './render/palette'
import { pickWithClose, type PickHit, type PickView } from './render/pick'
import { snapshotForPick } from './render/pickSnapshot'
import { Presenter } from './render/present'
import { SceneRenderer, clampedRadiusPx, farZoomOf, memberTintOf, starLodAlpha, type BodyMarker, type SceneState } from './render/scene'
import { MOON_DOT_PX, moonAnchorInto, moonBoundPx, moonDrawPx, moonOrbitsBlendPx, moonWorldOrbitsPx, planetAnchorInto, planetRadiusPx, zoomToRevealMoons, type Point } from './render/planets'
import { followStats, type ProbeSample, type ProbeStats } from './render/followProbe'
import { FrameClock } from './render/frameClock'
import { ViewFraming } from './render/framing'
import { ImagedPositions, imagedGalaxies, nearImage } from './render/period'
import type { BodyView } from './render/view'
import { SimClient } from './worker/client'
import type { FrameData, WorkerSave } from './worker/protocol'
import type { FeedRecord } from './worker/feed'
import { Hud } from './ui/hud'
import { cameraReadoutOf, fieldShare, frameReadout, galaxyRow, hudLinesOf, type CameraReadout, type FrameReadout, type GalaxyRow, type HoleFacts } from './ui/devReadouts'
import { attachInput, ignoresKeyAfterBang, startsUniverse } from './ui/input'
import { FloatingPanels, RunPause } from './ui/panels'
import { parseParams, parseThreads, syncSeedUrl, withSeed } from './ui/params'
import { maxHelperCount } from './sim/gravityPool'
import { Breadcrumb, breadcrumbParts, crumbAction, type CrumbLevel, type CrumbSource } from './ui/breadcrumb'
import { CloseHints } from './ui/closeHints'
import { formatReport, formatRows, type BenchMessage, type MeasureRow } from './bench/measure'
import { runProfileLab } from './bench/profileLab'
import { runGravityLab } from './bench/gravityLab'
import { runStellarLab } from './bench/stellarLab'
import { runSystemsLab } from './bench/systemsLab'
import { runPlanetsLab } from './bench/planetsLab'
import { effectsFor, FAST_EFFECT_SPEED, MEMORY_S, type EffectContext } from './render/effects'
import { HabitabilityCache, HabitableHold, NO_HABITABLE_NOW, NO_HABITABLE_WORLDS, ONLY_HABITABLE_WORLD, OverlayPrefs, WorldCycle, habitabilityLight, habitabilityLostNote, isHabitable, summarizeStar, worldKey, type WorldCandidate } from './render/planetOverlay'
import { actionForKey, allowedWhileHelp, closeButtonFor, escapeStep, type Action } from './ui/actions'
import { onMotionChange, reducedMotion } from './ui/motion'
import { SettingsPanel, loadSettings, nebulaeOf, selectGasOf, updateSettings, type SaveControls } from './ui/settings'
import { setTwinkleStill } from './render/stars'
import { cardLines, endedStatusText, galaxyCardLines, galaxyHistory, kindName, moonCardLines, namedHoverText, pairCardLine, planetCardLines, rogueCardLines, runawayNote, swallowedNote, systemSummary, type CardNaming, type GalaxyHistory, type HaloFacts } from './ui/describe'
import { keplerYears } from './ui/timeScale'
import { centralHoleFacts, type CentralHoleFacts } from './galaxies/centralHole'
import { lightMassAt, pairAt } from './systems/pairDisplay'
import { GalaxyTracker, type Galaxy } from './galaxies/tracker'
import { HOLE_CAPPED, haloHintsOf, haloRowsOf, isCentralHoleState, type HaloRow } from './galaxies/haloRows'
import { GalaxyChronicle, chronicleRows, restoredChronicle, type ChronicleWind, type HoleOf } from './galaxies/chronicle'
import { HOLE_STATE } from './features/smbh'
import type { CosmicClock } from './ui/timeScale'
import { CosmicCalendar, pickCalendarEntry } from './ui/calendar'
import type { AvoidRect } from './galaxies/labels'
import { HeartTitles } from './galaxies/heartLatch'
import { HaloPairs } from './galaxies/haloPairs'
import { followHeir } from './galaxies/follow'
import { LiveMeasure, emptyLive, type LiveGalaxy } from './galaxies/measure'
import { layoutGalaxyLabels, type GalaxyLabel } from './galaxies/labels'
import { isStellar, massWeight } from './galaxies/cluster'
import { OUTLINE_REACH } from './galaxies/membership'
import { morphLabel } from './galaxies/morphology'
import { settleStarGalaxy, type GalaxyHold } from './galaxies/starGalaxy'
import { GalaxyLabels } from './ui/galaxyLabels'
import {
  drawnOffsetInto,
  countMoons,
  countPlanets,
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
import { GalaxyFirstToasts, GalaxyToasts, OverlayToasts, PlanetToasts, ToastPolicy, observedToasts, storyMessages } from './ui/toastPolicy'
import { planetLossMessage, say } from './ui/messages'
import { lostSlotStatus, type StripSystem } from './ui/planetStrip'
import { moonKind, planetSeed } from './surface'
import type { SystemSpec } from './systems/types'
import { EventFeed } from './ui/eventFeed'
import { YourStars, endingLine, livingLine, yourStarRows } from './ui/yourStars'
import { findHostStar, resolveSubject, type FeedEntry, type FeedWorld } from './ui/feedPolicy'
import { SystemLabels } from './ui/systemLabels'
import { portraitLightInto, type Vec2 } from './ui/portrait'
import { takeCensus } from './ui/census'
import { Selection, indexOfId, lockFollowBody, retarget } from './ui/selection'
import { SpeedControl, SpeedLag, resumeSpeed, speedFromSearch } from './ui/speed'
import { browserStorage } from './ui/storage'
import { BangFx, SINGULARITY_REACH_ART } from './render/bangFx'
import { darkAgesLine, firstLightLines, firstLightPose, openingLook, type FirstLightMark } from './render/opening'
import { BIG_BANG, COSMOS_BIG_BANG, FIRST_CLOSEUP, FIRST_GALAXY, FIRST_STAR, FIRST_WORLD, TitleCard, type TitleBeat } from './ui/titleCard'
import { Milestones, type FirstKind } from './ui/milestones'
import { NameBook, displayName, type BookChange, type BookContext, type NameRecord, type RenameResult } from './names/book'
import { NamedSystems } from './names/namedSystem'
import { loadSavedNames, saveSavedNames } from './names/store'
import { SAVE_FORMAT, SIM_FINGERPRINT, universeKey, type PageState, type SaveRecord, type SaveSummary, type UniverseOptions } from './save/format'
import { configUniverseDefaults, isLoadable, optionsFromSearch, saveOffer, type BootPlan } from './save/boot'
import { awayNote, emptyTally, tallyRecords, type AwayTally } from './save/away'
import { commitSave, forgetAll, openSaveStore, readIndex, type SaveStore } from './save/db'
import { isReadableRecord, localIndexStorage, rememberResumeFailure, storiesSince, takeResumeFailure } from './save/persist'
import { showWelcome, type WelcomeView } from './ui/welcome'
import { renameStillValid } from './ui/nameEdit'
import { FateDirector, FateEndLatch, fateEndView, fateSearch, fateStatLines, type FateBeat } from './ui/fate'
import { FatePicker, showFateEnd } from './ui/fatePanels'

const FIT_FRACTION = 0.45
const FIRST_LIGHT_IDLE_S = 10
const FIRST_LIGHT_ZOOM_IN = 1.25
const WIND_BUFFER = 256
const AVOID_REFRESH_MS = 500
const SINGULARITY_TIP = 'The Singularity · click to begin'
const FIRST_BEATS: Record<FirstKind, TitleBeat> = { star: FIRST_STAR, galaxy: FIRST_GALAXY, habitable: FIRST_WORLD, closeup: FIRST_CLOSEUP }

type Focus =
  | { kind: 'star'; id: number }
  | { kind: 'body'; body: CloseBody }
  | { kind: 'galaxy'; uid: number }
  | { kind: 'place'; x: number; y: number; scale: number }

interface FlightJob {
  from: Focus | null
  to: Focus
  zoom: number
  arrive: 'follow' | 'close' | 'family' | 'return' | 'place'
  swap: CloseBody | null
}

const OFF_SCREEN_FRACTION = 0.45
const STAR_FLASH_RADIUS = 12
const STAR_FLASH_DURATION = 0.9
const COLLISION_FLASH_RADIUS = 16
const COLLISION_FLASH_DURATION = 1
const COLLISION_SHOCK_RADIUS = 60
const COLLISION_SHOCK_DURATION = 1.6
const COLLISION_NEBULA_RADIUS = 80
const COLLISION_NEBULA_DURATION = MEMORY_S
const FPS_SMOOTHING = 0.1
const SYSTEM_PICK_ALPHA = 0.5
const CLEAR_LOG_MAX = 200
const NAME_HINT_KEY = 'lifeborn.nameHint'
const NAME_HINT_MS = 5000
const NAME_HINT = "Click a star's name to make it yours"
const YOUR_STARS_REFRESH_MS = 500
const MISS_GRACE_MS = 500
const FOLLOW_CLICK_HINT = 'Esc stops following'
const SAVE_INTERVAL_MS = 60000
const PENDING_FEED_CAP = 500
const SAVE_FAILED_HINT = 'Could not save this universe · storage is full or blocked'
const SAVE_FORGOTTEN_HINT = 'Saved universes forgotten'
const RESUME_FAILED_NOTICE = 'That saved universe could not be resumed · it began again from the same seed'

interface SelectionSnapshot {
  star: number | null
  planet: string | null
  following: boolean
  galaxy: number | null
}
const RANDOM_SEED_RANGE = 4294967296
const PLANET_COUNT_INTERVAL_MS = 1000
const PROBE_SETTLE_MS = 500

const moonOrbitScratch: number[] = []
const NO_HOST = { designation: '', planets: [], belts: [] }

const EMPTY_VIEW: BodyView = {
  count: 0,
  kind: new Uint8Array(0),
  x: new Float64Array(0),
  y: new Float64Array(0),
  radius: new Float64Array(0),
}

interface RenderFrame {
  view: BodyView
  epochTime: number
  alpha: number
}

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id)
  if (!element) {
    throw new Error(`Life-Born: element with id "${id}" was not found`)
  }
  return element
}

function requireCanvas(id: string): HTMLCanvasElement {
  const element = document.getElementById(id)
  if (!(element instanceof HTMLCanvasElement)) {
    throw new Error(`Life-Born: canvas element with id "${id}" was not found`)
  }
  return element
}

function runBench(): void {
  requireCanvas('view').style.display = 'none'
  const output = requireElement('bench')
  output.hidden = false
  output.textContent = 'starting benchmark...'
  const rows: MeasureRow[] = []
  const worker = new Worker(new URL('./bench/bench.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<BenchMessage>) => {
    const message = event.data
    if (message.type === 'progress') {
      rows.push(message.row)
      output.textContent = `measuring ${message.done}/${message.total}\n\n${formatRows(rows)}`
      return
    }
    worker.terminate()
    output.textContent = formatReport(message.rows)
    document.title = 'bench-done'
  }
  worker.onerror = (event: ErrorEvent) => {
    output.textContent = `benchmark failed: ${event.message}`
  }
}

interface StartEnv {
  store: SaveStore | null
  notice: string | null
}

function randomSeed(): number {
  return (Math.random() * RANDOM_SEED_RANGE) >>> 0
}

function start(plan: BootPlan, env: StartEnv): void {
  const seed = plan.kind === 'resume' ? plan.record.seed : plan.seed
  const options: UniverseOptions = plan.kind === 'resume' ? plan.record.options : plan.options
  const params = { ...parseParams(location.search, () => seed), seed }
  syncSeedUrl(seed)
  if (params.lab === 'bench') {
    runBench()
    return
  }
  if (params.lab === 'profile') {
    runProfileLab()
    return
  }
  if (params.lab === 'gravity') {
    runGravityLab()
    return
  }
  if (params.lab === 'stellar') {
    runStellarLab()
    return
  }
  if (params.lab === 'systems') {
    runSystemsLab()
    return
  }
  if (params.lab === 'planets') {
    runPlanetsLab()
    return
  }
  const storage = browserStorage()
  const world = { scale: options.scale, voidContrast: options.voidContrast }
  let autosaveOn = loadSettings(storage).autosave !== false
  let away: AwayTally = plan.kind === 'resume' ? plan.record.page.away : emptyTally(0)
  let lastSeen: PageState['lastSeen'] = plan.kind === 'resume' ? plan.record.page.lastSeen : { steps: 0, simTime: 0, wallMs: 0 }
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
    autosaveMs: autosaveOn ? SAVE_INTERVAL_MS : 0,
  })
  client.onResumeFailed = (reason) => {
    console.warn(`Life-Born: could not resume the saved universe (${reason}); beginning it again`)
    rememberResumeFailure({ seed, options })
    location.reload()
  }
  const clock = new FrameClock()
  client.onFrame = (frame) => {
    clock.push(frame)
  }

  const speed = new SpeedControl(speedFromSearch(location.search))
  const lag = new SpeedLag()
  let showDarkMatter = false
  const syncSpeed = (): void => {
    client.setSpeed(speed.speed)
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
  const reloadWith = (search: string): void => {
    location.replace(`${location.pathname}${search}${location.hash}`)
  }
  const fate = options.fate
  const fatePicker = cosmos
    ? new FatePicker(ui, fate, tips, (chosen) => {
        reloadWith(fateSearch(location.search, chosen))
      })
    : null
  const fateDirector = new FateDirector(fate)
  const fateEnd = new FateEndLatch()
  const card = new InfoCard(ui, {
    onRenameStart: () => {
      renameBody = selection.id
    },
    checkName: (text) => {
      const rec = selection.id === null ? undefined : names.recordOfBody(selection.id)
      return names.validate(text, rec === undefined ? -1 : rec.key)
    },
    onRename: (text) => renameSelected(text),
    onRelease: () => {
      renameSelected('')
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
      if (!frame || starId === null || planetSel === null) {
        return
      }
      const at = indexOfId(frame.id, frame.count, starId)
      if (at < 0 || !hostsSystem(frame.kind[at], frame.sysId[at])) {
        return
      }
      const host = hostAt(frame, at)
      const planet = host.planets[planetSel.index]
      if (planet === undefined || planet.moons[index] === undefined) {
        return
      }
      if (travelTo({ starId, planetIndex: planetSel.index, moonIndex: index })) {
        return
      }
      const move = moveTo(starId)
      const framing = camera.framesSystem(systemOfStar(params.seed, systemIdOfBody(starId)))
      const revealSpec = systemOfStar(params.seed, starId)
      const revealPlanet = planetSel.index
      const revealZoom = zoomToRevealMoons(revealSpec, revealPlanet)
      selectMoon(starId, revealPlanet, index)
      if (moonMove(move, framing, camera.zoom, revealZoom) === 'glide') {
        glideToPlanet(revealZoom)
      }
    },
    onBackToPlanet: () => {
      if (selection.id === null || planetSel === null) {
        return
      }
      selectPlanet(selection.id, planetSel.index, planetSel.name)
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
      setClouds(!cloudsOn)
    },
    onBack: () => {
      if (selection.id !== null) {
        if (job !== null) {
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
    onCrumb(level)
  })
  const titleCard = new TitleCard(ui)
  const bangFx = new BangFx(reducedMotion())
  bangFx.setCosmos(cosmos)
  const toastDisplay = new Toasts(ui)
  const toasts = observedToasts(
    toastDisplay,
    (message) => {
      feed.pushToast(message)
    },
    () => feed.isOpen || quietOn,
    () => speed.speed,
  )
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

  const namesKey = `lifeborn.names.${universeKey(seed, options)}`
  const nameStore = {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  }
  const names = new NameBook(seed, loadSavedNames(nameStore, namesKey))
  if (plan.kind === 'resume') {
    names.importState(plan.record.page.names)
  }
  const namedSystems = new NamedSystems(params.seed)
  const saveNames = (): void => {
    saveSavedNames(nameStore, namesKey, names.savedNames())
  }
  const onboarding = new Onboarding(storage)
  const milestones = new Milestones((kind) => {
    const messages = firstLightLines(kind, cosmos)
    if (messages.length > 0) {
      toasts.push(messages, flyToFirstLightMark)
    } else {
      titleCard.request(FIRST_BEATS[kind], performance.now())
    }
  })
  const selection = new Selection()
  const toastPolicy = new ToastPolicy(cosmos)
  const planetToasts = new PlanetToasts(storage)
  const overlayPrefs = new OverlayPrefs(storage)
  const overlayToasts = new OverlayToasts(storage)
  const habitability = new HabitabilityCache(
    (_id, mass, sysId, mask, cut, pair) => summarizeStar(params.seed, sysId, mass, mask, cut, pair),
    (frame, index) => pairAt(params.seed, frame, index, frame.id[index]),
  )
  const worldCandidates: WorldCandidate[] = []
  const nextHold = new HabitableHold()
  const worldCycle = new WorldCycle()
  const systemLabels = new SystemLabels(ui)
  const galaxies = new GalaxyTracker(params.seed)
  const galaxyMeasure = new LiveMeasure(params.seed)
  const galaxyToasts = new GalaxyToasts(storage)
  const galaxyLabels = new GalaxyLabels(ui, (uid) => {
    selectGalaxyUid(uid)
  })
  const galaxyLive = emptyLive()
  const galaxyLabelList: GalaxyLabel[] = []
  let renderedBodies: BodyView = EMPTY_VIEW
  const massOfBody = (id: number): number | undefined => {
    const frame = client.latest
    const index = frame ? indexOfId(frame.id, frame.count, id) : -1
    return frame && index >= 0 ? frame.mass[index] : undefined
  }
  const holeStateOf = (id: number): number | undefined => {
    const frame = client.latest
    const index = frame ? indexOfId(frame.id, frame.count, id) : -1
    return frame && index >= 0 ? frame.holeState[index] : undefined
  }
  const blackHoleMassOf = (id: number): number | undefined => {
    const frame = client.latest
    const index = frame ? indexOfId(frame.id, frame.count, id) : -1
    return frame && index >= 0 && frame.kind[index] === Kind.BlackHole ? frame.mass[index] : undefined
  }
  const fullRule = options.bhRule
  const haloRowOf = (galaxyUid: number): HaloRow | undefined => {
    const haloUid = galaxies.coveringHalo(galaxyUid)
    return haloUid === undefined || !client.latest ? undefined : haloRowsOf(client.latest.halos).find((r) => r.uid === haloUid)
  }
  const haloFactsOf = (galaxyUid: number): HaloFacts | undefined => {
    const row = haloRowOf(galaxyUid)
    return row === undefined ? undefined : { mass: row.mass, stellarMass: row.stellarMass }
  }
  const holeFactsOf = (galaxy: Galaxy, live: LiveGalaxy): CentralHoleFacts | undefined => {
    const frame = client.latest
    if (!frame) {
      return undefined
    }
    const row = haloRowOf(galaxy.uid)
    if (row !== undefined) {
      const mass = row.centralHoleId < 0 ? undefined : blackHoleMassOf(row.centralHoleId)
      const full = row.centralHoleId >= 0 && holeStateOf(row.centralHoleId) === HOLE_CAPPED
      return mass === undefined ? undefined : { mass, stellarMass: row.stellarMass, full: full ? fullRule : false }
    }
    return centralHoleFacts(frame, galaxy, live.nonHoleMass, fullRule)
  }
  const haloPairs = new HaloPairs()
  let chronicle = new GalaxyChronicle()
  let chronicleRev = 0
  const galaxyFirsts = new GalaxyFirstToasts(storage)
  let quasarWinds: ChronicleWind[] = []
  const holeOfCovering = (uid: number, rows: readonly HaloRow[]): HoleOf | undefined => {
    const haloUid = galaxies.coveringHalo(uid)
    const row = haloUid === undefined ? undefined : rows.find((r) => r.uid === haloUid)
    if (row === undefined || row.centralHoleId < 0) {
      return undefined
    }
    return { hole: row.centralHoleId, state: holeStateOf(row.centralHoleId) ?? HOLE_STATE.none }
  }
  let historyKey: { uid: number; rev: number; epoch: number; value: GalaxyHistory | undefined } | null = null
  const historyOf = (uid: number, clock: CosmicClock): GalaxyHistory | undefined => {
    if (historyKey !== null && historyKey.uid === uid && historyKey.rev === chronicleRev && historyKey.epoch === clock.epochTime) {
      return historyKey.value
    }
    const view = chronicle.view(uid)
    const value = view === undefined ? undefined : galaxyHistory(view, clock)
    historyKey = { uid, rev: chronicleRev, epoch: clock.epochTime, value }
    return value
  }
  const clockOf = (frame: { time: number; epochTime: number } | null): CosmicClock => (frame === null ? { time: 0, epochTime: 0 } : { time: frame.time, epochTime: frame.epochTime })
  let avoidRects: AvoidRect[] = []
  let avoidAt = Number.NEGATIVE_INFINITY
  const galaxyAvoid = (at: number): AvoidRect[] => {
    if (at - avoidAt < AVOID_REFRESH_MS) {
      return avoidRects
    }
    avoidAt = at
    const panel = ui.querySelector<HTMLElement>('.hud')
    avoidRects = panel === null || panel.hidden ? [] : [{ x: panel.offsetLeft, y: panel.offsetTop, w: panel.offsetWidth, h: panel.offsetHeight }]
    return avoidRects
  }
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
  const feed = new EventFeed(ui, storage, feedWorld, (entry) => {
    focusFeedEntry(entry)
  })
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
  let galaxySel: { uid: number; name: string; members: ReadonlySet<number>; following: boolean } | null = null
  let galaxyNow: LiveGalaxy | null = null
  let planetSel: { index: number; name: string; moon: number | null } | null = null
  let renameBody: number | null = null
  let bangAt: number | null = null
  const pendingStoryToasts: BookChange[] = []
  const showStories = (changes: readonly BookChange[], rows: boolean): void => {
    if (rows) {
      for (const change of changes) {
        feed.pushStory(change, names.record(change.key)?.body ?? null)
      }
    }
    if (changes.length > 0) {
      toasts.push(storyMessages(changes))
    }
  }
  const renameSelected = (text: string): RenameResult => {
    const id = selection.id
    if (id === null) {
      return { ok: false, reason: 'noBody' }
    }
    const frame = client.latest
    const wasAdopted = names.recordOfBody(id)?.adoptedAt !== undefined
    const result = names.rename(id, text, frame ? frame.time : 0)
    if (result.ok) {
      saveNames()
      if (!result.restored) {
        showStories(result.changes, true)
      } else if (wasAdopted && !quietOn) {
        toasts.hint(`${result.record.auto} is no longer one of your stars`)
      }
    }
    return result
  }
  const portraitOffset: Offset = { dx: 0, dy: 0 }
  const portraitLight: Vec2 = { x: 0, y: 0 }
  let planetCount = 0
  let moonCount = 0
  let rogueCount = 0
  const rogueCauses = new RogueCauses()
  if (plan.kind === 'resume') {
    onboarding.skip()
    const page = plan.record.page
    if (page.galaxies !== undefined) {
      galaxies.importState(page.galaxies)
    }
    chronicle = restoredChronicle(page.chronicle)
    chronicleRev++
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
  let nextPlanetCountMs = 0
  let probe: { wanted: number; mode: 'star' | 'planet' | 'galaxy'; from: number; samples: ProbeSample[]; resolve: (s: ProbeStats) => void } | null = null

  let artW = 1
  let artH = 1
  let fitted = false
  let pointer: { x: number; y: number } | null = null
  let drawn: { pick: PickView; at: number; systemTime: number } | null = null
  let shownClose: CloseScene | null = null
  let closeBody: CloseBody | null = null
  let closeGoal: CloseBody | null = null
  let closeGoalStop: Stop = 'system'
  let closeTurn = 0
  let cloudsOn = loadSettings(storage).clouds
  const closeFixed = { x: 0, y: 0 }
  const focusAt = { x: 0, y: 0 }
  const closeGlide = new CloseGlide()
  let closeTravel: { to: CloseBody; close: boolean } | null = null
  const closeRigs = new CloseRigs()
  let lockWas = false
  const followMemory = new FollowMemory()
  let transferUntil = 0
  let focusScreen: { x: number; y: number } | null = null
  let firstLight: FirstLightMark | null = null
let lastTouchAt = -Infinity
let lastCameraSig = ''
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
  const setClouds = (on: boolean): void => {
    cloudsOn = on
    updateSettings(storage, { clouds: on })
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
  let galaxyMissingSince: number | null = null
  let galaxyRewinds = 0
  let planetMissingSince: number | null = null
  let followHintShown = false
  const now = (): number => performance.now()
  const fitZoom = (): number => (Math.min(artW, artH) * FIT_FRACTION) / (COSMIC.radius * world.scale)
  const framing = new ViewFraming(camera, () => galaxies.list, fitZoom, plan.kind === 'resume' ? plan.record.page.view.selectedBody !== null : null)
  const singularityDistance = (ax: number, ay: number): number =>
    Math.hypot(ax - camera.worldToScreenX(0), ay - camera.worldToScreenY(0))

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
  let job: FlightJob | null = null
  let attached: Focus | null = null
  let followSpanMs = FLIGHT_MIN_MS
  const cancelMotion = (): void => {
    framing.release()
    closeTravel = null
    job = null
    glide.cancel()
    closeGlide.cancel()
  }
  onMotionChange((reduced) => {
    ui.classList.toggle('reduce-motion', reduced)
    bangFx.setReducedMotion(reduced)
    glide.setInstant(reduced)
    closeGlide.setInstant(reduced)
    setTwinkleStill(reduced)
  })
  const saveStore = env.store
  let lastSavedAt: number | null = null
  let saveFailedShown = false
  const saveStatus = (): string => {
    if (saveStore === null) {
      return 'unavailable in this browser'
    }
    if (!autosaveOn) {
      return 'off'
    }
    if (lastSavedAt === null) {
      return 'on · not saved yet'
    }
    return `on · saved ${Math.max(0, Math.round((Date.now() - lastSavedAt) / 1000))} s ago`
  }
  const setAutosave = (on: boolean): void => {
    autosaveOn = on
    updateSettings(storage, { autosave: on })
    client.setAutosave(on ? SAVE_INTERVAL_MS : 0)
  }
  const forgetSaves = (): void => {
    if (saveStore === null) {
      return
    }
    forgetAll(saveStore, localIndexStorage()).then(
      () => {
        lastSavedAt = null
        toasts.hint(SAVE_FORGOTTEN_HINT)
      },
      () => {
        toasts.hint(SAVE_FAILED_HINT)
      },
    )
  }
  const saveControls: SaveControls = {
    autosave: { get: () => autosaveOn, set: setAutosave },
    status: saveStatus,
    forget: forgetSaves,
  }
  const settingsPanel = new SettingsPanel(
    ui,
    storage,
    { get: () => hud.stats, set: (on) => hud.setStats(on) },
    () => ui.querySelector<HTMLElement>('[data-action="settings"]'),
    { get: () => quietOn, set: setQuiet },
    tips,
    saveControls,
  )
  settingsPanel.onChange = (settings) => {
    scene.cloudLevel = nebulaeOf(settings)
    selectGasOn = selectGasOf(settings)
  }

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
    planet: planetSel?.name ?? null,
    following: selection.following || (galaxySel?.following ?? false),
    galaxy: galaxySel?.uid ?? null,
  })
  const noteClear = (reason: string, before: SelectionSnapshot = selectionSnapshot()): void => {
    clearLog.push({ reason, at: Math.round(now()), star: before.star, planet: before.planet, following: before.following, galaxy: before.galaxy })
    if (clearLog.length > CLEAR_LOG_MAX) {
      clearLog.shift()
    }
  }

  const clearSelection = (reason: string, before?: SelectionSnapshot): void => {
    noteClear(reason, before)
    planetSel = null
    galaxySel = null
    selection.clear()
  }

  const stopFollowing = (reason: string): void => {
    if (selectionSnapshot().following) {
      noteClear(reason)
    }
    selection.stopFollowing()
    if (galaxySel !== null) {
      galaxySel.following = false
    }
  }

  const selectedGalaxy = (): Galaxy | undefined => (galaxySel === null ? undefined : galaxies.find(galaxySel.uid))

  const galaxyFitZoom = (radius: number): number =>
    Math.min(camera.maxZoom, Math.max(camera.minZoom, (Math.min(artW, artH) * FIT_FRACTION) / Math.max(radius, 1)))

  const selectGalaxyUid = (uid: number): void => {
    if (selection.id !== null) {
      noteClear('select-galaxy')
    }
    planetSel = null
    selection.clear()
    const picked = galaxies.find(uid)
    galaxySel = { uid, name: picked?.name ?? '', members: picked?.members ?? new Set<number>(), following: false }
    milestones.markDone('galaxy')
  }

  let starGalaxy: { starId: number; hold: GalaxyHold | null } | null = null
  const galaxyOfStar = (starId: number): GalaxyHold | null => {
    const held = starGalaxy !== null && starGalaxy.starId === starId ? starGalaxy.hold : null
    const hold = settleStarGalaxy(
      galaxies.list.filter((galaxy) => galaxy.members.has(starId)),
      held,
      now(),
    )
    starGalaxy = { starId, hold }
    return hold
  }

  const baseNameOfSys = (sysId: number, bodyId?: number): string => {
    const body = bodyId ?? (client.latest ? findHostStar(client.latest, sysId) : undefined)
    return (body === undefined ? undefined : names.baseOfBody(body)) ?? systemOfStar(params.seed, sysId).designation
  }
  const hostSpecOf = (sysId: number, bodyId?: number): SystemSpec => namedSystems.of(sysId, baseNameOfSys(sysId, bodyId))
  const systemAround = (starId: number): SystemSpec => hostSpecOf(systemIdOfBody(starId), starId)
  const hostAt = (frame: FrameData, index: number): SystemSpec => hostSpecOf(hostSystemId(frame, index), frame.id[index])

  const heartTitles = new HeartTitles()
  const heartTitleOf = (holeId: number): string | null => {
    const galaxy = galaxies.list.find((g) => g.members.has(holeId))
    if (galaxy === undefined || galaxy.name === '') {
      return null
    }
    const row = haloRowOf(galaxy.uid)
    const central = (row !== undefined && row.centralHoleId === holeId) || isCentralHoleState(holeStateOf(holeId))
    const census = client.latest ? Math.floor(client.latest.time * SMBH.censusHz) : Number.NaN
    return heartTitles.observe(holeId, central, census) ? `Heart of ${galaxy.name}` : null
  }

  const bodyTitle = (starId: number): string => {
    const named = names.nameOfBody(starId)
    if (named !== undefined) {
      return named
    }
    const designation = systemOfStar(params.seed, systemIdOfBody(starId)).designation
    const frame = client.latest
    const index = frame ? indexOfId(frame.id, frame.count, starId) : -1
    if (!frame || index < 0) {
      return designation
    }
    return frame.kind[index] === Kind.Star ? designation : kindName(frame.kind[index], frame.flags[index])
  }

  const currentPlanetName = (): string => {
    if (planetSel === null || selection.id === null) {
      return ''
    }
    return systemAround(selection.id).planets[planetSel.index]?.name ?? planetSel.name
  }

  const namingOf = (bodyId: number, kind: number, fallback: string): CardNaming | undefined => {
    const rec = names.recordOfBody(bodyId)
    if (rec === undefined) {
      return kind === Kind.Star ? { name: fallback, tag: '', generated: fallback, editable: false } : undefined
    }
    return {
      name: displayName(rec),
      tag: systemOfStar(params.seed, rec.origin).designation,
      generated: rec.auto,
      editable: true,
      adopted: rec.adoptedAt !== undefined,
    }
  }

  const notesOf = (bodyId: number): string[] => {
    const rec = names.recordOfBody(bodyId)
    if (rec === undefined) {
      return []
    }
    return [swallowedNote(rec.swallowed, rec.swallowedCount), runawayNote(rec.runawayFrom)].filter((note): note is string => note !== undefined)
  }

  const hoverOf = (frame: FrameData, index: number): string => {
    const base = hoverTextOf(frame.kind[index], frame.mass[index], frame.flags[index])
    const rec = names.recordOfBody(frame.id[index])
    if (rec === undefined) {
      return base
    }
    return namedHoverText({ name: displayName(rec), tag: systemOfStar(params.seed, rec.origin).designation }, base)
  }

  const crumbSource = (): CrumbSource => {
    const starId = selection.id
    if (starId === null) {
      return { galaxy: galaxySel !== null && galaxySel.name !== '' ? galaxySel.name : null, star: null, planet: null, moon: null }
    }
    const moon =
      planetSel !== null && planetSel.moon !== null
        ? systemAround(starId).planets[planetSel.index]?.moons[planetSel.moon]?.name ?? null
        : null
    return {
      galaxy: galaxyOfStar(starId)?.name ?? null,
      star: bodyTitle(starId),
      planet: planetSel === null ? null : currentPlanetName(),
      moon,
    }
  }

  const bookContext: BookContext = {
    galaxyNameOfBody: (id) => galaxies.galaxyNameOfBody(id),
    heartTitleOf,
    hostOfSystem: (sysId) => (client.latest ? findHostStar(client.latest, sysId) : undefined),
    massOf: (id) => massOfBody(id),
  }
  client.onFeed = (records: readonly FeedRecord[]) => {
    if (document.hidden) {
      tallyRecords(away, records)
    }
    pendingStoryToasts.push(...names.apply(records, bookContext))
  }
  scene.nameSystem = (sysId, starId) => hostSpecOf(sysId, starId)

  const buildRecord = (save: WorkerSave, frame: FrameData): SaveRecord => {
    let liveStars = 0
    let habitableStars = 0
    for (let i = 0; i < frame.count; i++) {
      if (frame.kind[i] === Kind.Star) {
        liveStars++
        if ((habitability.get(frame.id[i])?.habitable ?? 0) > 0) {
          habitableStars++
        }
      }
    }
    const summary: SaveSummary = {
      simTime: save.time,
      epochTime: save.epochTime,
      stars: liveStars,
      galaxies: galaxies.list.length,
      habitable: habitableStars,
      yourStars: names.adopted().filter((rec) => rec.ended === undefined).length,
      heading: `Seed ${seed}`,
    }
    const page: PageState = {
      names: names.exportState(),
      feed: feed.log.exportState(),
      pendingFeed: client.peekFeed().slice(-PENDING_FEED_CAP) as FeedRecord[],
      galaxies: galaxies.exportState(),
      chronicle: chronicle.toJSON(),
      milestones: milestones.exportState(),
      toasts: toastPolicy.exportState(),
      rogueCauses: rogueCauses.exportState(),
      away,
      lastSeen,
      view: { x: camera.x, y: camera.y, zoom: camera.zoom, speed: speed.speed, selectedBody: selection.id, following: selection.following },
    }
    return {
      key: universeKey(seed, options),
      seed,
      options,
      savedAt: Date.now(),
      steps: save.steps,
      format: SAVE_FORMAT,
      fingerprint: SIM_FINGERPRINT,
      summary,
      snapshot: save.snapshot,
      host: save.host,
      page,
    }
  }
  client.onSave = (save) => {
    const frame = client.latest
    if (!autosaveOn || saveStore === null || frame === null) {
      return
    }
    showStories(names.observeFrame(frame, now(), bookContext), true)
    commitSave(saveStore, localIndexStorage(), buildRecord(save, frame)).then(
      () => {
        lastSavedAt = Date.now()
        hud.flashSaved()
      },
      () => {
        if (!saveFailedShown) {
          saveFailedShown = true
          toasts.hint(SAVE_FAILED_HINT)
        }
      },
    )
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && autosaveOn) {
      client.requestSave()
    }
  })
  window.addEventListener('pagehide', () => {
    if (autosaveOn) {
      client.requestSave()
    }
  })

  const onCrumb = (level: CrumbLevel): void => {
    if (level === 'universe') {
      resetView()
      return
    }
    if (level === 'galaxy') {
      const uid = galaxySel?.uid ?? (selection.id === null ? undefined : galaxyOfStar(selection.id)?.uid)
      if (uid !== undefined) {
        selectGalaxyUid(uid)
        dive()
      }
      return
    }
    const starId = selection.id
    if (starId === null) {
      return
    }
    const stop = currentStop()
    const action = crumbAction(level, { inClose: stop === 'close', fromMoon: planetSel !== null && planetSel.moon !== null && stop === 'close' })
    if (action === 'toSystem') {
      leaveTo('system')
    } else if (action === 'toPlanetClose' && planetSel !== null) {
      const planetIndex = planetSel.index
      selectPlanet(starId, planetIndex, planetSel.name)
      closeInto({ starId, planetIndex, moonIndex: null })
    } else if (level === 'star') {
      selectStar(starId)
      dive()
    } else if (level === 'planet' && planetSel !== null) {
      selectPlanet(starId, planetSel.index, planetSel.name)
    }
  }

  const followKept = (): boolean => selection.following || (galaxySel?.following ?? false)

  const moveTo = (starId: number): SelectionMove =>
    selectionMove({
      sameSystem: selection.id !== null && systemIdOfBody(selection.id) === systemIdOfBody(starId),
      following: selection.following,
      followsBody: selection.followsBody,
      closeUp: closeBody !== null || closeTravel !== null,
    })

  const selectStar = (id: number): void => {
    const keepFollow = followKept()
    planetSel = null
    galaxySel = null
    retarget(selection, id, keepFollow)
  }

  const selectPlanet = (starId: number, planetIndex: number, name: string): void => {
    const keepFollow = followKept()
    galaxySel = null
    retarget(selection, starId, keepFollow, true)
    planetSel = { index: planetIndex, name, moon: null }
  }

  const selectMoon = (starId: number, planetIndex: number, moonIndex: number): void => {
    const keepFollow = followKept()
    galaxySel = null
    const planet = systemAround(starId).planets[planetIndex]
    retarget(selection, starId, keepFollow, true)
    planetSel = { index: planetIndex, name: planet.name, moon: moonIndex }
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

  const viewOf = (frame: FrameData, xs: ArrayLike<number>, ys: ArrayLike<number>): BodyView => ({
    count: frame.count,
    kind: frame.kind,
    x: xs,
    y: ys,
    radius: frame.radius,
    mass: frame.mass,
    id: frame.id,
    flags: frame.flags,
    life: frame.life,
    sysId: frame.sysId,
    sysMask: frame.sysMask,
    sysCut: frame.sysCut,
    pairStage: frame.pairStage,
    pairMassA: frame.pairMassA,
    pairMassB: frame.pairMassB,
    pairSep: frame.pairSep,
  })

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

  const viewImages = new ImagedPositions()
  const renderFrame = (frame: FrameData, at: number): RenderFrame => {
    const sample = clock.sample(at)
    const live = sample !== null && sample.count === frame.count
    const xs = sample !== null && live ? sample.x : frame.x
    const ys = sample !== null && live ? sample.y : frame.y
    const epochTime = sample !== null && live ? sample.epochTime : frame.epochTime
    const alpha = sample !== null && live ? sample.alpha : 1
    if (frame.period > 0) {
      viewImages.take(frame.count, xs, ys, camera.x, camera.y, frame.period)
      return { view: viewOf(frame, viewImages.x, viewImages.y), epochTime, alpha }
    }
    return { view: viewOf(frame, xs, ys), epochTime, alpha }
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
      shownClose,
    )

  const pickDrawn = (ax: number, ay: number, touch: boolean): PickHit | null =>
    drawn === null ? null : pickWithClose(drawn.pick, camera, ax, ay, drawn.systemTime, params.seed, drawn.at / 1000, touch, shownClose)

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
    selection.id === null || planetSel === null ? null : { starId: selection.id, planetIndex: planetSel.index, moonIndex: planetSel.moon }

  const starOfSelection = (): TipBody | null => (selection.id === null || planetSel !== null ? null : { starId: selection.id, planetIndex: null, moonIndex: null })

  const glidingToward = (at: number): boolean => (glide.active && job !== null && job.arrive !== 'return' && job.arrive !== 'place') || at < transferUntil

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

  const inCloseLock = (): boolean => planetSel !== null && selection.followsBody && camera.zoom > Z0

  const closeShift: Point2 = { x: 0, y: 0 }
  const buildCloseFocus = (frame: FrameData, view: BodyView, systemTime: number): CloseScene | null => {
    if (planetSel === null || selection.id === null) {
      return null
    }
    const starId = selection.id
    const at = indexOfId(frame.id, frame.count, starId)
    if (at < 0) {
      return null
    }
    const placed = focusWorld({ starId, planetIndex: planetSel.index, moonIndex: planetSel.moon }, view, systemTime, closeShift)
    return buildCloseScene(closeRigs, {
      shiftX: placed ? (closeShift.x - camera.x) * camera.zoom : 0,
      shiftY: placed ? (closeShift.y - camera.y) * camera.zoom : 0,
      starId,
      spec: systemAround(starId),
      starSeed: starSystemSeed(params.seed, systemIdOfBody(starId)),
      planetIndex: planetSel.index,
      moonIndex: planetSel.moon ?? -1,
      mass: lightMassOf(frame, at),
      zoom: camera.zoom,
      time: systemTime,
      viewW: camera.viewW,
      viewH: camera.viewH,
      viewLon: closeTurn,
      clouds: cloudsOn,
      pair: pairAt(params.seed, frame, at, starId),
    })
  }

  const currentStop = (): Stop => (closeGlide.active ? closeGoalStop : stopOf(inCloseLock(), closeBody !== null))

  const enterLock = (): void => {
    if (bodyOfSelection() === null) {
      return
    }
    lockFollowBody(selection)
    syncMaxZoom()
  }

  const dropLock = (): void => {
    selection.setFollowBody(false)
    closeBody = null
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
    job = null
    closeGlide.cancel()
    closeGoal = goal
    closeGoalStop = goalStop
    if (goal !== null && drawn !== null && focusWorld(goal, drawn.pick, drawn.systemTime, focusAt)) {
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
    closeBody = b
    startClose(b, closeMaxOf(b), 'close')
  }

  const leaveTo = (to: 'family' | 'system'): void => {
    closeTravel = null
    const b = bodyOfSelection()
    if (b === null) {
      return
    }
    closeBody = null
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
    if (from === null || (closeBody === null && closeTravel === null && !inCloseLock())) {
      return false
    }
    if (closeTravel === null && sameBody(from, target)) {
      return false
    }
    const toClose = closeTravel !== null ? closeTravel.close : closeBody !== null
    closeTravel = { to: target, close: toClose }
    closeBody = null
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
    if (drawn === null || b === null || b.moonIndex === null || closeBody === null || closeTravel !== null || closeGlide.active || glide.active) {
      parentMarker.hide()
      return
    }
    const out = { x: 0, y: 0 }
    if (!focusWorld({ starId: b.starId, planetIndex: b.planetIndex, moonIndex: null }, drawn.pick, drawn.systemTime, out)) {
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
    if (planetSel !== null && selection.followsBody) {
      camera.zoomAt(camera.viewW / 2, camera.viewH / 2, factor)
    } else {
      camera.zoomAt(ax, ay, factor)
    }
    if (dropsLock(zoomBefore, camera.zoom, selection.followsBody)) {
      dropLock()
    }
    const pinned = closeBody
    if (pinned !== null && camera.zoom < familyZoomOf(pinned)) {
      closeBody = null
    } else if (pinned === null && inCloseLock() && camera.zoom >= camera.maxZoom * (1 - 1e-9)) {
      closeBody = bodyOfSelection()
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
    if (galaxySel !== null) {
      return selectedGalaxy() === undefined ? null : { kind: 'galaxy', uid: galaxySel.uid }
    }
    const body = bodyOfSelection()
    if (body !== null) {
      return { kind: 'body', body }
    }
    return selection.id === null ? null : { kind: 'star', id: selection.id }
  }
  const followedFocus = (): Focus | null => {
    if (galaxySel !== null && galaxySel.following) {
      return { kind: 'galaxy', uid: galaxySel.uid }
    }
    if (!selection.following || selection.id === null) {
      return null
    }
    const body = selection.followsBody ? (closeBody ?? bodyOfSelection()) : null
    return body !== null ? { kind: 'body', body } : { kind: 'star', id: selection.id }
  }
  const attachedNow = (): Focus | null => (job !== null ? (glide.pastWidest ? job.to : job.from) : attached)
  const flyGoal: Point2 = { x: 0, y: 0 }
  const flyAnchor: Point2 = { x: 0, y: 0 }
  const attachCarry = new AttachCarry()
  const carryAt: Point2 = { x: 0, y: 0 }
  const attachedKey = (): string => (attached === null ? '' : focusKeyOf(attached))

  /* Every camera jump is one flight: the start view rides the body it was on, the goal is re-resolved each frame,
     and the camera adopts the follow on arrival so nothing re-blends afterwards. */
  const startFlight = (next: FlightJob): void => {
    closeGlide.cancel()
    const anchored = next.from !== null && drawn !== null && resolveFocus(next.from, drawn.pick, drawn.systemTime, flyAnchor)
    job = { ...next, from: anchored ? next.from : null }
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
    job = null
    if (done.arrive === 'family' && nextArrival !== null) {
      reportNextArrival(nextArrival)
      nextArrival = null
    }
    if (done.arrive === 'return') {
      returnPose = null
      attached = null
      return
    }
    if (done.arrive === 'place') {
      attached = null
      return
    }
    if (done.swap !== null) {
      applyBody(done.swap)
    }
    if (done.arrive === 'close' || done.arrive === 'family') {
      closeTravel = null
      enterLock()
      closeBody = done.arrive === 'close' ? bodyOfSelection() : null
    } else if (galaxySel !== null) {
      galaxySel.following = true
    } else if (selection.following) {
      selection.setFollowBody(planetSel !== null)
    } else {
      selection.toggleFollow(planetSel !== null)
    }
    const key = focusKeyOf(done.to)
    followCentre.adopt(key)
    followMemory.set(key)
    attached = done.to
  }

  const userCancel = (): void => {
    const flying = job
    cancelMotion()
    if (flying === null) {
      return
    }
    const target = followedFocus()
    if (target === null) {
      return
    }
    if (drawn === null || !resolveFocus(target, drawn.pick, drawn.systemTime, flyGoal) || offScreenAt(flyGoal.x, flyGoal.y)) {
      stopFollowing('flight-cancel')
      return
    }
    followSpanMs = flightMs(panPathLength((Math.hypot(flyGoal.x - camera.x, flyGoal.y - camera.y) * camera.zoom) / viewMinPx()))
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
    const diveable = galaxySel !== null ? selectedGalaxy() !== undefined : selectedStarIndex() >= 0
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
    if (selection.id !== null || galaxySel !== null) {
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

  const flyToFirstLight = (x: number, y: number, time?: number): void => {
    const from = attachedNow()
    clearSelection('first-light')
    if (returnPose === null) {
      rememberReturn()
    }
    startFlight({ from, to: { kind: 'place', x, y, scale: scaleAtTime(time) }, zoom: Math.min(camera.maxZoom, camera.zoom * FIRST_LIGHT_ZOOM_IN), arrive: 'place', swap: null })
  }

  const flyToFirstLightMark = (): void => {
    if (firstLight !== null) {
      flyToFirstLight(firstLight.x, firstLight.y)
    }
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
        setClouds(!cloudsOn)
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
        if (galaxySel !== null) {
          galaxySel.following = !galaxySel.following
        } else {
          selection.toggleFollow(planetSel !== null)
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
  let pendingSelect: { id: number; following: boolean } | null = null
  if (plan.kind === 'resume') {
    const view = plan.record.page.view
    camera.x = view.x
    camera.y = view.y
    camera.zoom = view.zoom
    speed.setRate(resumeSpeed(view.speed))
    syncSpeed()
    pendingSelect = view.selectedBody === null ? null : { id: view.selectedBody, following: view.following }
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
        closeTurn = turnedViewLon(closeTurn, dx, closeRadius())
        return
      }
      bangFx.cancelDolly()
      cancelMotion()
      camera.panBy(dx, dy)
      stopFollowing('pan')
      pointer = null
      onboarding.notify('panned', now())
    },
    onZoom: (ax, ay, factor) => {
      zoomBy(ax, ay, factor)
    },
    onClick: (ax, ay, touch) => {
      bangFx.cancelDolly()
      if (job !== null) {
        userCancel()
      }
      const frame = client.latest
      if (!frame || frame.epoch === 'singularity') {
        if (singularityDistance(ax, ay) <= SINGULARITY_REACH_ART) {
          bangFx.press(now())
          return
        }
      }
      const hit = pickDrawn(ax, ay, touch)
      if (!frame || drawn === null || hit === null) {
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
      selectHit(drawn.pick, hit)
      onboarding.notify('selected', now())
    },
    onDoubleClick: (ax, ay, touch) => {
      bangFx.cancelDolly()
      if (job !== null) {
        userCancel()
      }
      const frame = client.latest
      const hit = pickDrawn(ax, ay, touch)
      if (!frame || drawn === null || hit === null) {
        backOut()
        return
      }
      const target: Parameters<typeof doubleClickStep>[0] = hit.kind === 'body' ? (drawn.pick.kind[hit.index] === Kind.Star ? 'star' : 'body') : hit.kind
      const step = doubleClickStep(target)
      if (step === 'ignore') {
        return
      }
      selectHit(drawn.pick, hit)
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
      pointer = { x: ax, y: ay }
    },
    onHoverEnd: () => {
      pointer = null
    },
    onKey: (key) => {
      const frame = client.latest
      if (ignoresKeyAfterBang(key, bangAt, now())) return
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
      closeTurn = keyTurn(closeTurn, key === 'ArrowRight' ? 1 : -1)
      return true
    },
  })

  let lastFrameMs = performance.now()
  let fps = 60
  const drawSamples: number[] = []
  const DRAW_SAMPLE_LIMIT = 600

  let starCard: { id: number; since: number } | null = null
  let nextStarsAt = Number.NEGATIVE_INFINITY
  const noteStarCard = (at: number): void => {
    const id = selection.id
    if (id === null || names.recordOfBody(id) === undefined) {
      starCard = null
      return
    }
    if (starCard === null || starCard.id !== id) {
      starCard = { id, since: at }
      return
    }
    if (!quietOn && at - starCard.since >= NAME_HINT_MS && storage.get(NAME_HINT_KEY) === null) {
      storage.set(NAME_HINT_KEY, 'shown')
      toasts.hint(NAME_HINT)
    }
  }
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

  const applyFateBeat = (beat: FateBeat): void => {
    if (beat.messages.length > 0) {
      toasts.push(beat.messages)
    }
    if (beat.rate !== undefined) {
      speed.setRate(beat.rate)
      syncSpeed()
    }
  }
  const showFateEndPanel = (frame: FrameData): void => {
    const end = frame.fateEnd
    if (end === null) {
      return
    }
    const census = takeCensus(frame)
    const stats = fateStatLines(frame.epochTime, census.stars, galaxies.list.length, countPlanets(frame, params.seed))
    showFateEnd(
      ui,
      fateEndView(end),
      stats,
      () => {
        reloadWith(fateSearch(withSeed(location.search, randomSeed()), fate))
      },
      () => {
        fateEnd.lookAround()
      },
    )
  }

  const tick = (): void => {
    const at = now()
    const realTime = at / 1000
    const elapsedMs = at - lastFrameMs
    lastFrameMs = at
    if (elapsedMs > 0) {
      fps += (1000 / elapsedMs - fps) * FPS_SMOOTHING
    }

    if (bangFx.poll(at)) {
      client.command({ type: 'bang' })
    }
    if (!document.hidden && client.latest) {
      away = emptyTally(client.latest.time)
      lastSeen = { steps: client.latest.steps, simTime: client.latest.time, wallMs: Date.now() }
    }
    if (pendingSelect !== null && client.latest) {
      const pick = pendingSelect
      pendingSelect = null
      if (indexOfId(client.latest.id, client.latest.count, pick.id) >= 0) {
        selectStar(pick.id)
        if (pick.following && !selection.following) {
          selection.toggleFollow()
        }
      }
    }
    const feedBatch = client.drainFeed()
    feed.pushRecords(feedBatch)
    showStories(pendingStoryToasts.splice(0), false)
    const fastEffects = (client.latest?.effectiveSpeed ?? 0) > FAST_EFFECT_SPEED
    for (const event of client.drainEvents()) {
      if (event.type === 'cosmicFate') {
        applyFateBeat(fateDirector.onEvent(event.kind))
        continue
      }
      const holeMass = event.type === 'blackHoleCapture' ? massOfBody(event.holeId) : undefined
      const capped = event.type === 'blackHoleJet' && holeStateOf(event.id) === HOLE_CAPPED
      const effectContext: EffectContext = { fast: fastEffects, holeMass, capped, clouds: scene.cloudLevel !== 'off' }
      if (event.type === 'haloEncounter' || event.type === 'halosMerged') {
        const a = event.type === 'haloEncounter' ? event.aUid : event.keepUid
        const b = event.type === 'haloEncounter' ? event.bUid : event.lostUid
        const nameA = galaxies.haloName(a)
        const nameB = galaxies.haloName(b)
        if (nameA !== undefined && nameB !== undefined) {
          haloPairs.note(nameA, nameB, event.time)
        }
      }
      toasts.push(toastPolicy.onEvent(event, at, holeMass, feedWorld))
      toasts.log(toastPolicy.logOnly(event, at))
      if (event.type === 'bang') {
        bangAt = at
        onboarding.notify('bang', at)
        milestones.notify('bang', at)
        bangFx.bang(at)
        titleCard.request(cosmos ? COSMOS_BIG_BANG : BIG_BANG, at, true)
      } else if (event.type === 'starBorn') {
        onboarding.notify('firstStar', at)
        if (cosmos && !milestones.has('star')) {
          firstLight = { id: event.id, born: realTime, x: event.x, y: event.y }
          if (realTime - lastTouchAt >= FIRST_LIGHT_IDLE_S) {
            flyToFirstLight(event.x, event.y, event.time)
          }
        }
        scene.effects.add({
          kind: 'flash',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: STAR_FLASH_DURATION,
          radius: STAR_FLASH_RADIUS,
          color: C.starPale,
        })
        for (const effect of effectsFor(event, realTime, effectContext)) {
          scene.effects.add(effect)
        }
      } else if (event.type === 'starCollision') {
        scene.effects.add({
          kind: 'flash',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_FLASH_DURATION,
          radius: COLLISION_FLASH_RADIUS,
          color: C.white,
        })
        scene.effects.add({
          kind: 'shockwave',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_SHOCK_DURATION,
          maxRadius: COLLISION_SHOCK_RADIUS,
          color: C.peach,
        })
        scene.effects.add({
          kind: 'nebula',
          x: event.x,
          y: event.y,
          born: realTime,
          duration: COLLISION_NEBULA_DURATION,
          radius: COLLISION_NEBULA_RADIUS,
          ramp: event.remnantKind === Kind.BlackHole ? 'warm' : 'magenta',
          seed: Math.round(event.time * 1000) >>> 0,
        })
      } else if (event.type === 'capGrew') {
        hud.flashDust()
      } else {
        for (const effect of effectsFor(event, realTime, effectContext)) {
          scene.effects.add(effect)
        }
      }
    }

    for (const record of feedBatch) {
      if (record.type === 'planetStripped') {
        rogueCauses.record(record.subjectId, record.value, { cause: String(record.extra?.cause ?? 'ejected'), rogue: record.otherId >= 0, origin: record.names?.subject })
      }
      if (record.type === 'quasarWind') {
        quasarWinds.push({ hole: record.subjectId, time: record.time })
        if (quasarWinds.length > WIND_BUFFER) {
          quasarWinds.shift()
        }
      }
    }
    const frame = client.latest
    const epoch: SceneState['epoch'] = frame ? frame.epoch : 'singularity'
    if (frame !== null) {
      const cap = fateDirector.onFrame(frame, speed.speed)
      if (cap !== null) {
        applyFateBeat(cap)
      }
      if (fateEnd.observe(frame.fateEnd)) {
        client.requestSave()
        showFateEndPanel(frame)
      }
    }
    const haloRows = frame ? haloRowsOf(frame.halos) : []
    if (frame) {
      const observed = galaxies.observe(frame, frame.time, at, haloHintsOf(haloRows))
      if (observed !== null) {
        showStories(names.observeFrame(frame, at, bookContext), true)
        const galaxyEvents = haloPairs.filter(observed, frame.time, haloRows.length > 0)
        const followedGone = galaxySel !== null && selectedGalaxy() === undefined
        const shown = followedGone ? galaxyEvents.filter((e) => !(e.type === 'dispersed' && e.name === galaxySel?.name)) : galaxyEvents
        toasts.push(galaxyToasts.observe(shown, at))
        feed.pushGalaxies(galaxyEvents)
        const entries = chronicle.observe(frame.time, chronicleRows(galaxies.list, (uid) => holeOfCovering(uid, haloRows)), observed, quasarWinds)
        quasarWinds = []
        chronicleRev++
        feed.pushChronicle(entries)
        toasts.push(galaxyFirsts.observe(entries, at))
      }
    }
    if (galaxies.established) {
      milestones.notify('galaxy', at)
    }
    const rewound = galaxyRewinds !== galaxies.rewinds
    galaxyRewinds = galaxies.rewinds
    let trackedGalaxy = selectedGalaxy()
    if (galaxySel !== null && trackedGalaxy === undefined) {
      const heir = followHeir(galaxySel.members, galaxies.list)
      if (heir !== undefined) {
        galaxySel.uid = heir.uid
        galaxySel.name = heir.name
        trackedGalaxy = heir
      } else if (rewound) {
        galaxyMissingSince = null
        clearSelection('galaxy-rewound')
      } else {
        if (galaxyMissingSince === null) {
          galaxyMissingSince = at
        }
        if (at - galaxyMissingSince >= MISS_GRACE_MS) {
          toasts.push([say('galaxyDispersed', galaxySel.name)])
          clearSelection('galaxy-dissolved')
          galaxyMissingSince = null
        }
      }
    } else {
      galaxyMissingSince = null
    }
    if (galaxySel !== null && trackedGalaxy !== undefined) {
      galaxySel.members = trackedGalaxy.members
    }
    galaxyNow = frame && trackedGalaxy !== undefined ? galaxyMeasure.measure(frame, trackedGalaxy.members, galaxyLive) : null
    let view: BodyView = EMPTY_VIEW
    let systemTime = 0
    let renderAlpha = 1
    if (frame) {
      if (frame.period > 0 && !glide.active && !closeGlide.active && !selection.following && (galaxySel === null || !galaxySel.following)) {
        camera.wrapToBox(frame.originX, frame.originY, frame.period)
      }
      camera.setPeriod(frame.period)
      camera.holdPeriodFloor()
      const rendered = renderFrame(frame, at)
      view = rendered.view
      systemTime = rendered.epochTime
      renderAlpha = rendered.alpha
      drawn = { pick: { ...snapshotForPick(view, frame), selectGas: selectGasOn }, at, systemTime }
      attachCarry.carry(camera, attachedKey(), attached !== null && resolveFocus(attached, view, systemTime, carryAt) ? carryAt : null, frame.period)
    }
    const galaxiesImaged = imagedGalaxies(galaxies.list, camera.x, camera.y, frame ? frame.period : 0)
    renderedBodies = view
    scene.borders.update(view, galaxiesImaged, galaxies.linkWorld, at, galaxySel?.uid ?? galaxyLabels.hovered, frame ? frame.period : 0)
    const galaxyFollowing = galaxySel !== null && galaxySel.following
    if ((!selection.following && !galaxyFollowing) || glide.active) {
      followCentre.release()
    }
    if (!selection.following && !galaxyFollowing && !glide.active && !closeGlide.active) {
      attached = null
      followMemory.forget()
    }

    let selected: BodyMarker | undefined
    let hover: BodyMarker | undefined
    let labelStarId: number | undefined
    const systemAlpha = systemViewAlpha(camera.zoom * ART_SCALE)
    const census = takeCensus(frame)
    const starCount = census.stars
    const overSingularity = pointer !== null && epoch === 'singularity' && singularityDistance(pointer.x, pointer.y) <= SINGULARITY_REACH_ART
    const showSingularityTip = (): void => {
      if (pointer !== null) {
        tooltip.show(SINGULARITY_TIP, pointer.x * ART_SCALE, pointer.y * ART_SCALE)
      }
    }
    if (frame) {
      toasts.push(toastPolicy.onCensus(census))
      if (starCount > 0) {
        onboarding.notify('firstStar', at)
        milestones.notify('star', at)
      }
      habitability.refresh(frame, at)
      if (habitability.habitableTotal > 0) {
        milestones.notify('habitable', at)
      } else if (!nextHold.update(habitability.habitableTotal, at)) {
        milestones.retract('habitable')
      }
      feed.tick(at, () => habitability.candidates(frame, worldCandidates))
      if (frame && at >= nextPlanetCountMs) {
        planetCount = countPlanets(frame, params.seed)
        moonCount = countMoons(frame, params.seed)
        rogueCount = countRogues(frame)
        nextPlanetCountMs = at + PLANET_COUNT_INTERVAL_MS
      }
      let index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
      if (index < 0 && selection.id !== null && planetSel === null) {
        const successor = names.successorOf(selection.id)
        if (successor !== null && successor !== selection.id && indexOfId(frame.id, frame.count, successor) >= 0) {
          selectStar(successor)
          index = indexOfId(frame.id, frame.count, successor)
        }
      }
      if (planetSel !== null && index >= 0 && hostsSystem(frame.kind[index], frame.sysId[index]) && ((hostMask(frame, index) >>> planetSel.index) & 1) !== 0) {
        const name = currentPlanetName()
        const wasFollowing = selection.following
        const rogue = findRogue(frame, hostSystemId(frame, index), planetSel.index)
        if (rogue >= 0) {
          selectStar(frame.id[rogue])
          if (wasFollowing) {
            selection.toggleFollow()
          }
          toasts.push([say('planetRogue', name)])
        } else {
          toasts.push([planetLossMessage(name, rogueCauses.get(hostSystemId(frame, index), planetSel.index)?.cause)])
          clearSelection('planet-lost-mask')
        }
        index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
      }
      if (planetSel !== null && (index < 0 || !hostsSystem(frame.kind[index], frame.sysId[index]))) {
        if (planetMissingSince === null) {
          planetMissingSince = at
        }
        index = -1
        if (at - planetMissingSince >= MISS_GRACE_MS) {
          const lostSys = selection.id === null ? -1 : systemIdOfBody(selection.id)
          toasts.push([planetLossMessage(currentPlanetName(), rogueCauses.get(lostSys, planetSel.index)?.cause)])
          clearSelection('planet-missing-500ms')
          planetMissingSince = null
        }
      } else {
        planetMissingSince = null
      }
      syncMaxZoom()
      const lockNow = inCloseLock()
      if (!closeGlide.active && !glide.active && lostBodyExit(lockWas, lockNow, camera.zoom)) {
        const target = followedFocus()
        if (target !== null && resolveFocus(target, view, systemTime, flyGoal) && offScreenAt(flyGoal.x, flyGoal.y)) {
          followMemory.set(focusKeyOf(target))
          startFlight({ from: attached, to: target, zoom: diveZoomOf(target), arrive: 'follow', swap: null })
        } else {
          startClose(null, camera.systemViewZoom(), 'system')
        }
      }
      lockWas = lockNow
      closeTurn = settledTurn(closeTurn, lockNow, closeGlide.active || glide.active)
      if (closeGlide.active) {
        if (closeGoal !== null) {
          followCentre.adopt(bodyKey(closeGoal))
        } else {
          followCentre.release()
        }
        const goalAt = closeGoal !== null && focusWorld(closeGoal, view, systemTime, focusAt) ? focusAt : closeFixed
        const pose = closeGlide.step(at, goalAt.x, goalAt.y, camera)
        if (pose) {
          camera.x = pose.x
          camera.y = pose.y
          camera.zoom = pose.zoom
        }
        attached = closeGoal === null ? null : { kind: 'body', body: closeGoal }
      } else if (glide.active && job !== null) {
        const flying = job
        if (!resolveFocus(flying.to, view, systemTime, flyGoal)) {
          cancelMotion()
        } else {
          const anchored = flying.from !== null && resolveFocus(flying.from, view, systemTime, flyAnchor)
          const pose = glide.step(at, { x: flyGoal.x, y: flyGoal.y, zoom: flying.zoom }, flyEnv(), anchored ? flyAnchor : null)
          if (pose) {
            camera.x = pose.x
            camera.y = pose.y
            camera.zoom = Math.max(camera.minZoom, pose.zoom)
          }
          if (flying.swap !== null && glide.active && glide.pastWidest) {
            applyBody(flying.swap)
            flying.swap = null
          }
          if (!glide.active) {
            arrive(flying)
          }
          index = selection.id === null ? -1 : indexOfId(frame.id, frame.count, selection.id)
        }
      } else if (glide.active) {
        glide.cancel()
      }
      camera.holdPeriodFloor()
      const beforeStatus = selectionSnapshot()
      const status = selection.observe(index >= 0, at)
      if (status === 'closed') {
        noteClear('subject-absent-2s', beforeStatus)
      }
      noteStarCard(at)
      if (feed.isOpen && at >= nextStarsAt) {
        nextStarsAt = at + YOUR_STARS_REFRESH_MS
        yourStars.update(yourStarRows(names.adopted(), stateOfStar))
      }
      if (selection.id === null) {
        planetSel = null
      }
      if (planetSel === null || (closeBody !== null && closeBody.starId !== selection.id)) {
        closeBody = null
      }
      if (index >= 0) {
        labelStarId = selection.id ?? undefined
        const starMarker = bodyMarker(view, index, realTime)
        selected = starMarker
        const sysId = hostSystemId(frame, index)
        if (card.renaming && !renameStillValid(renameBody, selection.id)) {
          card.cancelRename()
        }
        const rogueHere = frame.kind[index] === Kind.Planet && (frame.flags[index] & Flag.Rogue) !== 0
        const shown = cardSystem(params.seed, frame.kind[index], frame.sysId[index], frame.id[index], rogueHere)
        const host = shown === null ? NO_HOST : hostSpecOf(sysId, rogueHere ? undefined : frame.id[index])
        const mask = hostMask(frame, index)
        const cut = hostCut(frame, index)
        if (planetSel !== null && systemAlpha >= SYSTEM_PICK_ALPHA) {
          selected = planetMarker(view, index, sysId, planetSel.index, systemTime, planetSel.moon).marker
        }
        if (selection.following && !glide.active && !closeGlide.active) {
          let tx = view.x[index]
          let ty = view.y[index]
          let key = `s${selection.id}`
          let focus: Focus = { kind: 'star', id: frame.id[index] }
          const body = selection.followsBody ? (closeBody ?? bodyOfSelection()) : null
          if (body !== null && focusWorld(body, view, systemTime, focusAt)) {
            tx = focusAt.x
            ty = focusAt.y
            key = bodyKey(body)
            focus = { kind: 'body', body }
          }
          if (followMemory.fresh(key) && offScreenAt(tx, ty)) {
            followMemory.set(key)
            startFlight({ from: attached, to: focus, zoom: diveZoomOf(focus), arrive: 'follow', swap: null })
          } else {
            if (followMemory.fresh(key)) {
              followSpanMs = flightMs(panPathLength((Math.hypot(tx - camera.x, ty - camera.y) * camera.zoom) / viewMinPx()))
              transferUntil = at + followSpanMs
            }
            followMemory.set(key)
            followCentre.follow(key, tx, ty, camera, at, followSpanMs)
            attached = focus
          }
        }
        updateParentMarker()
        if (planetSel !== null) {
          const planet = host.planets[planetSel.index]
          const hostName = host.designation
          const mass = lightMassOf(frame, index)
          const planetInfo = worldStateOf(planet, frame, index)
          const planetYears = keplerYears(planetInfo.aAU, mass)
          const strip = shown === null ? undefined : siblingStrip(frame, index, host, sysId, mask, cut, planetSel.index)
          if (planetSel.moon !== null && planet.moons[planetSel.moon] !== undefined) {
            card.showMoon(moonCardLines(planet.moons[planetSel.moon], planet.name, planetYears, planet.period, moonKind(planet.moons[planetSel.moon], planetInfo.cls, planetSeed(starSystemSeed(params.seed, sysId), planetSel.index))), selection.following, planet.name, strip)
          } else {
            card.showPlanet(
              planetCardLines(planet, planetInfo, hostName, hostLightOf(frame, index), mass),
              selection.following,
              hostName,
              planet.moons.map((m) => m.name),
              strip,
            )
          }
          const stopNow = currentStop()
          card.setCloseUp({ ...closeButtonFor(stopNow), inClose: stopNow === 'close', clouds: cloudsOn && planetSel.moon === null })
          card.portrait.show(planet, planetInfo.cls, starSystemSeed(params.seed, sysId), planetSel.index, planetInfo.tempK)
          drawnOffsetInto(portraitOffset, planet.x, planet.e, planet.omega, planet.m0, planet.period, systemTime)
          if (!inCloseLock()) {
            card.portrait.frame(systemTime, portraitLightInto(portraitLight, portraitOffset), at)
          }
        } else if (frame.kind[index] === Kind.Planet && (frame.flags[index] & Flag.Rogue) !== 0) {
          const origin = rogueCauses.get(sysId, frame.rogueIdx[index])?.origin ?? host.designation
          const cause = rogueCauses.get(sysId, frame.rogueIdx[index])?.cause ?? 'ejected'
          card.show(
            rogueCardLines(
              frame.mass[index],
              frame.age[index],
              origin,
              frame.rogueIdx[index],
              cause,
            ),
            selection.following,
            false,
          )
        } else {
          const visible = visibleSpec(host, mask, cut)
          const statuses = host.planets.map((p) => {
            const entry = rogueCauses.get(sysId, p.index)
            return lostSlotStatus(lostCause(p, mask, cut), entry?.cause, entry?.rogue ?? false)
          })
          const allStates = host.planets.map((p) => worldStateOf(p, frame, index))
          const states = allStates.filter((_, k) => lostCause(host.planets[k], mask, cut) === null)
          const heart = frame.kind[index] === Kind.BlackHole ? heartTitleOf(frame.id[index]) : null
          const lines = cardLines(
            frame.kind[index],
            frame.mass[index],
            frame.flags[index],
            frame.age[index],
            frame.life[index],
            namingOf(frame.id[index], frame.kind[index], host.designation),
          )
          if (frame.kind[index] === Kind.BlackHole) {
            lines.kind = heart === null ? 'STELLAR BLACK HOLE' : `SUPERMASSIVE BLACK HOLE · ${heart}`
          }
          lines.notes = notesOf(frame.id[index])
          if (frame.kind[index] === Kind.WhiteDwarf && visible.planets.length > 0) {
            lines.kind = 'WHITE DWARF · frozen worlds'
          }
          const pair = pairAt(params.seed, frame, index, frame.id[index])
          if (pair !== null) {
            lines.kind = pairCardLine(pair)
          }
          if (shown === null && frame.sysId[index] >= 0) {
            lines.kind = 'PLANETS lost in the collapse'
          }
          card.show(
            lines,
            selection.following,
            false,
            shown === null ? undefined : systemSummary(host, states),
            shown === null ? undefined : { key: frame.id[index], starSeed: starSystemSeed(params.seed, sysId), planets: host.planets, states: allStates, statuses },
          )
        }
      } else if (trackedGalaxy !== undefined && galaxySel !== null && galaxyNow !== null) {
        card.showGalaxy(
          galaxyCardLines({ name: trackedGalaxy.name, tag: trackedGalaxy.tag }, morphLabel(chronicle.view(trackedGalaxy.uid)?.type ?? trackedGalaxy.morph, trackedGalaxy.size), galaxyNow, haloFactsOf(trackedGalaxy.uid), holeFactsOf(trackedGalaxy, galaxyNow), scene.borders.outerCountOf(galaxySel.uid), historyOf(trackedGalaxy.uid, clockOf(frame))),
          galaxySel.following,
        )
        if (galaxySel.following && !glide.active) {
          const anchor = scene.borders.anchorOf(galaxySel.uid)
          const gx = anchor?.x ?? nearImage(galaxyNow.x, camera.x, frame?.period ?? 0)
          const gy = anchor?.y ?? nearImage(galaxyNow.y, camera.y, frame?.period ?? 0)
          const gKey = `g${galaxySel.uid}`
          const focus: Focus = { kind: 'galaxy', uid: galaxySel.uid }
          if (followCentre.following !== gKey && offScreenAt(gx, gy)) {
            startFlight({ from: attached, to: focus, zoom: diveZoomOf(focus), arrive: 'follow', swap: null })
          } else {
            if (followCentre.following !== gKey) {
              followSpanMs = flightMs(panPathLength((Math.hypot(gx - camera.x, gy - camera.y) * camera.zoom) / viewMinPx()))
            }
            followCentre.follow(gKey, gx, gy, camera, at, followSpanMs)
            attached = focus
          }
        }
      } else if (selection.id !== null && status === 'absorbed') {
        card.showEnded(endedStatusText(endingOfSelection()))
      } else {
        card.hide()
      }

      if (probe !== null && at >= probe.from && index >= 0 && selection.following && !glide.active && systemOfStar(params.seed, hostSystemId(frame, index)).planets.length > 0) {
        const k = planetSel !== null ? planetSel.index : 0
        const pm = planetMarker(view, index, hostSystemId(frame, index), k, systemTime).marker
        const starX = camera.worldToScreenX(view.x[index])
        const starY = camera.worldToScreenY(view.y[index])
        const planetX = camera.worldToScreenX(pm.x)
        const planetY = camera.worldToScreenY(pm.y)
        const sample: ProbeSample = {
          starX,
          starY,
          planetX,
          planetY,
          targetX: probe.mode === 'planet' ? planetX : starX,
          targetY: probe.mode === 'planet' ? planetY : starY,
          camX: camera.x,
          camY: camera.y,
          alpha: renderAlpha,
          simTime: systemTime,
          dtMs: elapsedMs,
        }
        probe.samples.push(sample)
        if (probe.samples.length >= probe.wanted) {
          probe.resolve(followStats(probe.samples))
          probe = null
        }
      }

      if (probe !== null && probe.mode === 'galaxy' && at >= probe.from && galaxySel !== null && galaxySel.following && !glide.active) {
        const anchor = scene.borders.anchorOf(galaxySel.uid)
        if (anchor !== undefined) {
          const gx = camera.worldToScreenX(anchor.x)
          const gy = camera.worldToScreenY(anchor.y)
          probe.samples.push({
            starX: gx,
            starY: gy,
            planetX: gx,
            planetY: gy,
            targetX: camera.viewW / 2,
            targetY: camera.viewH / 2,
            camX: camera.x,
            camY: camera.y,
            alpha: renderAlpha,
            simTime: systemTime,
            dtMs: elapsedMs,
          })
          if (probe.samples.length >= probe.wanted) {
            probe.resolve(followStats(probe.samples))
            probe = null
          }
        }
      }

      if (overSingularity) {
        showSingularityTip()
      } else if (pointer && !bangFx.tooltipQuiet(at)) {
        const hit = hitAt(view, frame, pointer.x, pointer.y, at, systemTime)
        if (hit !== null && hit.kind !== 'body') {
          const hovered = planetMarker(
            view,
            hit.starIndex,
            hostSystemId(frame, hit.starIndex),
            hit.planetIndex,
            systemTime,
            hit.kind === 'moon' ? hit.moonIndex : null,
          )
          hover = hovered.marker
          const hitMoon = hit.kind === 'moon' ? hit.moonIndex : null
          if (hidesFocusTip(bodyOfSelection(), { starId: hit.starId, planetIndex: hit.planetIndex, moonIndex: hitMoon }, closeGlide.active || inCloseLock() || glidingToward(at))) {
            tooltip.hide()
          } else {
            tooltip.show(hovered.name, pointer.x * ART_SCALE, pointer.y * ART_SCALE)
          }
        } else if (hit !== null) {
          hover = bodyMarker(view, hit.index, realTime)
          if (hidesFocusTip(starOfSelection(), { starId: frame.id[hit.index], planetIndex: null, moonIndex: null }, glidingToward(at))) {
            tooltip.hide()
          } else {
            tooltip.show(hoverOf(frame, hit.index), pointer.x * ART_SCALE, pointer.y * ART_SCALE)
          }
        } else {
          tooltip.hide()
        }
      } else {
        tooltip.hide()
      }
    } else {
      card.hide()
      if (overSingularity) {
        showSingularityTip()
      } else {
        tooltip.hide()
      }
    }
    canvas.style.cursor = overSingularity ? 'pointer' : ''
    framing.step(at, frame === null ? null : frame.epoch, bangFx.zoomFor(at, fitZoom()), glide.active || closeGlide.active || selection.following || (galaxySel !== null && galaxySel.following))

    closeRigs.beginFrame()
    const closeScene = frame !== null && planetSel !== null && selection.id !== null && (inCloseLock() || closeGlide.active || (glide.active && camera.zoom > Z0)) ? buildCloseFocus(frame, view, systemTime) : null
    const cosmicOn = cosmos && epoch === 'cosmos'
    const cameraSig = `${camera.x}|${camera.y}|${camera.zoom}|${selection.id}|${galaxySel?.uid ?? ''}`
    if (cameraSig !== lastCameraSig) {
      lastCameraSig = cameraSig
      lastTouchAt = realTime
    }
    const cosmicAge = frame ? frame.epochTime : 0
    const darkLine = cosmicOn ? darkAgesLine(cosmicAge, milestones.has('star')) : null
    const firstLightNow = cosmicOn ? firstLightPose(firstLight, realTime, frame, camera.x, camera.y) : null
    const state: SceneState = {
      epoch,
      close: closeScene ?? undefined,
      time: frame ? frame.epochTime : 0,
      realTime,
      showDarkMatter,
      halos: haloRows.length > 0 ? frame?.halos : undefined,
      simTime: frame?.time,
      systemTime,
      labelStarId,
      focusStarId: selection.id ?? undefined,
      selected,
      hover,
      planetMarks: habitability,
      planetHighlight: overlayPrefs.enabled,
      singularity: epoch === 'singularity' ? bangFx.singularity(at, overSingularity) : undefined,
      bang: bangFx.look(at, Math.min(artW, artH)) ?? undefined,
      galaxies: galaxiesImaged,
      opening: cosmicOn ? openingLook(cosmicAge) : undefined,
      firstLight: firstLightNow ?? undefined,
      redshift: cosmicOn && frame ? frame.hubble * frame.scale : undefined,
      borderFade: cosmicOn ? fateDirector.borderFade(cosmicAge, at) : undefined,
      tint: memberTintOf(galaxiesImaged, galaxySel?.uid ?? galaxyLabels.hovered),
    }
    attachCarry.mark(attachedKey(), attached !== null && resolveFocus(attached, view, systemTime, carryAt) ? carryAt : null)
    const focusBody = selection.followsBody && frame ? (closeBody ?? bodyOfSelection()) : null
    focusScreen =
      focusBody !== null && focusWorld(focusBody, view, systemTime, focusAt)
        ? { x: camera.worldToScreenX(focusAt.x), y: camera.worldToScreenY(focusAt.y) }
        : null
    const drawBegin = import.meta.env.DEV ? performance.now() : 0
    scene.freeBoxes = hudBoxes.boxes(at)
    scene.draw(view, camera, state)
    shownClose = closeScene
    if (import.meta.env.DEV) {
      drawSamples.push(performance.now() - drawBegin)
      if (drawSamples.length > DRAW_SAMPLE_LIMIT) {
        drawSamples.shift()
      }
    }
    systemLabels.update(scene.systemLabels)
    const farGlows = starLodAlpha(camera.zoom, farZoomOf(galaxies.list)) < 1
    galaxyLabels.update(layoutGalaxyLabels(galaxiesImaged, camera, galaxyLabelList, scene.borders, galaxySel?.uid ?? null, galaxyAvoid(at), farGlows), galaxySel?.uid ?? null)
    toasts.push(planetToasts.observe(scene.systemVisibility))
    if (client.latest) {
      toasts.push(toastPolicy.onPairs(client.latest))
    }
    presenter.present(scene.fb, scene.bloom, scene.activeClouds())
    hud.update({
      planetCount,
      moonCount,
      rogueCount,
      habitableCount: habitability.habitableTotal,
      galaxyCount: galaxies.list.length,
      time: state.time,
      epoch,
      count: frame ? frame.count : 0,
      dustCount: frame ? frame.dustCount : 0,
      dustCap: frame ? frame.dustCap : 0,
      starCount,
      remnantCount: census.remnants,
      speed: speed.speed,
      effectiveSpeed: frame ? frame.effectiveSpeed : 0,
      fps,
      stepMs: client.stats.stepMs,
      darkMatter: showDarkMatter,
      scale: cosmicOn && frame ? frame.scale : undefined,
      scaleNote: cosmicOn && frame ? fateDirector.scaleNote(frame.epochTime, frame.hubble) : undefined,
      ended: fateEnd.ended,
    })
    const lagReading = lag.update(frame && !speed.paused ? speed.speed : 0, frame ? frame.effectiveSpeed : 0, at)
    if (feed.unread > 0) {
      milestones.notify('logBadge', at)
    }
    if (milestones.takePulse() !== null) {
      controls.pulseNextWorld()
    }
    controls.setFeedBadge(quietOn ? 0 : feed.unread)
    calendar.update(feed.log.entries, clockOf(frame), (entry) => (entry.subject.kind === 'galaxy' && entry.subject.uid !== undefined ? chronicle.view(entry.subject.uid)?.name : undefined), at)
    controls.update({
      calendarOpen: calendar.isOpen,
      dormant: !frame || frame.epoch === 'singularity',
      speed: speed.effective,
      effective: frame ? frame.effectiveSpeed : 0,
      lagging: lagReading.lagging,
      paused: speed.paused,
      darkMatter: showDarkMatter,
      planetOverlay: overlayPrefs.enabled,
      canSlower: speed.canSlower,
      canFaster: speed.canFaster,
      canDive: selectedStarIndex() >= 0 || galaxySel !== null,
      canNext: nextHold.update(habitability.habitableTotal, at),
      ended: fateEnd.ended,
    })
    if (feed.isOpen) {
      milestones.markDone('log')
    }
    if (!closeGlide.active && currentStop() === 'close') {
      closeHints.fire('firstClose')
      milestones.notify('closeup', at)
    }
    if (!closeGlide.active && currentStop() === 'family') {
      diveHint()
    }
    onboarding.notify('tick', at)
    milestones.notify('tick', at)
    titleCard.setCompact(currentStop() !== 'system')
    titleCard.update(at)
    breadcrumb.update(breadcrumbParts(crumbSource()))
    hints.show(quietOn ? null : (milestones.line ?? darkLine ?? onboarding.lineAt(at)))
    fatePicker?.setVisible(epoch === 'singularity')

    requestAnimationFrame(tick)
  }
  if (import.meta.env.DEV) {
    const debugWindow = window as Window & {
      __lifeborn?: {
        selectPlanet(moon?: boolean): string | null
        selectGalaxy(uid?: number): string | null
        followProbe(frames: number, mode: 'star' | 'planet' | 'galaxy'): Promise<ProbeStats>
        setSpeed(target: number): number
        borderStats(): import('./render/galaxyBorders').BorderStat[]
        galaxyAnchor(): { x: number; y: number } | null
        galaxyCentroid(): { x: number; y: number } | null
        planetScreenPos(hostId: number, index: number): { x: number; y: number } | null
        clearLog(): { reason: string; at: number; star: number | null; planet: string | null; following: boolean; galaxy: number | null }[]
        closeActors(): { x: number; y: number; r: number; planet: number; moon: number | null; layer: number }[]
        selectionState(): { star: number | null; following: boolean; planet: number | null; moon: number | null; name: string | null; zoom: number }
        selectBody(id: number, follow: boolean): boolean
        bodies(): Array<{ id: number; kind: number; flags: number; sysId: number; sysMask: number; sysCut: number; rogueIdx: number; x: number; y: number }>
        diveIn(): void
        cameraPose(id: number): { x: number; y: number; zoom: number; bodyX: number; bodyY: number; artScale: number; following: boolean; followsBody: boolean }
        gravityThreads(): number
        gravityPooled(): number
        cameraState(): {
          flight: string | null
          flightMs: number | null
          flightFrom: string | null
          zoom: number
          maxZoom: number
          lock: boolean
          followKey: string | null
          followsBody: boolean
          targetScreen: [number, number] | null
        } & CameraReadout
        camera(): CameraReadout
        pairs(): { id: number; stage: number; mA: number; mB: number; sep: number; regime: string }[]
        simTime(): number
        drawSamples(): number[]
        galaxies(): GalaxyRow[]
        frame(): FrameReadout | null
        fieldShare(): number | null
        hud(): string[]
      }
    }
    scene.borders.statsEnabled = true
    const cameraReadout = (): CameraReadout =>
      cameraReadoutOf({
        x: camera.x,
        y: camera.y,
        zoom: camera.zoom,
        stop: currentStop(),
        bodyFollow: selection.following,
        bodyId: selection.id ?? null,
        galaxyFollow: galaxySel !== null && galaxySel.following,
        galaxyUid: galaxySel?.uid ?? null,
      })
    debugWindow.__lifeborn = {
      gravityThreads: () => client.stats.gravityThreads ?? 0,
      gravityPooled: () => client.stats.gravityPooled ?? 0,
      borderStats: () => scene.borders.lastStats().map((s) => ({ ...s })),
      galaxyCentroid: (): { x: number; y: number } | null => {
        const body = renderedBodies
        const galaxy = galaxySel === null ? undefined : galaxies.find(galaxySel.uid)
        if (galaxy === undefined || body.id === undefined || body.mass === undefined) {
          return null
        }
        const reach = OUTLINE_REACH * galaxy.radius
        const period = client.latest ? client.latest.period : 0
        const anchor = scene.borders.anchorOf(galaxy.uid)
        if (anchor === undefined) {
          return null
        }
        let sx = 0
        let sy = 0
        let w = 0
        for (let i = 0; i < body.count; i++) {
          if (!isStellar(body.kind[i]) || !galaxy.members.has(body.id[i])) {
            continue
          }
          const x = nearImage(body.x[i], anchor.x, period)
          const y = nearImage(body.y[i], anchor.y, period)
          if (Math.hypot(x - anchor.x, y - anchor.y) > reach) {
            continue
          }
          const wi = massWeight(body.mass[i])
          sx += wi * x
          sy += wi * y
          w += wi
        }
        return w > 0 ? { x: sx / w, y: sy / w } : null
      },
      galaxyAnchor: (): { x: number; y: number } | null => {
        if (galaxySel === null) {
          return null
        }
        const anchor = scene.borders.anchorOf(galaxySel.uid)
        return anchor === undefined ? null : { x: anchor.x, y: anchor.y }
      },
      bodies: () => {
        const frame = client.latest
        if (!frame) {
          return []
        }
        const out: ReturnType<NonNullable<typeof debugWindow.__lifeborn>['bodies']> = []
        for (let i = 0; i < frame.count; i++) {
          out.push({
            id: frame.id[i],
            kind: frame.kind[i],
            flags: frame.flags[i],
            sysId: frame.sysId[i],
            sysMask: frame.sysMask[i],
            sysCut: frame.sysCut[i],
            rogueIdx: frame.rogueIdx[i],
            x: frame.x[i],
            y: frame.y[i],
          })
        }
        return out
      },
      diveIn: (): void => {
        dive()
      },
      cameraState: () => ({
        flight: job === null ? null : job.arrive,
        flightMs: job === null || !glide.planned ? null : glide.durationMs,
        flightFrom: job === null || job.from === null ? null : focusKeyOf(job.from),
        maxZoom: camera.maxZoom,
        lock: inCloseLock(),
        followKey: selection.following ? followMemory.key : null,
        followsBody: selection.followsBody,
        targetScreen: focusScreen === null ? null : [focusScreen.x * ART_SCALE, focusScreen.y * ART_SCALE],
        ...cameraReadout(),
      }),
      camera: cameraReadout,
      pairs: () => {
        const frame = client.latest
        const out: { id: number; stage: number; mA: number; mB: number; sep: number; regime: string }[] = []
        for (let i = 0; frame && i < frame.count; i++) {
          if (frame.pairStage[i] > 0) {
            out.push({
              id: frame.id[i],
              stage: frame.pairStage[i],
              mA: frame.pairMassA[i],
              mB: frame.pairMassB[i],
              sep: frame.pairSep[i],
              regime: pairAt(params.seed, frame, i, frame.id[i])?.regime ?? '',
            })
          }
        }
        return out
      },
      simTime: () => client.latest?.time ?? 0,
      drawSamples: () => drawSamples.slice(),
      galaxies: (): GalaxyRow[] => {
        const period = client.latest ? client.latest.period : 0
        const outlined = scene.borders.lastStats()
        const labelled = new Set(galaxyLabelList.map((label) => label.uid))
        const holeOf = (uid: number): HoleFacts | undefined => {
          const row = haloRowOf(uid)
          if (row === undefined || row.centralHoleId < 0) {
            return undefined
          }
          const mass = blackHoleMassOf(row.centralHoleId)
          return mass === undefined ? undefined : { mass, stellarMass: row.stellarMass }
        }
        return galaxies.list.map((g) => {
          const anchor = scene.borders.anchorOf(g.uid)
          const wx = anchor?.x ?? nearImage(g.cx, camera.x, period)
          const wy = anchor?.y ?? nearImage(g.cy, camera.y, period)
          return galaxyRow({
            uid: g.uid,
            name: g.name,
            count: g.count,
            type: morphLabel(g.morph, g.size),
            hole: holeOf(g.uid),
            worldX: wx,
            worldY: wy,
            screenX: camera.worldToScreenX(wx) * ART_SCALE,
            screenY: camera.worldToScreenY(wy) * ART_SCALE,
            radiusPx: g.radius * camera.zoom * ART_SCALE,
            outlined: outlined.some((s) => s.uid === g.uid && s.pixelsDrawn > 0),
            labelShown: labelled.has(g.uid),
          })
        })
      },
      frame: (): FrameReadout | null => (client.latest ? frameReadout(client.latest) : null),
      fieldShare: (): number | null => {
        const frame = client.latest
        return frame ? fieldShare(frame.kind, frame.id, frame.count, galaxies.list.map((g) => g.members)) : null
      },
      hud: (): string[] => hudLinesOf([...ui.querySelectorAll<HTMLElement>('.hud .line')]),
      cameraPose: (id: number) => {
        const frame = client.latest
        const at = frame ? indexOfId(frame.id, frame.count, id) : -1
        return {
          x: camera.x,
          y: camera.y,
          zoom: camera.zoom,
          bodyX: at >= 0 && frame ? nearImage(frame.x[at], camera.x, frame.period) : NaN,
          bodyY: at >= 0 && frame ? nearImage(frame.y[at], camera.y, frame.period) : NaN,
          artScale: ART_SCALE,
          following: selection.following,
          followsBody: selection.followsBody,
        }
      },
      selectBody: (id: number, follow: boolean): boolean => {
        const frame = client.latest
        if (!frame || indexOfId(frame.id, frame.count, id) < 0) {
          return false
        }
        selectStar(id)
        if (follow) {
          selection.toggleFollow()
        }
        return true
      },
      setSpeed: (target: number): number => {
        for (let k = 0; k < 12 && speed.speed !== target; k++) {
          dispatch(speed.speed < target ? 'faster' : 'slower')
        }
        return speed.speed
      },
      planetScreenPos: (hostId: number, index: number) => {
        if (drawn === null) {
          return null
        }
        const starIndex = indexOfId(drawn.pick.id, drawn.pick.count, hostId)
        const planet = systemAround(hostId).planets[index]
        if (starIndex < 0 || !planet) {
          return null
        }
        planetAnchorInto(
          planetAnchor,
          camera.worldToScreenX(drawn.pick.x[starIndex]),
          camera.worldToScreenY(drawn.pick.y[starIndex]),
          camera.zoom,
          planet,
          drawn.systemTime,
        )
        return { x: planetAnchor.x * ART_SCALE, y: planetAnchor.y * ART_SCALE }
      },
      clearLog: () => clearLog.map((r) => ({ ...r })),
      closeActors: () =>
        shownClose === null
          ? []
          : shownClose.actors.map((a) => ({ x: a.sx * ART_SCALE, y: a.sy * ART_SCALE, r: a.r * ART_SCALE, planet: a.planetIndex, moon: a.moonIndex, layer: a.layer })),
      selectionState: () => ({
        star: selection.id,
        following: selection.following,
        planet: planetSel?.index ?? null,
        moon: planetSel?.moon ?? null,
        name: planetSel?.name ?? null,
        zoom: camera.zoom,
      }),
      followProbe: (frames: number, mode: 'star' | 'planet' | 'galaxy'): Promise<ProbeStats> =>
        new Promise<ProbeStats>((resolve) => {
          if (mode === 'star') {
            planetSel = null
          }
          if (mode === 'galaxy') {
            const largest = [...galaxies.list].sort((a, b) => b.count - a.count)[0]
            if (largest !== undefined) {
              selectGalaxyUid(largest.uid)
              if (galaxySel !== null) {
                galaxySel.following = true
              }
            }
          }
          if (selection.id !== null && !selection.following) {
            selection.toggleFollow()
          }
          probe = { wanted: frames, mode, from: now() + PROBE_SETTLE_MS, samples: [], resolve }
        }),
      selectPlanet: (moon = false): string | null => {
        const frame = client.latest
        if (!frame || frame.epoch !== 'cosmos') {
          return null
        }
        const cx = camera.viewW / 2
        const cy = camera.viewH / 2
        const stars: { index: number; dist: number }[] = []
        for (let i = 0; i < frame.count; i++) {
          if (frame.kind[i] !== Kind.Star) {
            continue
          }
          const sx = camera.worldToScreenX(nearImage(frame.x[i], camera.x, frame.period)) - cx
          const sy = camera.worldToScreenY(nearImage(frame.y[i], camera.y, frame.period)) - cy
          stars.push({ index: i, dist: Math.hypot(sx, sy) })
        }
        stars.sort((a, b) => a.dist - b.dist)
        const candidates = stars.filter((c) => systemOfStar(params.seed, hostSystemId(frame, c.index)).planets.length > 0)
        if (candidates.length === 0) {
          return null
        }
        const pick = (): { index: number; planet: number } | null => {
          for (const c of candidates.slice(0, 20)) {
            const host = systemOfStar(params.seed, hostSystemId(frame, c.index))
            const k = moon
              ? host.planets.findIndex((p) => p.moons.length > 0)
              : host.planets.findIndex((p) => {
                  const st = worldStateOf(p, frame, c.index)
                  return isHabitable(st)
                })
            if (k >= 0) {
              return { index: c.index, planet: k }
            }
          }
          return null
        }
        const chosen = pick() ?? { index: candidates[0].index, planet: 0 }
        const starId = frame.id[chosen.index]
        const planet = hostAt(frame, chosen.index).planets[chosen.planet]
        if (planet === undefined || (moon && planet.moons.length === 0)) {
          return null
        }
        cancelMotion()
        rememberReturn()
        camera.x = nearImage(frame.x[chosen.index], camera.x, frame.period)
        camera.y = nearImage(frame.y[chosen.index], camera.y, frame.period)
        const frameSpec = systemOfStar(params.seed, hostSystemId(frame, chosen.index))
        camera.zoom = camera.systemFrameZoom(frameSpec)
        if (moon) {
          camera.zoom = Math.min(camera.maxZoom, Math.max(camera.zoom, zoomToRevealMoons(frameSpec, chosen.planet)))
        }
        if (moon) {
          selectMoon(starId, chosen.planet, 0)
        } else {
          selectPlanet(starId, chosen.planet, planet.name)
        }
        if (!selection.following) {
          selection.toggleFollow()
        }
        return moon ? planet.moons[0].name : planet.name
      },
      selectGalaxy: (uid?: number): string | null => {
        let largest: Galaxy | undefined
        for (const g of galaxies.list) {
          if (uid !== undefined ? g.uid === uid : largest === undefined || g.count > largest.count) {
            largest = g
          }
        }
        if (largest === undefined) {
          return null
        }
        cancelMotion()
        rememberReturn()
        camera.x = nearImage(largest.cx, camera.x, client.latest?.period ?? 0)
        camera.y = nearImage(largest.cy, camera.y, client.latest?.period ?? 0)
        camera.zoom = galaxyFitZoom(largest.radius)
        selectGalaxyUid(largest.uid)
        return largest.name
      },
    }
  }
  requestAnimationFrame(tick)
}

async function boot(): Promise<void> {
  const search = location.search
  const defaults = configUniverseDefaults()
  const failure = takeResumeFailure()
  if (failure !== null) {
    start({ kind: 'fresh', seed: failure.seed, options: failure.options }, { store: await openSaveStore(), notice: RESUME_FAILED_NOTICE })
    return
  }
  const params = parseParams(search, randomSeed)
  const options = optionsFromSearch(search, defaults)
  const store = await openSaveStore()
  const offer = saveOffer(search, readIndex(localIndexStorage()), defaults)
  if (offer === null) {
    start({ kind: 'fresh', seed: params.seed, options }, { store, notice: null })
    return
  }
  const loadable = isLoadable(offer)
  const stored = loadable && store !== null ? await store.get(offer.key).catch(() => undefined) : undefined
  const record = stored !== undefined && isReadableRecord(stored) ? stored : undefined
  if (loadable && record !== undefined) {
    const note = awayNote({
      nowMs: Date.now(),
      savedAt: record.savedAt,
      summary: record.summary,
      tally: record.page.away,
      stories: storiesSince(record.page.names, record.page.lastSeen.simTime),
      savedSpeed: record.page.view.speed,
    })
    const choice = await showWelcome(requireElement('ui'), { heading: note.heading, lines: note.lines, canContinue: true, seed: offer.seed })
    if (choice === 'continue') {
      start({ kind: 'resume', record }, { store, notice: null })
      return
    }
    start({ kind: 'fresh', seed: randomSeed(), options }, { store, notice: null })
    return
  }
  const lines = loadable
    ? ['This saved universe could not be read.']
    : ['This universe was made by an earlier version of Life-Born and cannot be reopened.']
  const view: WelcomeView = { heading: 'Welcome back', lines, canContinue: false, seed: offer.seed }
  const choice = await showWelcome(requireElement('ui'), view)
  if (choice === 'again') {
    start({ kind: 'fresh', seed: offer.seed, options: offer.options }, { store, notice: null })
    return
  }
  start({ kind: 'fresh', seed: randomSeed(), options }, { store, notice: null })
}

void boot()
