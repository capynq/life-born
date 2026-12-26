import { WRAP } from './line.constants'

interface Spot { x: number; y: number }
export interface Bend extends Spot {
  /* To which side the rope turns there. */
  side: number
}

type Hard = (x: number, y: number) => boolean

const cross = (a: Spot, b: Spot, c: Spot): number => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)

/* The first hard cell on a straight line, clear of both of its ends. */
export function met(hard: Hard, a: Spot, b: Spot, clear = 2): Spot | null {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const d = Math.hypot(dx, dy)
  for (let k = clear; k < d - clear; k++) {
    const [x, y] = [a.x + (dx * k) / d, a.y + (dy * k) / d]
    if (hard(x, y)) {
      return { x, y }
    }
  }
  return null
}

/* How a rope lies round the corners of what is hard: from what it bit, over each bend, to the hand. */
export class Wrap {
  readonly bends: Bend[] = []
  private was: Spot
  /* For how long hull has lain across it. */
  private acrossS = 0

  constructor(private readonly hard: Hard, readonly bit: Spot, hand: Spot) {
    this.was = { ...hand }
  }

  /* From where the rope runs straight to the hand. */
  get last(): Spot {
    return this.bends[this.bends.length - 1] ?? this.bit
  }

  /* The hand has moved: how much of the rope that reached it lies along the hull now, less than 0 when some of it came free. */
  step(hand: Spot, dt: number): number {
    let laid = this.free(hand)
    let to = met(this.hard, this.last, hand)
    for (let k = 0; k < WRAP.turns && to !== null && this.bends.length < WRAP.most; k++) {
      const by = this.bend(hand, to)
      if (by === 0) {
        break
      }
      laid += by
      to = met(this.hard, this.last, hand)
    }
    this.acrossS = to === null ? 0 : this.acrossS + dt
    this.was = { x: hand.x, y: hand.y }
    return laid
  }

  /* Hull lies across it and it finds no way round: the hook comes off. */
  get slips(): boolean {
    return this.acrossS > WRAP.slipsS
  }

  /* It comes off the last corner when the hand has gone back past it. */
  private free(hand: Spot): number {
    const { bends, bit } = this
    let off = 0
    for (let k = bends.length - 1; k >= 0; k--) {
      const from = bends[k - 1] ?? bit
      if (cross(from, bends[k], hand) * bends[k].side > 0) {
        break
      }
      const [b] = bends.splice(k, 1)
      off -= Math.hypot(b.x - from.x, b.y - from.y)
    }
    return off
  }

  /* Between where the hand was and where it is one line is the last that passes: there is the corner. How much of the rope lies up to it, 0 where there is no way past. */
  private bend(hand: Spot, met1: Spot): number {
    const { was, last, hard, bends } = this
    let [free, shut] = [was, { x: hand.x, y: hand.y }]
    let corner = met1
    const passed = met(hard, last, was) === null
    for (let k = 0; passed && k < WRAP.halves; k++) {
      const mid = { x: (free.x + shut.x) / 2, y: (free.y + shut.y) / 2 }
      const on = met(hard, last, mid)
      if (on === null) {
        free = mid
      } else {
        shut = mid
        corner = on
      }
    }
    const side = passed ? Math.sign(cross(last, free, hand)) : 0
    const on = bends[bends.length - 1]?.side ?? 1
    /* Where no line passed before it goes round the way it already lies, or the shorter one. */
    const ways = side === 0 ? [on, -on].map((s) => this.past(corner, s)) : [this.past(corner, side)]
    const at = ways.reduce((a, b) => (b !== null && (a === null || b.off < a.off) ? b : a), null)
    if (at === null) {
      return 0
    }
    bends.push({ x: at.x, y: at.y, side: at.side })
    return Math.hypot(at.x - last.x, at.y - last.y)
  }

  /* Off the hull beside a corner, or null where all of that is hull. */
  private past(corner: Spot, side: number): (Bend & { off: number }) | null {
    const { last, hard } = this
    const [dx, dy] = [corner.x - last.x, corner.y - last.y]
    const d = Math.hypot(dx, dy) || 1
    for (let off: number = WRAP.off; off < WRAP.wide; off++) {
      const at = { x: corner.x + (dy / d) * side * off, y: corner.y - (dx / d) * side * off, side, off }
      if (!hard(at.x, at.y)) {
        return at
      }
    }
    return null
  }
}
