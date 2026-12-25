import { BakeDesk, failedOrder, type BakeFault, type Delivery, type Order } from '../../../src/render/closer/bake/desk'
import type { BakeLine, Taker } from '../../../src/render/closer/bake/line'

/* A baker who fills an order only when the test says so, or fails it. */
export class HandLine implements BakeLine {
  readonly sent: Order[] = []
  private readonly open: Order[] = []
  private readonly desk = new BakeDesk()
  private taker: Taker = () => undefined

  send(order: Order): void {
    this.sent.push(order)
    this.open.push(order)
  }

  deliver(to: Taker): void {
    this.taker = to
  }

  get waiting(): number {
    return this.open.length
  }

  fill(): Delivery {
    return this.answer((o) => this.desk.fill(o))
  }

  fail(kind: BakeFault['kind'] = 'threw'): Delivery {
    return this.answer((o) => failedOrder(o.town, o.plate, { kind, why: 'a fault of the test' }))
  }

  private answer(how: (o: Order) => Delivery): Delivery {
    const order = this.open.shift()
    if (order === undefined) {
      throw new Error('nothing is ordered')
    }
    const d = how(order)
    this.taker(d)
    return d
  }
}
