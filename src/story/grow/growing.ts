import { clamp } from '../base/math'
import type { Screen } from '../base/screen'
import type { Bench } from '../hands/bench'
import type { Hands } from '../hands/hands'
import { GROWTHS, OVER, SEAT } from './grow.constants'
import { isPiece, limbOf, type Limb } from './grown'
import { paintBow, paintPlaceOf, socketsOf, type Sockets } from './sockets'
import { Sparks } from './sparks'

/* A place in the picture of the ground. */
interface At {
  x: number
  y: number
  /* How far it reaches down from its middle. */
  ry?: number
}

/* What he finds out goes into her as a spark, and at the thing itself it is counted: the dots under it are all her next part wants. */
export class Growing {
  readonly sparks = new Sparks()
  private t = 0
  /* The thing that was read last, and seconds since. */
  private seat: Required<At> = { x: 0, y: 0, ry: 0 }
  private since = Infinity

  constructor(private readonly bench: Bench, private readonly hands: Hands) {}

  /* The part she grows next, or the one he bears the piece for. */
  get limb(): Limb | null {
    const { grown } = this.bench.needs
    const kind = this.hands.held.item?.kind ?? ''
    return isPiece(kind) && !grown.has(limbOf(kind)) ? limbOf(kind) : grown.next
  }

  /* What that part still needs; `late`: finds that are not in her yet. */
  private wants(late: number): Sockets | null {
    const { needs, finds, yard, here } = this.bench
    const { limb } = this
    if (limb === null) {
      return null
    }
    const out = socketsOf(limb, needs.grown, finds.lore.finds - late, this.hands.held.item?.kind ?? null)
    const lies = GROWTHS[limb].old ? yard.wreck !== null : here.ground?.yonder !== undefined
    return lies ? out : { ...out, world: () => this.bench.worldOf(limb) }
  }

  get sockets(): Sockets | null {
    return this.wants(this.sparks.count)
  }

  /* Something new was read at a place; it counts at once, and is seen to when the spark is there. */
  found(at: At, word: string): void {
    const { finds, yard } = this.bench
    const { key } = yard
    const world = key !== null && finds.lore.noteWorld(`${key.sysId}/${key.slot}/${key.moon}`)
    const n = Number(finds.lore.note('ground', word)) + Number(world)
    if (n > 0) {
      const { x, y } = at
      const { here } = this.bench
      this.seat = { ry: 0, ...at }
      this.since = 0
      this.sparks.send(() => ({ x: here.x(x), y: here.flat(y) }), n)
    }
  }

  /* `afoot`: he stands there and can take what she hands him. */
  step(dt: number, afoot: boolean): void {
    this.t += dt
    this.since += dt
    this.sparks.step(dt)
    if (afoot && this.sparks.count === 0) {
      this.hands.hold.offer()
    }
  }

  /* Under the thing he read: one dot more is lit. */
  private count(p: Screen): void {
    const { seat: { x, y, ry }, since, bench: { here } } = this
    const a = clamp(since / SEAT.fades) * clamp((SEAT.shows - since) / SEAT.fades)
    const all = a > 0 ? this.wants(0) : null
    if (all !== null) {
      paintBow(p, all, { x: here.x(x), y: here.flat(y), r: clamp(ry + SEAT.off, SEAT.least, SEAT.most) }, a, clamp(1 - since / SEAT.hot))
    }
  }

  /* Over her what comes nearer to being whole, unless the glass shows it already; how much of it is missing is told there while he bears its piece. */
  paint(p: Screen, hidden: boolean): void {
    const { sockets, sparks, bench, hands } = this
    const { here } = bench
    const at = hands.spots.at(this.limb ?? 'hatch')
    const x = here.x(at.x)
    const y = here.flat(at.y)
    const over = { x: clamp(x, OVER.side, p.w - OVER.side), y: clamp(y - OVER.up, OVER.top, p.h - OVER.foot) }
    this.count(p)
    sparks.paint(p, { x, y })
    if (sockets === null || hidden) {
      return
    }
    const borne = hands.held.item?.kind === sockets.piece
    const a = Math.max(sparks.show, borne ? OVER.borne : 0)
    if (a > 0) {
      paintPlaceOf(p, sockets, over.x, over.y, this.t, a)
    }
    if (borne) {
      paintBow(p, sockets, { ...over, r: OVER.r }, a, sparks.hot)
    }
  }
}
