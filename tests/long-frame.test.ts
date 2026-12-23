import { describe, expect, test } from 'bun:test'
import { CloseGlide } from '../src/render/closeup'
import { ViewGlide } from '../src/render/flight'
import { LongFrame } from '../src/render/longFrame'
import { LONG_FRAME_MS } from '../src/render/longFrame.constants'

const FRAME = 1000 / 60
const ENV = { viewMin: 260, minZoom: 0.01, period: 0 }

/* The largest step of a flight over 400 px with one frame of `long` ms in its middle, against the largest of a smooth one. */
function largest(long: number, step: (now: number) => { x: number } | null, delay: (ms: number, now: number) => void): number {
  const cap = new LongFrame()
  let [now, was, most] = [0, 0, 0]
  for (let k = 0; k < 400; k++) {
    const dt = k === 20 ? long : FRAME
    now += dt
    const over = cap.excess(dt)
    if (over > 0) {
      delay(over, now)
    }
    const pose = step(now)
    if (pose === null) {
      break
    }
    most = Math.max(most, Math.abs(pose.x - was))
    was = pose.x
  }
  expect(was).toBeCloseTo(6, 6)
  return most
}

function flight(long: number): number {
  const glide = new ViewGlide()
  glide.start({ x: 0, y: 0, zoom: 60 }, 0)
  return largest(long, (now) => glide.step(now, { x: 6, y: 0, zoom: 60 }, ENV as never), (ms, now) => glide.delay(ms, now))
}

function close(long: number): number {
  const glide = new CloseGlide()
  glide.start({ x: 0, y: 0, zoom: 60 }, 6, 0, 60, 0, 900, true)
  return largest(long, (now) => glide.step(now, 6, 0), (ms, now) => glide.delay(ms, now))
}

describe('one long frame in a flight', () => {
  test('moves the view no further than two frames would, and the flight still lands', () => {
    for (const run of [flight, close]) {
      const smooth = run(FRAME)
      for (const long of [60, 90, 120, 900]) {
        expect(run(long)).toBeLessThan(smooth * 2.2)
      }
    }
  })

  test('a machine that is slow all along flies by the clock', () => {
    const cap = new LongFrame()
    cap.excess(90)
    expect([cap.excess(90), cap.excess(100), cap.excess(80)]).toEqual([0, 0, 0])
    expect(new LongFrame().excess(LONG_FRAME_MS + 10)).toBe(10)
  })

  /* What the flight gives back over a run of frames, the first two aside, which have nothing to be measured against. */
  const given = (frames: (k: number) => number): number => {
    const cap = new LongFrame()
    let over = 0
    for (let k = 0; k < 60; k++) {
      const got = cap.excess(frames(k))
      over += k < 2 ? 0 : got
    }
    return over
  }

  test('steady 30 and 15 frames a second lose nothing', () => {
    expect(given(() => 1000 / 30)).toBe(0)
    expect(given(() => 1000 / 15)).toBe(0)
  })

  test('frames short and long in turn lose nothing, whichever comes first', () => {
    expect(given((k) => (k % 2 === 0 ? FRAME : 50))).toBe(0)
    expect(given((k) => (k % 2 === 0 ? 50 : FRAME))).toBe(0)
  })

  test('a single long frame is still capped', () => {
    expect(given((k) => (k === 30 ? 120 : FRAME))).toBeCloseTo(120 - LONG_FRAME_MS, 9)
  })
})
