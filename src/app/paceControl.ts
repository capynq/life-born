import { RUNG_SCALE, type Rung } from '../worker/pace'
import { parseRung } from '../ui/params'
import type { SimClient } from '../worker/client'
import type { IdleTour } from './idleTour'
import type { Opening } from './opening'

export const SLOWER_DWELL_MS = 1000

const ORDER: Readonly<Record<Rung, number>> = { cosmic: 0, galaxy: 1, system: 2, world: 3 }

export interface PaceControlDeps {
  send(scale: number): void
  /* The rung the held focus asks for; the real resolver (civilisations alive at the focus, an open ask) comes with LB-9. */
  wish(): Rung
  /* True while a tour or a finale drives the camera: nothing the player did not hold may slow the clock. */
  autopilot(): boolean
}

/* Turns the held focus into a pace for the worker. Slowing needs the wish to hold for a dwell; speeding up is at once. A forced rung (the `rung=` dev param, `__lifeborn.setRung`) replaces the wish, but never before the universe has left the bang: a step is 25.7 h of wall time at the world rung, and the bang is a step-keyed command. */
export class PaceControl {
  private rung: Rung = 'cosmic'
  private forced: Rung | null
  private wished: Rung = 'cosmic'
  private wishedAt = 0
  private sent = RUNG_SCALE.cosmic

  constructor(
    private readonly deps: PaceControlDeps,
    forced: Rung | null = null,
  ) {
    this.forced = forced
  }

  get current(): Rung {
    return this.rung
  }

  force(rung: Rung | null): void {
    this.forced = rung
  }

  step(at: number, banged: boolean): void {
    const target = this.targetOf(at, banged)
    this.rung = target
    const scale = RUNG_SCALE[target]
    if (scale !== this.sent) {
      this.sent = scale
      this.deps.send(scale)
    }
  }

  private targetOf(at: number, banged: boolean): Rung {
    if (!banged) {
      return 'cosmic'
    }
    if (this.forced !== null) {
      return this.forced
    }
    const wish = this.deps.autopilot() ? 'cosmic' : this.deps.wish()
    if (wish !== this.wished) {
      this.wished = wish
      this.wishedAt = at
    }
    if (ORDER[wish] <= ORDER[this.rung]) {
      return wish
    }
    return at - this.wishedAt >= SLOWER_DWELL_MS ? wish : this.rung
  }
}

/* The page's pace: nothing yet asks for a rung below cosmic except the dev param, so in the game the clock stays at the cosmic rung until LB-9 gives `wish` its civilisations. */
export function createPace(client: Pick<SimClient, 'setPace'>, tour: Pick<IdleTour, 'autopilot'>, opening: Pick<Opening, 'busy'>, search: string): PaceControl {
  return new PaceControl({ send: (scale) => client.setPace(scale), wish: () => 'cosmic', autopilot: () => tour.autopilot || opening.busy }, parseRung(search))
}
