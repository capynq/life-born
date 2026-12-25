import { clamp, mix } from '../../base/math'
import { EYES, NEAR } from './view.constants'

interface Who { x: number; y: number; inside: boolean; lost: boolean }

const soft = (f: number): number => f * f * (3 - 2 * f)

/* From where one sees the station: from afar outside, twice as near inside. */
export class Eyes {
  /* What stands in the middle of the picture. */
  x: number = EYES.x
  y: number = EYES.y
  z = 1
  /* How far one has come in, 0 to 1. */
  private near = 0
  private come = 0
  private readonly out = { x: EYES.x as number, y: EYES.y as number }
  private readonly within = { x: NEAR.x as number, y: NEAR.y as number }

  /* `calm`: it goes from the one to the other at a stroke. */
  constructor(private readonly calm: boolean) {}

  /* All at once, for one who starts there. */
  begin(who: Who): void {
    Object.assign(this.out, { x: EYES.x, y: EYES.y })
    this.near = who.inside ? 1 : 0
    this.step(9, who, 720, 450)
  }

  step(dt: number, who: Who, w: number, h: number): void {
    this.near = clamp(this.near + (who.inside ? dt : -dt) / NEAR.overS)
    this.come = !this.calm ? soft(this.near) : this.near === 0 || this.near === 1 ? this.near : this.come
    const f = this.come
    this.z = NEAR.z ** f
    const { out, within } = this
    const [sx, sy] = who.lost ? [0, 0] : [w * EYES.side, h * EYES.up]
    const k = 1 - Math.exp(-dt * (who.lost ? EYES.lost : EYES.eager))
    out.x += (clamp(EYES.x, who.x - sx, who.x + sx) - out.x) * k
    out.y += (clamp(EYES.y, who.y - sy, who.y + sy) - out.y) * k
    if (who.inside) {
      const q = 1 - Math.exp(-dt * NEAR.eager)
      within.x += (mix(NEAR.x, who.x, NEAR.follow) - within.x) * q
      within.y += (mix(NEAR.y, who.y, 0.2) - within.y) * q
    }
    this.x = mix(out.x, within.x, f)
    this.y = mix(out.y, within.y, f)
  }

  /* The station's place at the picture's left and upper edge, on whole cells of the picture. */
  left(w: number): number {
    return Math.round((this.x - w / 2 / this.z) * this.z) / this.z
  }

  top(h: number): number {
    return Math.round((this.y - h / 2 / this.z) * this.z) / this.z
  }
}
