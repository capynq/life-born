import type { Fate } from '../features/fate'
import type { FrameData } from '../worker/protocol'
import { reloadWith } from '../save/persist'
import { isSlow } from './visualClock'
import { randomSeed } from '../save/startup'
import type { BangFx } from '../render/bangFx'
import type { SpeedControl } from '../ui/speed'
import { BangStage, rollKeyFrom } from './bangStage'
import { firstLightPose, type FirstLightMark } from '../render/opening'
import { takeCensus } from '../ui/census'
import { FateDirector, FateEndLatch, fateEndView, fateSearch, fateStatLines, restartSearch, type FateBeat, type PageEnd } from '../ui/fate'
import { FateClock } from '../ui/fateClock'
import { FinaleFlash } from '../ui/finaleFlash'
import { FatePicker, showFateEnd } from '../ui/fatePanels'
import { FirstLightSkipView } from '../ui/firstLightSkipView'
import { FirstLightSkip } from './firstLightSkip'
import { MessagePacer } from '../ui/messagePacer'
import { parseParams, withSeed } from '../ui/params'
import type { FirstKind } from '../ui/milestones'
import { countPlanets } from '../systems'
import { FinaleController } from './finaleController'
import { pageEndOf } from './finaleTiming'
import type { OpeningPort } from './ports'

const FIRST_LIGHT_IDLE_S = 10
const FIRST_LIGHT_ZOOM_IN = 1.25

export interface OpeningDeps {
  ui: HTMLElement
  skipParent: HTMLElement
  fate: Fate
  seed: number
  speed: Pick<SpeedControl, 'effective' | 'pickCount'>
  port: OpeningPort
  clock: HTMLElement
}

type FateKind = Parameters<FateDirector['onEvent']>[0]

export class Opening {
  readonly stage: BangStage
  readonly director: FateDirector
  readonly end: FateEndLatch
  readonly picker: FatePicker
  private readonly skip: { ctl: FirstLightSkip; view: FirstLightSkipView }
  readonly finale: FinaleController
  private readonly deps: OpeningDeps
  private readonly pacer: MessagePacer
  private firstLight: FirstLightMark | null = null

  constructor(deps: OpeningDeps) {
    this.deps = deps
    this.picker = new FatePicker(deps.ui, deps.fate, (chosen) => {
      reloadWith(fateSearch(location.search, chosen))
    })
    this.skip = this.skipOffer()
    this.director = new FateDirector(deps.fate)
    this.end = new FateEndLatch()
    this.finale = new FinaleController(deps.fate, deps.port, new FateClock(deps.clock, deps.ui), new FinaleFlash(deps.ui))
    this.pacer = new MessagePacer((messages) => {
      deps.port.toast(messages)
    })
    this.stage = new BangStage(rollKeyFrom(location.search), deps.speed, parseParams(location.search, () => 0).autobang)
  }

  get bang(): BangFx {
    return this.stage.fx
  }

  get busy(): boolean {
    return this.end.isOpen || this.finale.busy
  }

  darkAgesStep(darkAges: boolean, t: number | null): void {
    if (this.skip !== null) {
      this.skip.view.show(this.skip.ctl.step(darkAges, t))
    }
  }

  flyToMark = (): void => {
    if (this.firstLight !== null) {
      this.flyToFirstLight(this.firstLight.id, this.firstLight.x, this.firstLight.y)
    }
  }

  flyToFirst(kind: FirstKind): void {
    if (kind === 'star') {
      this.flyToMark()
    } else if (kind === 'galaxy') {
      const uid = this.deps.port.firstGalaxy()
      if (uid !== null) {
        this.deps.port.rideTo(uid)
      }
    } else if (kind === 'habitable') {
      this.deps.port.visitWorld()
    }
  }

  singularityDistance(ax: number, ay: number): number {
    const origin = this.deps.port.singularityAt()
    return Math.hypot(ax - origin.x, ay - origin.y)
  }

  noteFirstStar(id: number, x: number, y: number, time: number, realTime: number): void {
    this.firstLight = { id, born: realTime, x, y }
    if (realTime - this.deps.port.lastTouchAt() >= FIRST_LIGHT_IDLE_S) {
      this.flyToFirstLight(id, x, y, time)
    }
  }

  firstLightAt(realTime: number, view: Parameters<typeof firstLightPose>[2], period: number, camX: number, camY: number) {
    return firstLightPose(this.firstLight, realTime, view, period, camX, camY)
  }

  onEvent(kind: FateKind): void {
    this.applyBeat(this.director.onEvent(kind))
  }

  onFrame(frame: FrameData, at: number, realTime: number): void {
    const cap = this.director.onFrame(frame, this.deps.port.speed())
    if (cap !== null) {
      this.applyBeat(cap)
    }
    const end = frame.fateEnd ?? pageEndOf(this.deps.fate, frame.epochTime)
    if (this.end.observe(end) && end !== null) {
      this.deps.port.logEnd(end)
      this.deps.port.requestSave()
      this.showEnd(frame, end)
    }
    this.finale.step({ at, realTime, t: frame.epochTime, ended: this.end.ended, veiled: this.end.isOpen, slow: isSlow(frame), period: frame.period })
  }

  restingSpeed(current: number): number {
    return this.skip?.ctl.restingRate ?? current
  }

  private skipOffer(): { ctl: FirstLightSkip; view: FirstLightSkipView } {
    const { port } = this.deps
    const ctl = new FirstLightSkip({
      speed: () => port.speed(),
      rate: () => port.rate(),
      setRate: (rate) => {
        port.setRate(rate)
      },
    })
    return { ctl, view: new FirstLightSkipView(this.deps.skipParent, () => {
      ctl.begin()
    }) }
  }

  private flyToFirstLight(id: number, x: number, y: number, time?: number): void {
    const port = this.deps.port
    port.flyPlace(x, y, 'first-light', time, Math.min(port.maxZoom(), port.zoom() * FIRST_LIGHT_ZOOM_IN), id)
  }

  private applyBeat(beat: FateBeat): void {
    if (beat.messages.length > 0) {
      this.pacer.push(beat.messages)
    }
    if (beat.rate !== undefined) {
      this.finale.remember(this.deps.port.rate())
      this.deps.port.setRate(beat.rate)
    }
  }

  private showEnd(frame: FrameData, end: PageEnd): void {
    const pending = this.pacer.cancel()
    if (pending.length > 0) {
      this.deps.port.log(pending)
    }
    const census = takeCensus(frame)
    const stats = fateStatLines(frame.epochTime, census.stars, this.deps.port.galaxyCount(), countPlanets(frame, this.deps.seed))
    showFateEnd(
      this.deps.ui,
      fateEndView(end),
      stats,
      () => {
        reloadWith(restartSearch(withSeed(location.search, randomSeed()), this.deps.fate, this.finale.restoreRate))
      },
      () => {
        this.end.lookAround()
      },
    )
  }
}
