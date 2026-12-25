import { failedOrder, type BakeFault, type Delivery, type Order } from './desk'
import type { BakeLine, Taker } from './line'
import { makePlate } from './plate'

/* One who fills orders in the order they come, somewhere else. */
export interface Baker {
  bake(order: Order): void
  stop(): void
}

export type HireBaker = (took: Taker, broke: (why: string) => void) => Baker

/* The baker is looked in on this often while an order is open, and held for hung after so many looks without a delivery. Looks are counted, not time: a computer that slept has looked once. */
export const LOOK_MS = 1500
export const LOOKS_MOST = 8
/* So many bakers are begun one after another without a delivery between them, and then no more. */
export const BAKERS_MOST = 4

/* A line that outlives its baker. When he breaks down or falls silent, the order he had in hand is answered as failed, and how, so that its town is not sent to the next one for ever, and a new one begins and is given the rest; when none of them delivers, every order is answered as failed, so no town waits for ever. */
export class WatchedLine implements BakeLine {
  private readonly open: Order[] = []
  private baker: Baker | null = null
  private taker: Taker = () => undefined
  private hired = 0
  private looks = 0
  private looking = false
  private lastWhy = ''

  constructor(private readonly hire: HireBaker, private readonly wait: (work: () => void, ms: number) => unknown) {
    this.begin()
  }

  deliver(to: Taker): void {
    this.taker = to
  }

  /* An order nobody can fill is answered too, a moment later, so whoever sends it is ready for the answer. */
  send(order: Order): void {
    this.open.push(order)
    if (this.baker === null) {
      this.wait(() => this.refuseAll(), 0)
      return
    }
    this.baker.bake(order)
    this.look()
  }

  private begin(): Baker | null {
    this.looks = 0
    while (this.baker === null && this.hired < BAKERS_MOST) {
      this.hired++
      let own: Baker | null = null
      const mine = (): boolean => own !== null && this.baker === own
      try {
        own = this.hire(
          (d) => mine() && this.took(d),
          (why) => mine() && this.broke({ kind: 'broke', why }),
        )
        this.baker = own
      } catch (error) {
        this.lastWhy = String(error)
        this.baker = null
      }
    }
    return this.baker
  }

  private took(d: Delivery): void {
    const at = this.open.findIndex((o) => o.town === d.town)
    if (at >= 0) {
      this.open.splice(at, 1)
    }
    this.hired = 0
    this.looks = 0
    this.taker(d)
  }

  private broke(fault: BakeFault): void {
    this.lastWhy = fault.why
    this.baker?.stop()
    this.baker = null
    const inHand = this.open.shift()
    const baker = this.begin()
    if (baker === null) {
      this.refuseAll()
    } else {
      /* The plates went down with the old baker. */
      for (const order of this.open) {
        order.plate = order.ask === null ? null : makePlate(order.ask.frame)
        baker.bake(order)
      }
      this.look()
    }
    if (inHand !== undefined) {
      this.taker(failedOrder(inHand.town, null, baker === null ? this.nobody() : fault))
    }
  }

  private nobody(): BakeFault {
    return { kind: 'none', why: `no baker is left: ${this.lastWhy}` }
  }

  private refuseAll(): void {
    for (const order of this.open.splice(0)) {
      this.taker(failedOrder(order.town, null, this.nobody()))
    }
  }

  private look(): void {
    if (this.looking || this.open.length === 0) {
      return
    }
    this.looking = true
    this.wait(() => {
      this.looking = false
      if (this.open.length > 0 && this.baker !== null && ++this.looks >= LOOKS_MOST) {
        this.broke({ kind: 'silent', why: 'the baker fell silent' })
      }
      this.look()
    }, LOOK_MS)
  }
}
