import { describeFault, type Fault } from '../worker/fault'
import { reportFault } from './faults'
import { TickContext } from './tickContext'
import { CameraPhase, type CameraPhaseDeps } from './phases/cameraPhase'
import { CardPhase, type CardPhaseDeps } from './phases/cardPhase'
import { CensusPhase, type CensusPhaseDeps } from './phases/censusPhase'
import { DirectorPhase, type DirectorPhaseDeps } from './phases/directorPhase'
import { DrawPhase, type DrawPhaseDeps } from './phases/drawPhase'
import { EventsPhase, type EventsPhaseDeps } from './phases/eventsPhase'
import { GalaxyPhase, type GalaxyPhaseDeps } from './phases/galaxyPhase'
import { HoverPhase, type HoverPhaseDeps } from './phases/hoverPhase'
import { HudPhase, type HudPhaseDeps } from './phases/hudPhase'
import { SelectionPhase, type SelectionPhaseDeps } from './phases/selectionPhase'
import { ViewPhase, type ViewPhaseDeps } from './phases/viewPhase'

const FPS_SMOOTHING = 0.1

/* What the loop is built from: each phase names its own slice, and this is the union of them. */
export type FramePorts = CameraPhaseDeps & CardPhaseDeps & CensusPhaseDeps & DirectorPhaseDeps & DrawPhaseDeps & EventsPhaseDeps & GalaxyPhaseDeps & HoverPhaseDeps & HudPhaseDeps & SelectionPhaseDeps & ViewPhaseDeps & { now: () => number }

/* The per-frame orchestrator. Each call below is one step of the tick order in docs/frame-order.md; the steps hand values on through the one TickContext and must not be merged or reordered. */
export class FrameLoop {
  private readonly ctx = new TickContext()
  private readonly now: () => number
  private readonly events: EventsPhase
  private readonly galaxy: GalaxyPhase
  private readonly view: ViewPhase
  private readonly census: CensusPhase
  private readonly selection: SelectionPhase
  private readonly camera: CameraPhase
  private readonly card: CardPhase
  private readonly hover: HoverPhase
  private readonly draw: DrawPhase
  private readonly hud: HudPhase
  private readonly director: DirectorPhase
  private readonly report: (fault: Fault) => void

  constructor(deps: FramePorts, report: (fault: Fault) => void = reportFault) {
    this.now = deps.now
    this.report = report
    this.events = new EventsPhase(deps)
    this.galaxy = new GalaxyPhase(deps)
    this.view = new ViewPhase(deps)
    this.census = new CensusPhase(deps)
    this.selection = new SelectionPhase(deps)
    this.camera = new CameraPhase(deps)
    this.card = new CardPhase(deps)
    this.hover = new HoverPhase(deps)
    this.draw = new DrawPhase(deps)
    this.hud = new HudPhase(deps)
    this.director = new DirectorPhase(deps)
  }

  start(): void {
    requestAnimationFrame(this.step)
  }

  drawTimes(): number[] {
    return this.draw.drawSamples.slice()
  }

  visual(): { systemTime: number; spin: number } {
    return { systemTime: this.ctx.systemTime, spin: this.ctx.spin }
  }

  private readonly step = (): void => {
    try {
      this.tick()
    } catch (error) {
      this.report({ where: 'page', ...describeFault(error) })
    } finally {
      requestAnimationFrame(this.step)
    }
  }

  private tick(): void {
    const c = this.ctx
    this.beginFrame(c)
    this.events.pollBang(c)
    this.events.applyPendingSelect()
    this.events.drainFeed(c)
    this.events.playEvents(c)
    this.events.noteFeedRecords(c)
    this.galaxy.watch(c)
    this.view.build(c)
    this.view.settle(c)
    this.census.take(c)
    const frame = c.frame
    if (frame !== null) {
      this.census.systems(c, frame)
      this.selection.resolve(c, frame)
      this.camera.syncZoom()
      this.camera.step(c, frame)
      this.selection.observe(c)
      this.card.show(c, frame)
      this.hover.sample(c, frame)
      this.hover.hover(c, frame)
    } else {
      this.hover.noFrame(c)
    }
    this.draw.steer(c)
    this.draw.compose(c)
    this.draw.mark(c)
    this.draw.draw(c)
    this.draw.labels(c)
    this.draw.present()
    this.hud.update(c)
    this.hud.after(c)
    this.director.step(c)
  }

  private beginFrame(c: TickContext): void {
    const at = this.now()
    const elapsedMs = at - c.lastFrameMs
    c.at = at
    c.realTime = at / 1000
    c.elapsedMs = elapsedMs
    c.lastFrameMs = at
    if (elapsedMs > 0) {
      c.fps += (1000 / elapsedMs - c.fps) * FPS_SMOOTHING
    }
  }
}
