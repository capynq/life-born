import { afloat, type Body } from '../walk/body'
import type { Solid } from '../walk/solid'
import { LEAP } from '../walk/walk.constants'
import { AFLOAT, BOOTS } from './weight.constants'

/* What the place he is in does to his leaps, and how he goes on where nothing draws him. */
export class Float {
  /* What his jets blow just now, each way -1 to 1. */
  readonly jets = { x: 0, y: 0 }
  /* For how long he has hung there and done nothing. */
  private idleS = 0

  constructor(private readonly on: Solid, private readonly body: Body) {}

  /* How far from straight up a key sends him: where he weighs nothing he skims along the hull. */
  get lean(): number {
    return this.weight === 'none' ? AFLOAT.lean : LEAP.lean
  }

  /* Where a place has all its weight nothing sets him free. */
  get frees(): boolean {
    return this.weight !== 'full'
  }

  private get weight(): ReturnType<Solid['weightAt']> {
    return this.on.weightAt(this.body.x, this.body.y - 8)
  }

  /* How long he has for one turn over himself when he leaps up so fast. */
  overS(vy: number): number {
    const { on, body: { x, y, bare = false } } = this
    if (afloat(on, this.body) && vy * vy > 2 * BOOTS.pull * BOOTS.reach) {
      return AFLOAT.turnS
    }
    return Math.min(bare ? AFLOAT.turnS : Infinity, Math.max(1.4, (-2 * vy) / Math.max(6, on.drawAt(x, y, bare))))
  }

  /* His leap is over, and no key makes it harder any more. */
  spent({ vx, vy }: Body): boolean {
    return afloat(this.on, this.body) ? vy > 0 || Math.hypot(vx, vy) < LEAP.least / 2 : vy > -LEAP.least / 2
  }

  /* He hangs out there, asks nothing of his jets and gets nowhere: true once that is too long. */
  hangs(dt: number): boolean {
    const { on, body, jets } = this
    const idle = afloat(on, body) && !on.holds(body) && jets.x === 0 && jets.y === 0 && Math.hypot(body.vx, body.vy) < AFLOAT.idles
    this.idleS = idle ? this.idleS + dt : 0
    return this.idleS > AFLOAT.hangsS
  }
}
