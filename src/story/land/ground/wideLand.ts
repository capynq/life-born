import { Landform, MID_X, MID_Y } from '../../../render/closer/land/landform'
import { HIGHER, WIDER } from './ground.constants'

const backX = (x: number): number => MID_X + (x - MID_X) / WIDER
const backY = (y: number): number => MID_Y + (y - MID_Y) / WIDER

/* The game's own land about a place, larger: for boots and not for streets. */
export class WideLand extends Landform {
  override water(x: number, y: number): number {
    return super.water(backX(x), backY(y)) + 0.03 * (this.noise.at(x / 4, y / 4) - 0.5)
  }

  override river(x: number, y: number): number {
    return super.river(backX(x), backY(y)) * WIDER
  }

  override height(x: number, y: number): number {
    return super.height(backX(x), backY(y)) * HIGHER
  }

  override wood(x: number, y: number): number {
    return super.wood(backX(x), backY(y))
  }

  override sandy(x: number, y: number): number {
    return super.sandy(backX(x), backY(y))
  }

  override cold(x: number, y: number): number {
    return super.cold(backX(x), backY(y))
  }
}
