import { yearsPerSecondOf } from '../../speedLadder'
import type { SimClient } from '../../worker/client'

type Clock = Pick<SimClient, 'setSpeed' | 'setPace' | 'setRest' | 'runTo'>

/* The world's clock in Story: it belongs to the ship. The simulation forgets it with a reload, so it is told again. */
export class Tempo {
  constructor(private readonly client: Clock) {}

  /* The burst at its own pace: a second is one of the game's own. */
  plain(): void {
    this.client.setSpeed(1)
    this.client.setPace(1, false, true)
  }

  /* On to a year and no further, at so many of the game's own seconds in one. */
  toward(year: number, rate: number): void {
    this.client.runTo(year, yearsPerSecondOf(rate))
  }

  /* The years go by as fast as the machine makes them, on to `year`; a people that rises on `world` ends the run at its first villages. */
  sleep(year: number, world?: { sysId: number; slot: number }): void {
    this.client.runTo(year, undefined, world)
  }

  /* Near a star it goes almost as fast as hers: a year in a second. */
  rest(): void {
    this.plain()
    this.client.runTo(null)
    this.client.setRest(true)
  }
}
