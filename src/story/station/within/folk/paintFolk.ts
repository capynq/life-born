import { BAYER, clamp } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { Puppet } from '../../../land/near/figure/puppet'
import type { Dyes } from '../../look/yard/inks'
import { SWEEP } from '../rooms.constants'
import type { Dweller } from './dweller'
import { Figure, type Seen } from './figure'
import { COVER, NIGHT, PASSES, PUFF, SHEET, TILTS } from './folk.constants'

const SUN = { x: -0.2, u: 0.62, d: 0.76 }

/* Those who live there, each drawn anew in every picture. */
export class FolkView {
  private readonly puppet = new Puppet()
  private readonly figure = new Figure()
  private readonly seen: Partial<Seen> = {}

  constructor(private readonly dyes: Dyes) {}

  /* `front`: up to where the wall is open; `light`: how bright it is where he is. */
  paint(s: Screen, X: number, Y: number, q: Dweller, front: number, light: number): void {
    const { puppet: k } = this
    const [x, y] = [X + Math.round(q.x + q.aside), Y + Math.round(q.y - q.lift - q.pose.rise - q.back * PASSES.back)]
    const share = clamp((front - q.x) / SWEEP.soft)
    if (share === 0 || x < -SHEET.wide || x > s.w + SHEET.wide) {
      return
    }
    k.begin(1, SHEET.wide, SHEET.high, SHEET.low, SUN)
    this.figure.draw(k, q.seen(this.seen as Seen))
    if (light < 1) {
      k.light(NIGHT.ink, NIGHT.much * (1 - light))
    }
    if (Math.abs(q.tilt) > 0.03) {
      this.leans(s, x, y, q)
    } else {
      this.lays(s, x, y, share)
    }
    if (q.act === 'sleep') {
      this.cover(s, x, y, q, share * q.pose.lies)
    }
    if (q.shows > 0) {
      this.asks(s, x, y - 29, q.asks)
    }
  }

  private lays(s: Screen, x: number, y: number, share: number): void {
    const { cells, w, left, top, box: { i0, i1, j0, j1 } } = this.puppet
    for (let j = Math.max(j0, -y - top); j < Math.min(j1, s.h - y - top); j++) {
      for (let i = Math.max(i0, -x - left); i < Math.min(i1, s.w - x - left); i++) {
        const c = cells[j * w + i]
        const [px, py] = [x + left + i, y + top + j]
        if (c !== 0 && (share >= 1 || BAYER[((py & 3) << 2) | (px & 3)] < share)) {
          s.px32[py * s.w + px] = c
        }
      }
    }
  }

  /* The same, over to one side: about the hands of one who holds on, else about the middle. */
  private leans(s: Screen, x: number, y: number, { tilt, act }: Dweller): void {
    const { cells, w, left, top, box: { i0, i1, j0, j1 } } = this.puppet
    const at = act === 'play' ? TILTS.middle : TILTS.hands
    const [c, n] = [Math.cos(tilt), Math.sin(tilt)]
    for (let j = -TILTS.far; j <= TILTS.far; j++) {
      for (let i = -TILTS.far; i <= TILTS.far; i++) {
        const [u, v] = [Math.floor(i * c + j * n + 0.5) - left, Math.floor(-i * n + j * c - at + 0.5) - top]
        const [px, py] = [x + i, y - at + j]
        if (u < i0 || u >= i1 || v < j0 || v >= j1 || px < 0 || px >= s.w || py < 0 || py >= s.h) {
          continue
        }
        const ink = cells[v * w + u]
        if (ink !== 0) {
          s.px32[py * s.w + px] = ink
        }
      }
    }
  }

  /* The blanket that goes up and down with his breath, and what rises from one who dreams. */
  private cover(s: Screen, x: number, y: number, { t, id }: Dweller, a: number): void {
    const breath = Math.sin(t * 1.5 + id)
    for (let i = 0; i < COVER.long; i++) {
      const high = COVER.high + (i > 1 && i < 9 ? breath * 0.7 : 0) - (i < 2 ? 1 : 0)
      for (let j = 0; j < Math.round(high); j++) {
        s.ink(x - 3 + i, y + 1 - j, j > high - 2 ? this.dyes.pale : (i & 3) === 0 ? this.dyes.deep : this.dyes.mid, a)
      }
    }
    for (let k = 0; k < 2; k++) {
      const q = (t / COVER.every + k * 0.5) % 1
      const [i, j] = [x - 6 + Math.round(Math.sin(q * 5 + k) * 2 + q * 5), y - 7 - Math.round(q * 13)]
      for (const [u, v] of [[0, 0], [1, 0], [2, 0], [1, 1], [0, 2], [1, 2], [2, 2]]) {
        s.ink(i + u, j + v, PUFF, a * 0.7 * Math.sin(q * Math.PI))
      }
    }
  }

  /* What he would like, in a bubble over his head. */
  private asks(s: Screen, x: number, y: number, a: number): void {
    for (let j = -6; j <= 6; j++) {
      for (let i = -7; i <= 7; i++) {
        const far = Math.hypot(i * 0.86, j)
        if (far < 6.4) {
          s.ink(x + i, y + j, far > 5.3 ? this.dyes.mid : [244, 246, 252], a)
        }
      }
    }
    s.ink(x, y + 7, this.dyes.mid, a)
    s.ink(x, y + 9, this.dyes.mid, a)
    paintFruit(s, x, y + 1, a)
  }
}

export function paintFruit(s: Screen, x: number, y: number, a: number): void {
  for (let j = -2; j <= 2; j++) {
    for (let i = -2; i <= 2; i++) {
      if (Math.abs(i) + Math.abs(j) < 4) {
        s.ink(x + i, y + j, i < 0 && j < 0 ? [255, 214, 120] : i + j > 1 ? [206, 92, 44] : [246, 146, 58], a)
      }
    }
  }
  s.ink(x, y - 3, [96, 150, 78], a)
  s.ink(x + 1, y - 4, [130, 190, 92], a)
  s.ink(x + 2, y - 4, [130, 190, 92], a)
}
