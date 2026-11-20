import type { GalaxyTracker } from '../galaxies/tracker'
import type { NameBook, NameRecord } from '../names/book'
import type { PlanetSpec } from '../systems'
import type { PlanetState, StarLight } from '../systems'
import type { SystemSpec } from '../systems/types'
import type { BodyView } from '../render/view'
import type { BangFx } from '../render/bangFx'
import { AttachCarry, Camera, FollowCentre, FollowMemory, ViewGlide, type FlyEnv, type Point2 } from '../render/camera'
import type { CloseBody, CloseGlide, Stop, TipBody } from '../render/closeup'
import type { CloseRigs, CloseScene } from '../render/closeScene'
import type { ViewFraming } from '../render/framing'
import type { PickHit } from '../render/pick'
import type { Point } from '../render/planets'
import type { HabitabilityCache, HabitableHold, OverlayPrefs, WorldCandidate } from '../render/planetOverlay'
import type { Presenter } from '../render/present'
import type { BodyMarker, SceneRenderer } from '../render/scene'
import type { Breadcrumb } from '../ui/breadcrumb'
import type { CosmicCalendar } from '../ui/calendar'
import type { CloseHints } from '../ui/closeHints'
import type { ControlBar } from '../ui/controls'
import type { EventFeed } from '../ui/eventFeed'
import type { FateDirector, FateEndLatch } from '../ui/fate'
import type { FatePicker } from '../ui/fatePanels'
import type { GalaxyLabels } from '../ui/galaxyLabels'
import type { Hints } from '../ui/hints'
import type { Hud } from '../ui/hud'
import type { HudBoxes } from '../ui/hudBoxes'
import type { InfoCard } from '../ui/infoCard'
import type { Milestones } from '../ui/milestones'
import type { Onboarding } from '../ui/onboarding'
import type { StripSystem } from '../ui/planetStrip'
import type { RogueCauses } from '../ui/rogueCauses'
import type { Selection } from '../ui/selection'
import type { SpeedControl, SpeedLag } from '../ui/speed'
import type { SystemLabels } from '../ui/systemLabels'
import type { TitleCard } from '../ui/titleCard'
import type { PlanetToasts, ToastPolicy, ToastSink } from '../ui/toastPolicy'
import type { BodyTooltip } from '../ui/tooltip'
import type { YourStars } from '../ui/yourStars'
import type { SavePersistence } from '../save/persist'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import type { FrameIntake } from './frameIntake'
import type { FeedWiring } from './feedWiring'
import type { GalaxyWatch } from './galaxies'
import type { Naming } from './naming'
import type { Opening } from './opening'
import type { CrumbPort } from './ports'
import type { SettingsUi } from './settingsWiring'
import type { Focus, FlightJob, SelectionSnapshot } from './loopState'

type Positions = { count: number; id?: ArrayLike<number>; x: ArrayLike<number>; y: ArrayLike<number> }

/* Everything the frame loop's phases reach on the page: controllers by reference and the camera, selection and close-up routines still owned by main.ts. It is one flat port while those routines live in main; each phase names the slice it reads with `Pick`. */
export interface LoopDeps {
  canvas: HTMLCanvasElement
  cosmos: boolean
  params: { seed: number }
  client: SimClient
  intake: FrameIntake
  persist: SavePersistence
  camera: Camera
  scene: SceneRenderer
  presenter: Presenter
  framing: ViewFraming
  glide: ViewGlide
  closeGlide: CloseGlide
  closeRigs: CloseRigs
  followCentre: FollowCentre
  followMemory: FollowMemory
  attachCarry: AttachCarry
  selection: Selection
  card: InfoCard
  tooltip: BodyTooltip
  toasts: ToastSink
  hud: Hud
  hudBoxes: HudBoxes
  hints: Hints
  controls: ControlBar
  calendar: CosmicCalendar
  feed: EventFeed
  feedWiring: FeedWiring
  opening: Opening
  bangFx: BangFx
  fatePicker: FatePicker | null
  fateDirector: FateDirector
  fateEnd: FateEndLatch
  names: NameBook
  naming: Naming
  galaxies: GalaxyTracker
  galaxyWatch: GalaxyWatch
  galaxyLabels: GalaxyLabels
  systemLabels: SystemLabels
  habitability: HabitabilityCache
  worldCandidates: WorldCandidate[]
  nextHold: HabitableHold
  overlayPrefs: OverlayPrefs
  milestones: Milestones
  onboarding: Onboarding
  toastPolicy: ToastPolicy
  planetToasts: PlanetToasts
  titleCard: TitleCard
  breadcrumb: Breadcrumb
  yourStars: YourStars
  rogueCauses: RogueCauses
  closeHints: CloseHints
  settingsUi: SettingsUi
  speed: SpeedControl
  lag: SpeedLag
  crumbPort: CrumbPort
  closeFixed: Point2
  focusAt: Point
  flyGoal: Point2
  flyAnchor: Point2
  now: () => number
  darkMatter: () => boolean
  quiet: () => boolean
  selectGas: () => boolean
  artMin: () => number
  fitZoom: () => number
  viewMinPx: () => number
  flyEnv: () => FlyEnv
  selectStar: (id: number) => void
  clearSelection: (reason: string, before?: SelectionSnapshot) => void
  noteClear: (reason: string, before?: SelectionSnapshot) => void
  selectionSnapshot: () => SelectionSnapshot
  selectedStarIndex: () => number
  bodyOfSelection: () => CloseBody | null
  starOfSelection: () => TipBody | null
  endingOfSelection: () => string | undefined
  currentPlanetName: () => string
  currentStop: () => Stop
  inCloseLock: () => boolean
  syncMaxZoom: () => void
  cancelMotion: () => void
  startFlight: (next: FlightJob) => void
  startClose: (goal: CloseBody | null, toZoom: number, goalStop: Stop) => void
  arrive: (done: FlightJob) => void
  applyBody: (body: CloseBody) => void
  attachedKey: () => string
  bodyKey: (body: CloseBody) => string
  focusKeyOf: (focus: Focus) => string
  focusWorld: (body: CloseBody, view: Positions, systemTime: number, out: Point) => boolean
  resolveFocus: (focus: Focus, view: Positions, systemTime: number, out: Point2) => boolean
  followedFocus: () => Focus | null
  diveZoomOf: (focus: Focus) => number
  offScreenAt: (wx: number, wy: number) => boolean
  glidingToward: (at: number) => boolean
  buildCloseFocus: (frame: FrameData, view: BodyView, systemTime: number) => CloseScene | null
  updateParentMarker: () => void
  diveHint: () => void
  systemIdOfBody: (bodyId: number) => number
  hostSpecOf: (sysId: number, bodyId?: number) => SystemSpec
  hostLightOf: (frame: FrameData, index: number) => StarLight
  lightMassOf: (frame: FrameData, index: number) => number
  worldStateOf: (planet: PlanetSpec, frame: FrameData, index: number) => PlanetState
  siblingStrip: (frame: FrameData, index: number, host: SystemSpec, sysId: number, mask: number, cut: number, current: number) => StripSystem
  planetMarker: (view: BodyView, starIndex: number, starId: number, planetIndex: number, t: number, moonIndex?: number | null) => { marker: BodyMarker; planet: PlanetSpec; name: string }
  hitAt: (view: BodyView, frame: FrameData, ax: number, ay: number, at: number, time: number, touch?: boolean) => PickHit | null
  hoverOf: (frame: FrameData, index: number) => string
  stateOfStar: (rec: NameRecord) => string
  bodyMarker: (view: BodyView, index: number, realTime: number) => BodyMarker
}
