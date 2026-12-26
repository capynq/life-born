import { clamp, TAU } from '../../base/math'
import type { Screen } from '../../base/screen'
import { BACK, EMPTY, GOLD, GROWTHS } from '../../grow/grow.constants'
import type { Grown } from '../../grow/grown'
import { paintMissing, paintPiece } from '../../grow/paintPiece'
import type { Lore } from '../../lore/lore'
import { FINDS } from '../map.constants'

const { piece: PIECE, finds: ALL } = GROWTHS.jump
const PALE = [255, 255, 240] as const

/* What bars the leap: the place of her heart, and round it a mark for each find it takes. Those she made since she last looked light up before his eyes. */
export class HeartRing {
  private readonly was: number
  private t = 0
  private kept = false

  constructor(private readonly grown: Pick<Grown, 'owns'>, private readonly lore: Pick<Lore, 'finds' | 'times' | 'did'>) {
    this.was = Math.min(ALL, lore.times(FINDS.act))
  }

  private get now(): number {
    return Math.min(ALL, this.lore.finds)
  }

  /* Once she is seen. */
  step(dt: number): void {
    this.t += dt
    const { was, now, lore } = this
    if (!this.kept && this.t > FINDS.waits + (now - was) * FINDS.next) {
      this.kept = true
      for (let k = was; k < now; k++) {
        lore.did(FINDS.act)
      }
    }
  }

  /* How far the `k`th is lit, and how it glows from having come just now. */
  mark(k: number): { lit: number; hot: number } {
    const { was, now, t } = this
    if (k >= now) {
      return { lit: 0, hot: 0 }
    }
    const since = k < was ? Infinity : t - FINDS.waits - (k - was) * FINDS.next
    return { lit: clamp(since / FINDS.comes), hot: since > 0 && since < FINDS.lasts ? Math.sin((since / FINDS.lasts) * Math.PI) : 0 }
  }

  paint(s: Screen, x: number, y: number, a: number): void {
    if (this.grown.owns(PIECE)) {
      paintPiece(s, PIECE, x, y + 3, this.t)
    } else {
      paintMissing(s, PIECE, x, y, GOLD, a)
    }
    for (let k = 0; k < ALL; k++) {
      const b = (k / ALL) * TAU - TAU / 4
      this.dot(s, Math.round(x + Math.cos(b) * FINDS.r), Math.round(y + Math.sin(b) * FINDS.r), this.mark(k), a)
    }
  }

  private dot(s: Screen, x: number, y: number, { lit, hot }: { lit: number; hot: number }, a: number): void {
    for (let j = -2; j <= 2; j++) {
      for (let i = -2; i <= 2; i++) {
        const d = Math.abs(i) + Math.abs(j)
        if (d <= 2) {
          s.ink(x + i, y + j, d === 2 ? BACK : EMPTY, a * (d === 2 ? 0.8 : d === 0 ? 0 : FINDS.dull))
        }
        if (d <= 1 && lit > 0) {
          s.ink(x + i, y + j, d === 0 ? PALE : GOLD, a * lit)
        }
      }
    }
    if (hot > 0) {
      s.glow(x, y, FINDS.glow, GOLD, hot * a, 4)
    }
  }
}
