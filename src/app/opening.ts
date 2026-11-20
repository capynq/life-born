import type { Fate } from '../features/fate'
import { reloadWith } from '../save/persist'
import { randomSeed } from '../save/startup'
import { BangFx } from '../render/bangFx'
import { firstLightPose, type FirstLightMark } from '../render/opening'
import { takeCensus } from '../ui/census'
import { FateDirector, FateEndLatch, fateEndView, fateSearch, fateStatLines, type FateBeat } from '../ui/fate'
import { FatePicker, showFateEnd } from '../ui/fatePanels'
import { withSeed } from '../ui/params'
import type { TipLayer } from '../ui/tooltip'
import { countPlanets } from '../systems'
import type { FrameData } from '../worker/protocol'
import type { OpeningPort } from './ports'

const FIRST_LIGHT_IDLE_S = 10
const FIRST_LIGHT_ZOOM_IN = 1.25

export interface OpeningDeps {
  ui: HTMLElement
  tips: TipLayer
  cosmos: boolean
  fate: Fate
  seed: number
  reducedMotion: boolean
  port: OpeningPort
}

type FateKind = Parameters<FateDirector['onEvent']>[0]

export class Opening {
  readonly bang: BangFx
  readonly director: FateDirector
  readonly end: FateEndLatch
  readonly picker: FatePicker | null
  private readonly deps: OpeningDeps
  private firstLight: FirstLightMark | null = null

  constructor(deps: OpeningDeps) {
    this.deps = deps
    this.picker = deps.cosmos
      ? new FatePicker(deps.ui, deps.fate, deps.tips, (chosen) => {
          reloadWith(fateSearch(location.search, chosen))
        })
      : null
    this.director = new FateDirector(deps.fate)
    this.end = new FateEndLatch()
    this.bang = new BangFx(deps.reducedMotion)
    this.bang.setCosmos(deps.cosmos)
  }

  flyToMark = (): void => {
    if (this.firstLight !== null) {
      this.flyToFirstLight(this.firstLight.x, this.firstLight.y)
    }
  }

  singularityDistance(ax: number, ay: number): number {
    const origin = this.deps.port.singularityAt()
    return Math.hypot(ax - origin.x, ay - origin.y)
  }

  noteFirstStar(id: number, x: number, y: number, time: number, realTime: number): void {
    this.firstLight = { id, born: realTime, x, y }
    if (realTime - this.deps.port.lastTouchAt() >= FIRST_LIGHT_IDLE_S) {
      this.flyToFirstLight(x, y, time)
    }
  }

  firstLightAt(realTime: number, frame: Parameters<typeof firstLightPose>[2], camX: number, camY: number) {
    return firstLightPose(this.firstLight, realTime, frame, camX, camY)
  }

  onEvent(kind: FateKind): void {
    this.applyBeat(this.director.onEvent(kind))
  }

  onFrame(frame: FrameData): void {
    const cap = this.director.onFrame(frame, this.deps.port.speed())
    if (cap !== null) {
      this.applyBeat(cap)
    }
    if (this.end.observe(frame.fateEnd)) {
      this.deps.port.requestSave()
      this.showEnd(frame)
    }
  }

  private flyToFirstLight(x: number, y: number, time?: number): void {
    const port = this.deps.port
    port.flyPlace(x, y, 'first-light', time, Math.min(port.maxZoom(), port.zoom() * FIRST_LIGHT_ZOOM_IN))
  }

  private applyBeat(beat: FateBeat): void {
    if (beat.messages.length > 0) {
      this.deps.port.toast(beat.messages)
    }
    if (beat.rate !== undefined) {
      this.deps.port.setRate(beat.rate)
    }
  }

  private showEnd(frame: FrameData): void {
    const end = frame.fateEnd
    if (end === null) {
      return
    }
    const census = takeCensus(frame)
    const stats = fateStatLines(frame.epochTime, census.stars, this.deps.port.galaxyCount(), countPlanets(frame, this.deps.seed))
    showFateEnd(
      this.deps.ui,
      fateEndView(end),
      stats,
      () => {
        reloadWith(fateSearch(withSeed(location.search, randomSeed()), this.deps.fate))
      },
      () => {
        this.end.lookAround()
      },
    )
  }
}
