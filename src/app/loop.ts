import { describeFault, type Fault, type FaultInfo } from '../worker/fault'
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
/* How many different faults one step of the tick tells: a step whose words change every tick does not fill the console. */
const STEP_REPORTS = 3
const NO_RECORDS: TickContext['feedBatch'] = []

/* What the loop is built from: each phase names its own slice, and this is the union of them. */
export type FramePorts = CameraPhaseDeps & CardPhaseDeps & CensusPhaseDeps & DirectorPhaseDeps & DrawPhaseDeps & EventsPhaseDeps & GalaxyPhaseDeps & HoverPhaseDeps & HudPhaseDeps & SelectionPhaseDeps & ViewPhaseDeps & { now: () => number }

/* The per-frame orchestrator. Each call below is one step of the tick order in docs/frame-order.md; the steps hand values on through the one TickContext and must not be merged or reordered. Each step fails alone: the steps after it run, and only those that read what it did not write are left out of the tick. */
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
  private readonly told = new Map<string, Set<string>>()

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
      this.tell('tick', describeFault(error))
    } finally {
      requestAnimationFrame(this.step)
    }
  }

  private tick(): void {
    const c = this.ctx
    this.beginFrame(c)
    this.run('pollBang', () => this.events.pollBang(c))
    this.run('applyPendingSelect', () => this.events.applyPendingSelect())
    this.run('drainFeed', () => this.events.drainFeed(c))
    this.run('playEvents', () => this.events.playEvents(c))
    this.run('noteFeedRecords', () => this.events.noteFeedRecords(c))
    this.run('galaxy', () => this.galaxy.watch(c))
    const viewed = this.run('view', () => this.view.build(c))
    if (viewed) {
      this.run('settle', () => this.view.settle(c))
    }
    this.run('release', () => this.view.release())
    this.run('census', () => this.census.take(c))
    this.frameSteps(c, viewed)
    if (viewed) {
      this.drawSteps(c)
    }
    this.run('hud', () => this.hud.update(c))
    this.run('hudAfter', () => this.hud.after(c))
    this.run('director', () => this.director.step(c))
  }

  /* The steps that need a frame from the sim; those that read the view are left out of a tick that built none. */
  private frameSteps(c: TickContext, viewed: boolean): void {
    const frame = c.frame
    if (frame === null) {
      this.run('noFrame', () => this.hover.noFrame(c))
      return
    }
    this.run('systems', () => this.census.systems(c, frame))
    if (!viewed) {
      return
    }
    const resolved = this.run('resolve', () => this.selection.resolve(c, frame))
    this.run('syncZoom', () => this.camera.syncZoom())
    this.run('camera', () => this.camera.step(c, frame))
    if (resolved) {
      this.run('observe', () => this.selection.observe(c))
      this.run('card', () => this.card.show(c, frame))
    }
    this.run('sample', () => this.hover.sample(c, frame))
    this.run('hover', () => this.hover.hover(c, frame))
  }

  private drawSteps(c: TickContext): void {
    this.run('steer', () => this.draw.steer(c))
    const composed = this.run('compose', () => this.draw.compose(c))
    this.run('mark', () => this.draw.mark(c))
    /* Without a scene of this tick there is nothing to paint: the last tick's names halos the worker has back and stars of another view. */
    if (!composed) {
      return
    }
    this.run('draw', () => this.draw.draw(c))
    this.run('labels', () => this.draw.labels(c))
    this.run('present', () => this.draw.present())
  }

  private run(name: string, step: () => void): boolean {
    try {
      step()
      return true
    } catch (error) {
      this.tell(name, describeFault(error))
      return false
    }
  }

  private tell(name: string, info: FaultInfo): void {
    const told = this.told.get(name) ?? new Set<string>()
    if (told.size < STEP_REPORTS && !told.has(info.message)) {
      this.told.set(name, told.add(info.message))
      this.report({ where: 'page', ...info })
    }
  }

  private beginFrame(c: TickContext): void {
    const at = this.now()
    const elapsedMs = at - c.lastFrameMs
    c.at = at
    c.feedBatch = NO_RECORDS
    c.realTime = at / 1000
    c.elapsedMs = elapsedMs
    c.lastFrameMs = at
    if (elapsedMs > 0) {
      c.fps += (1000 / elapsedMs - c.fps) * FPS_SMOOTHING
    }
  }
}
