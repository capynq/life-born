import { describe, expect, test } from 'bun:test'
import { turnOn } from '../src/story/base/math'
import { Input } from '../src/story/flight/input'
import type { Pose } from '../src/story/paint/shipPaint'
import { Arrival, type ArrivalPorts } from '../src/story/start/arrival'
import { ARRIVE } from '../src/story/start/start.constants'

const DT = 1 / 60

/* The greatest turn of her picture in one frame, the key held all the way down; her true heading turns under it as her own flight does. */
const greatest = (start: number, was: number, key: string): number => {
  const pose = { x: 0, y: 0, heading: start, len: 20 }
  let true_ = start
  const lens = { x: () => 0, y: () => 0, slide: () => {} }
  const flight = {
    pose,
    share: 0,
    hands: null as unknown,
    flight: { lens, far: { place: () => {} }, system: { sunR: 1 }, camera: { far: 0 }, ship: { x: 0, y: 0 } },
    stand: () => Object.assign(pose, { x: 0, y: 0, heading: true_, len: 20 }),
    step: (dt: number) => {
      true_ += (key === 'KeyD' ? 1 : -1) * 0.64 * dt
      true_ = Math.atan2(Math.sin(true_), Math.cos(true_))
    },
    outside: () => {},
    inside: () => {},
  }
  const input = Object.assign(Object.create(Input.prototype) as Input, { down: (...codes: string[]) => (codes.includes(key) ? 1 : 0), forget: () => {} })
  const ports = { flight, input, universe: { paint: () => {} }, backdrop: {}, starId: 1, star: { u: 0.5, v: 0.5 }, calm: false, lastsS: ARRIVE.lastsS, castaway: { spark: { step: () => {}, paint: () => {} } }, done: () => {} }
  const arrival = new Arrival(ports as unknown as ArrivalPorts, { u: 0.5, v: 0.5, box: 400 }, { ...pose, heading: was } as Pose)
  const s = { w: 400, h: 300 } as Parameters<Arrival['paint']>[0]
  let before = was
  let most = 0
  while (arrival.share < 0.98) {
    arrival.step(DT)
    arrival.paint(s, 0)
    most = Math.max(most, Math.abs(pose.heading - before))
    before = pose.heading
  }
  return most
}

describe('she turns on the way down to her first star', () => {
  test('a turn followed on goes past half a turn and never leaps', () => {
    let turned = 0
    for (let k = 1; k <= 100; k++) {
      turned = turnOn(turned, 0, Math.atan2(Math.sin(k / 10), Math.cos(k / 10)))
    }
    expect(turned).toBeCloseTo(10, 6)
  })

  test('with a key held her picture never snaps, whichever way she pointed', () => {
    for (const key of ['KeyA', 'KeyD']) {
      for (let k = 0; k < 16; k++) {
        expect(greatest((k / 16) * 6.28 - 3.14, 0.4, key)).toBeLessThan(0.08)
      }
    }
  })
})
