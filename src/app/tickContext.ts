import type { SceneState, BodyMarker } from '../render/scene'
import type { CloseScene } from '../render/closeScene'
import type { BodyView } from '../render/view'
import type { Galaxy } from '../galaxies/tracker'
import type { HaloRow } from '../galaxies/haloRows'
import type { LiveGalaxy } from '../galaxies/measure'
import type { Census } from '../ui/census'
import type { SelectionStatus } from '../ui/selection'
import type { FeedRecord } from '../worker/feed'
import type { FrameData } from '../worker/protocol'
import type { HintLine } from '../ui/onboarding'
import { EMPTY_VIEW } from './frameIntake'

/* The values one tick hands from phase to phase. One instance lives for the page; every field a phase reads is written by an earlier phase of the same tick (see docs/frame-order.md), except the persistent block, which carries over between ticks. */
export class TickContext {
  lastFrameMs = performance.now()
  fps = 60
  planetCount = 0
  moonCount = 0
  rogueCount = 0
  nextPlanetCountMs = 0
  /* A tick has had a universe to show. */
  landed = false
  /* See arrival.constants.ts; 0 once the page is whole, and always for a new universe (docs/frame-order.md, N18). */
  arriving = 0

  at = 0
  realTime = 0
  elapsedMs = 0
  feedBatch: readonly FeedRecord[] = []
  frame: FrameData | null = null
  epoch: SceneState['epoch'] = 'singularity'
  haloRows: HaloRow[] = []
  trackedGalaxy: Galaxy | undefined = undefined
  galaxyNow: LiveGalaxy | null = null
  view: BodyView = EMPTY_VIEW
  systemTime = 0
  worldYears = 0
  spin = 0
  renderAlpha = 1
  galaxiesImaged: readonly Galaxy[] = []
  census: Census = { stars: 0, remnants: 0, giant: false }
  starCount = 0
  systemAlpha = 0
  overSingularity = false
  focusFact: string | undefined = undefined
  index = -1
  status: SelectionStatus = 'none'
  selected: BodyMarker | undefined = undefined
  hover: BodyMarker | undefined = undefined
  /* The star under the pointer (a planet's or moon's own star), by its index in the view, -1 for none. */
  hoverIndex = -1
  labelStarId: number | undefined = undefined
  closeScene: CloseScene | null = null
  cosmicOn = false
  darkLine: HintLine | null = null
  sceneState: SceneState = { epoch: 'singularity', time: 0, realTime: 0, showDarkMatter: false }
}
