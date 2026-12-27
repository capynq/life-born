import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import type { Look, Sight } from '../src/story/scan/pick'
import { Ray } from '../src/story/scan/ray'
import { castTo } from '../src/story/flight/point/cast'
import { Input } from '../src/story/flight/input'
import { Pointing } from '../src/story/flight/point/pointing'
import { POINTING } from '../src/story/flight/point/pointing.constants'
import { openPage } from './helpers/storyPage'

let page: ReturnType<typeof openPage>
let now = 0
let clock: { mockRestore(): void }
beforeEach(() => {
  page = openPage()
  now = 5000
  clock = spyOn(performance, 'now').mockImplementation(() => now)
})
afterEach(() => {
  clock.mockRestore()
  page.leave()
})

function hand(setting: boolean) {
  const canvas = new EventTarget()
  const input = new Input(canvas as HTMLElement, () => 1)
  input.mouse = setting
  const mouse = (kind: string, x: number, y: number, button = 0): void => {
    now += 16
    void (kind === 'mousedown' ? canvas : page.page).dispatchEvent(Object.assign(new Event(kind), { clientX: x, clientY: y, button }))
  }
  const key = (code: string, kind = 'keydown'): void => void page.page.dispatchEvent(Object.assign(new Event(kind), { code }))
  const waits = (s: number): void => void (now += s * 1000)
  return { input, mouse, key, waits }
}

describe.each([['off', false], ['on', true]] as const)('the pointer, with "Mouse control" %s', (_, setting) => {
  test('leads as soon as the mouse is moved more than a few cells, and not before', () => {
    const { input, mouse } = hand(setting)
    expect(input.leads).toBe(false)
    mouse('mousemove', 200, 200)
    expect(input.leads).toBe(false)
    mouse('mousemove', 200 + POINTING.off, 200)
    expect(input.leads).toBe(false)
    mouse('mousemove', 201 + POINTING.off, 200)
    expect(input.leads).toBe(true)
  })

  test('keeps the lead while he walks by the keys', () => {
    const { input, mouse, key, waits } = hand(setting)
    mouse('mousemove', 200, 200)
    mouse('mousemove', 240, 200)
    key('KeyW')
    waits(1)
    key('KeyD')
    expect([input.leads, input.mx, input.down('KeyD')]).toEqual([true, 240, 1])
  })

  test('gives it back once it has lain still for some seconds, though not while something is aimed with it', () => {
    const { input, mouse, key, waits } = hand(setting)
    mouse('mousemove', 200, 200)
    mouse('mousemove', 240, 200)
    key('KeyF')
    for (let k = 0; k < 10; k++) {
      waits(POINTING.lasts * 0.6)
      expect(input.leads).toBe(true)
    }
    key('KeyF', 'keyup')
    waits(POINTING.lasts + 0.01)
    expect(input.leads).toBe(false)
    /* A tool's key alone does not call it back. */
    key('KeyF')
    expect(input.leads).toBe(false)
    mouse('mousemove', 240 + POINTING.off * 2, 200)
    expect(input.leads).toBe(true)
  })

  test('a tap on a tool now and then does not keep it for him who plays by the keys', () => {
    const { input, mouse, key, waits } = hand(setting)
    mouse('mousemove', 200, 200)
    mouse('mousemove', 240, 200)
    for (let s = 0; s < POINTING.lasts; s++) {
      key('KeyF')
      expect(input.leads).toBe(true)
      key('KeyF', 'keyup')
      expect(input.leads).toBe(true)
      waits(1)
    }
    key('KeyF')
    expect(input.leads).toBe(false)
  })

  test('is not called by a table that shakes', () => {
    const { input, mouse, waits } = hand(setting)
    mouse('mousemove', 200, 200)
    for (let k = 1; k < 40; k++) {
      waits(POINTING.rest * 2)
      mouse('mousemove', 200 + k, 200)
      expect(input.leads).toBe(false)
    }
  })

  test('is gone with the page', () => {
    const { input, mouse } = hand(setting)
    mouse('mousemove', 200, 200)
    mouse('mousemove', 240, 200)
    page.page.dispatchEvent(new Event('blur'))
    expect(input.leads).toBe(false)
  })
})

test('no button does anything new with the setting off', () => {
  const { input, mouse } = hand(false)
  mouse('mousemove', 200, 200)
  mouse('mousemove', 240, 200)
  mouse('mousedown', 240, 200, 2)
  mouse('mousedown', 240, 200)
  expect([input.held, input.aim, input.clicked]).toEqual([false, false, false])
})

test('the cross is seen while it leads, and goes out softly after', () => {
  let t = 0
  const p = new Pointing(() => t)
  p.to(0, 0)
  expect(p.shows).toBe(0)
  p.to(50, 0)
  expect(p.shows).toBe(1)
  t = POINTING.lasts + POINTING.fades / 2
  expect(p.shows).toBeCloseTo(0.5)
  t += POINTING.fades
  expect(p.shows).toBe(0)
})

test('a throw goes toward it, no farther than the rope and no nearer than it can bite', () => {
  expect(castTo({ x: 0, y: 0 }, { x: 1000, y: 0 }, 40, 200)).toEqual({ x: 200, y: 0 })
  expect(castTo({ x: 0, y: 0 }, { x: 0, y: -100 }, 40, 200)).toEqual({ x: 0, y: -100 })
  expect(castTo({ x: 0, y: 0 }, { x: -10, y: 0 }, 40, 200)).toEqual({ x: -40, y: 0 })
})

test('a pointer beyond the scanner\'s light has its mark only over what can be read, never over the empty sky', () => {
  const far = { id: 'rock', x: 200, y: 0, rx: 6, ry: 6, model: 'rock', seed: 1, c: [200, 200, 200], word: 'rock' } as unknown as Sight
  const near = ({ x, y, reach }: Look): readonly Sight[] => (Math.hypot(far.x - x, far.y - y) < reach + 10 ? [far] : [])
  const endFor = (aim: { x: number; y: number }): unknown => {
    const ray = new Ray({ x: (v) => v, y: (v) => v })
    for (let k = 0; k < 10; k++) {
      ray.step(1 / 30, { x: 0, y: 0, dir: 0, aim, reach: 90 }, near)
    }
    return ray.end
  }
  expect(endFor({ x: 200, y: 0 })).not.toBeNull()
  expect(endFor({ x: 0, y: 200 })).toBeNull()
})
