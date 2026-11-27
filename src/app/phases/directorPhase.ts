import type { CloseUp } from '../closeUp'
import type { IdleTour } from '../idleTour'
import type { PaceControl } from '../paceControl'
import type { Opening } from '../opening'
import type { SelectionControl } from '../selectionControl'
import type { TickContext } from '../tickContext'
import type { FloatingPanels } from '../../ui/panels'
import type { SpeedControl } from '../../ui/speed'
import type { HelpOverlay } from '../../ui/help'
import type { CivPage } from '../civWiring'

export interface DirectorPhaseDeps {
  tour: Pick<IdleTour, 'tick'>
  pace: Pick<PaceControl, 'step'>
  closeUp: Pick<CloseUp, 'stop' | 'traveling'>
  opening: Pick<Opening, 'busy'>
  floating: Pick<FloatingPanels, 'anyOpen'>
  help: Pick<HelpOverlay, 'isOpen'>
  speed: Pick<SpeedControl, 'paused'>
  selector: Pick<SelectionControl, 'snapshot'>
  civPage: Pick<CivPage, 'asking' | 'watchActive'>
}

/* Runs last in the tick, after the HUD, so a flight it starts is first applied by the next tick's camera step. */
export class DirectorPhase {
  private readonly d: DirectorPhaseDeps

  constructor(deps: DirectorPhaseDeps) {
    this.d = deps
  }

  step(c: TickContext): void {
    const { tour, pace, closeUp, opening, floating, help, speed, selector, civPage } = this.d
    const gate = civPage.asking || civPage.watchActive || c.frame === null || c.frame.epoch === 'singularity' || closeUp.stop() !== 'system' || closeUp.traveling || opening.busy || speed.paused || floating.anyOpen || help.isOpen
    pace.step(c.frame !== null && c.frame.epoch === 'cosmos')
    tour.tick({ at: c.at, simTime: c.frame?.time ?? 0, gate, following: selector.snapshot().following })
  }
}
