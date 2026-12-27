import type { SimClient } from '../../worker/client'

type Clock = Pick<SimClient, 'setSpeed' | 'setPace' | 'setRest' | 'runTo'>

/* The world's clock in Story: it belongs to the ship. The simulation forgets it with a reload, so it is told again. */
export class Tempo {
  constructor(private readonly client: Clock) {}

  /* The world's clock stands still for as long as the game is held, whatever its pace. */
  hold(on: boolean): void {
    this.client.setSpeed(on ? 0 : 1)
  }

  /* The burst at its own pace: a second is one of the game's own. */
  plain(): void {
    this.client.setSpeed(1)
    this.client.setPace(1, false, true)
  }

  /* The years go by on to `year`, `rate` of them a second or as fast as the machine makes them; a people that rises on `world` ends the run at its first villages. */
  sleep(year: number, world?: { sysId: number; slot: number }, rate = Infinity): void {
    this.client.runTo(year, Number.isFinite(rate) ? rate : undefined, world)
  }

  /* Near a star it goes almost as fast as hers: a year in a second. */
  rest(): void {
    this.plain()
    this.client.runTo(null)
    this.client.setRest(true)
  }
}
