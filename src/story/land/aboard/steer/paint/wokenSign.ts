import { clamp } from '../../../../base/math'
import type { Screen } from '../../../../base/screen'
import type { Spot } from '../../../../danger/lean'
import type { Sheet } from '../../../../globes/globeClient'
import { paintBack } from '../../../../hints/paintHints'
import { paintFace } from '../../../view/face'
import { HERE } from '../night'
import { WOKEN } from '../steer.constants'
import type { Woke } from '../watchman'
import { paintGlyph, sizeOf } from './glyph'
import { SIGN, TINT } from './panel.constants'
import { AGES_SEEN, ARROW, COMING, type Glyph } from './signs.constants'

/* The picture of a world of this star by its slot. */
export type Globe = (slot: number, r: number) => Sheet | null

/* What woke him, as he sees it beside her: what it is, and which world, where it is not the one he lies on; where they went, if they went. */
export class WokenSign {
  private woke: Woke | null = null
  private age = Infinity
  /* On which side of her it is where there is no room over her: the picture's middle is there. */
  private side = 1

  get left(): boolean {
    return this.age < WOKEN.looks
  }

  /* Where on the ground one looks for it. */
  get at(): Woke['at'] {
    return this.left ? this.woke?.at : undefined
  }

  step(dt: number, woke: Woke | null, asleep: boolean): void {
    if (woke !== this.woke) {
      this.woke = woke
      this.age = 0
    }
    this.age = asleep || woke === null ? Infinity : this.age + dt
  }

  /* He goes, and what he saw of it goes too: at the most it still fades. */
  leave(dt: number): void {
    this.age = Math.max(this.age, WOKEN.looks - Math.min(this.age, SIGN.comes)) + dt
  }

  drop(): void {
    this.woke = null
    this.age = Infinity
  }

  /* `ship` is her middle in the picture. */
  paint(p: Screen, ship: Spot, globe: Globe): void {
    const { woke, age } = this
    if (woke === null || !this.left) {
      return
    }
    const a = Math.min(1, age / SIGN.comes, (WOKEN.looks - age) / SIGN.comes)
    const glyph = woke.what === 'age' ? AGES_SEEN[woke.age] : COMING[woke.what]
    const parts: (Glyph | number)[] = woke.slot === HERE ? [glyph] : [woke.slot, glyph]
    if (woke.what === 'ends') {
      parts.push(ARROW, COMING.dark)
    }
    if (woke.to !== undefined) {
      parts.push(ARROW, woke.to)
    }
    const { rim, gap, scale, globe: r } = SIGN
    const wideOf = (k: Glyph | number): number => (typeof k === 'number' ? r * 2 : sizeOf(k).w * scale)
    const long = parts.reduce<number>((n, k) => n + wideOf(k) + gap, -gap)
    const high = Math.max(...parts.map((k) => (typeof k === 'number' ? r : (sizeOf(k).h * scale) / 2)))
    const half = { x: long / 2, y: high }
    this.side = besideHer(p, ship, half, 1).x === besideHer(p, ship, half, -1).x || age <= SIGN.comes ? Math.sign(p.w / 2 - ship.x) || 1 : this.side
    const mid = besideHer(p, ship, half, this.side)
    const { y } = mid
    paintBack(p, mid.x, y, long / 2 + rim, high + rim, a)
    lead(p, ship, rimOf(mid, { x: long / 2 + rim, y: high + rim }, ship), a)
    let at = mid.x - long / 2
    for (const k of parts) {
      const cx = at + wideOf(k) / 2
      if (typeof k !== 'number') {
        paintGlyph(p, k, cx, y, a, scale)
      } else {
        const sheet = globe(k, r)
        if (sheet !== null) {
          paintFace(p, sheet, Math.round(cx), Math.round(y), r, a)
        }
      }
      at += wideOf(k) + gap
    }
  }
}

/* The middle of a sign so large by half: over her, and the less room there is over her, the further round her to that side. */
export function besideHer({ w, h }: { w: number; h: number }, ship: Spot, half: Spot, side: number): Spot {
  const { rim, up, under } = SIGN
  const y = clamp(ship.y - up, under + half.y, h - half.y - rim)
  const round = Math.sqrt(1 - clamp((ship.y - y) / up, 0, 1) ** 2)
  return { x: clamp(ship.x + side * round * (up + half.x), half.x + rim, w - half.x - rim), y }
}

/* Where the way from the middle of a box to a place leaves it. */
function rimOf(mid: Spot, half: Spot, to: Spot): Spot {
  const [x, y] = [to.x - mid.x, to.y - mid.y]
  const k = Math.min(1, half.x / Math.abs(x), half.y / Math.abs(y))
  return { x: mid.x + x * k, y: mid.y + y * k }
}

/* A dotted line from her to it, as the hints have it. */
function lead(p: Screen, from: Spot, to: Spot, a: number): void {
  const long = Math.hypot(to.x - from.x, to.y - from.y)
  for (let k = SIGN.from; k < long - 3; k += 3) {
    p.ink(Math.round(from.x + ((to.x - from.x) * k) / long), Math.round(from.y + ((to.y - from.y) * k) / long), TINT.lit, a * 0.7)
  }
}
