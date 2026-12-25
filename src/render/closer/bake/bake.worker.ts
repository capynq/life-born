import { BakeDesk, failedOrder, type Order } from './desk'
import { cargoOf } from './plate'

/* The city view's own thread: a town is planned, painted and lit here, so the page only turns tones into colours. Every order is answered: one whose answer cannot be sent is answered with why. */
const desk = new BakeDesk()

self.onmessage = (event: MessageEvent<Order>) => {
  const delivery = desk.fill(event.data)
  try {
    self.postMessage(delivery, { transfer: delivery.plate === null ? [] : cargoOf(delivery.plate) })
  } catch (error) {
    self.postMessage(failedOrder(delivery.town, null, { kind: 'threw', why: String(error) }))
  }
}
