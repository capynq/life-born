import type { GalaxyTracker } from '../galaxies/tracker'
import type { NameBook } from '../names/book'
import type { BodyView } from '../render/view'
import type { BangFx } from '../render/bangFx'
import { AttachCarry, Camera, FollowCentre, FollowMemory, ViewGlide, type FlyEnv, type Point2 } from '../render/camera'
import type { CloseBody, CloseGlide, Stop } from '../render/closeup'
import type { CloseRigs, CloseScene } from '../render/closeScene'
import type { ViewFraming } from '../render/framing'
import type { Point } from '../render/planets'
import type { HabitabilityCache, HabitableHold, OverlayPrefs, WorldCandidate } from '../render/planetOverlay'
import type { Presenter } from '../render/present'
import type { SceneRenderer } from '../render/scene'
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
import type { Focus, FlightJob } from './focus'
import type { Markers } from './markers'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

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
  selector: SelectionControl
  lookup: WorldLookup
  markers: Markers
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
  currentStop: () => Stop
  inCloseLock: () => boolean
  syncMaxZoom: () => void
  cancelMotion: () => void
  startFlight: (next: FlightJob) => void
  startClose: (goal: CloseBody | null, toZoom: number, goalStop: Stop) => void
  arrive: (done: FlightJob) => void
  attachedKey: () => string
  resolveFocus: (focus: Focus, view: Positions, systemTime: number, out: Point2) => boolean
  followedFocus: () => Focus | null
  diveZoomOf: (focus: Focus) => number
  offScreenAt: (wx: number, wy: number) => boolean
  glidingToward: (at: number) => boolean
  buildCloseFocus: (frame: FrameData, view: BodyView, systemTime: number) => CloseScene | null
  updateParentMarker: () => void
  diveHint: () => void
}
