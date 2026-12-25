import { GlobeDesk } from './globeDesk'
import { WORK_MS } from './globes.constants'
import type { FromGlobes, Picture, ToGlobes } from './messages'

const desk = new GlobeDesk()

/* A channel of its own brings the next slice: a timer would wait, and a loop would keep the asks out. */
const { port1, port2 } = new MessageChannel()
const at = { working: false }

const send = (gen: number, picture: Picture): void => {
  postMessage({ gen, picture } satisfies FromGlobes, { transfer: [picture.buffer] })
}

function wake(): void {
  if (!at.working) {
    at.working = true
    port1.postMessage(0)
  }
}

port2.onmessage = () => {
  const until = performance.now() + WORK_MS
  let more = true
  while (more && performance.now() < until) {
    more = desk.work()
  }
  at.working = more
  if (more) {
    port1.postMessage(0)
  }
}

addEventListener('message', ({ data }: MessageEvent<ToGlobes>) => {
  if (data.type === 'system') {
    desk.system(data.sun, data.worlds, data.still, data.anew, data.facing)
  } else if (data.type === 'order') {
    desk.sort(data.ids)
  } else if (data.type === 'globe') {
    send(data.gen, { ...desk.globe(data.ask, performance.now() / 1000), apart: data.ask.apart })
  } else {
    send(data.gen, desk.sunAt(data.r, data.turn, data.time, data.buffer))
  }
  wake()
})
