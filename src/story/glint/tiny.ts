import type { Sheet } from '../globes/globeClient'
import { globeTime, type World } from '../system/storySystem'
import { TINY } from './glint.constants'
import type { GlintPorts } from './onWorld'

/* A world as small as it goes into an empty socket, in its own colours: asked for until it is made, then kept. */
export class Tiny {
  private kept: Sheet | null = null

  constructor(private readonly ports: GlintPorts) {}

  of(w: World | null, nowS: number): Sheet | null {
    const { flight, globes, since } = this.ports
    if (w === null || this.kept !== null) {
      return this.kept
    }
    const sheet = globes.world(w.id, TINY, Math.atan2(-w.y, -w.x), globeTime(since, flight.t), nowS, true)
    if (sheet?.made === true && sheet.r === TINY) {
      this.kept = { ...sheet, cells: sheet.cells.slice(0, sheet.size * sheet.size) }
    }
    return this.kept
  }
}
