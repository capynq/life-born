import { describe, expect, test } from 'bun:test'
import { expand, pageKey, parsePlan, waitMsOf, zoomAt } from '../scripts/shots/plan'
import { LOCK_WAIT_MS } from '../scripts/shots/shots.constants'

const plan = (shots: object[], top: object = {}) => parsePlan({ save: 'late.lifeborn', ...top, shots }, '/plans')

describe('shots: plan reading', () => {
  test('a shot takes the defaults of the plan and of the tool', () => {
    const [shot] = plan([{ name: 'a' }], { hud: false })
    expect(shot.save).toBe('/plans/late.lifeborn')
    expect(shot.window).toEqual([1440, 900])
    expect(shot.hud).toBe(false)
    expect(shot.clock).toBe('paused')
    expect(shot.spans).toEqual([{ from: 'x1', to: 'x1', t: 0 }])
  })

  test('a shot overrides the plan, and its sweep replaces the plan zoom', () => {
    const [shot] = plan([{ name: 'a', sweep: { from: 'x1', to: 'max', steps: 3 }, hud: true }], { zoom: 'x4', hud: false })
    expect(shot.hud).toBe(true)
    expect(shot.spans.map((s) => s.t)).toEqual([0, 0.5, 1])
  })

  test('motion is reduced, except in a film of a running clock that does not ask for it', () => {
    const film = { seconds: 1, fps: 5 }
    expect(plan([{ name: 'a' }])[0].reducedMotion).toBe(true)
    expect(plan([{ name: 'a', clock: 1, film }])[0].reducedMotion).toBe(false)
    expect(plan([{ name: 'a', clock: 1, film, reducedMotion: true }])[0].reducedMotion).toBe(true)
    expect(plan([{ name: 'a', film: { ...film, zoom: { from: 1, to: 2 } } }])[0].reducedMotion).toBe(true)
  })

  test('a planet is picked by its star and slot', () => {
    expect(plan([{ name: 'a', select: { world: [2529, 5] } }])[0].select).toEqual({ world: [2529, 5] })
  })

  test('a crop of two numbers is centred in the window', () => {
    expect(plan([{ name: 'a', window: [1000, 600], crop: [200, 100] }])[0].crop).toEqual([400, 250, 200, 100])
  })

  test.each([
    [{ name: 'a', zom: 2 }, 'unknown zom'],
    [{ name: 'a b' }, 'needs a name'],
    [{ name: 'a', select: { world: [12] } }, 'world needs'],
    [{ name: 'a', zoom: 'x0' }, 'not a positive number'],
    [{ name: 'a', zoom: -1 }, 'not a positive number'],
    [{ name: 'a', select: { kind: 'moons' } }, 'needs one of'],
    [{ name: 'a', select: { kind: 'planet', nth: 1 } }, 'nth does not work'],
    [{ name: 'a', select: { kind: 'star', want: 'oceans' } }, 'planet or moon only'],
    [{ name: 'a', select: { kind: 'home' }, selected: false }, 'selected: false'],
    [{ name: 'a', wait: { years: 5 } }, 'wait needs a clock'],
    [{ name: 'a', film: { seconds: 2, fps: 10 } }, 'a paused film needs film.zoom'],
    [{ name: 'a', zoom: [1, 2], clock: 100, film: { seconds: 2, fps: 10 } }, 'a film takes one zoom'],
    [{ name: 'a', clock: 1, film: { seconds: 30, fps: 30 } }, 'frames'],
    [{ name: 'a', window: [100, 100] }, 'needs a number'],
    [{ name: 'a', crop: [2000, 100] }, 'outside the window'],
    [{ name: 'a', nebulae: 'none' }, 'needs one of'],
    [{ name: 'sheet' }, "taken by the tool's own file"],
    [{ name: 'ShEeT', zoom: [1, 2] }, "taken by the tool's own file"],
    [{ name: 'a.before' }, 'needs a name'],
    [{ name: 'a.1' }, 'needs a name'],
    [{ name: 'a', sweep: { from: 1, to: 2, steps: 2.5 } }, 'needs a whole number'],
    [{ name: 'a', sweep: { from: 1, to: 2, steps: -3 } }, 'needs a whole number'],
    [{ name: 'a', sweep: { from: 1, to: 2, steps: '3' } }, 'needs a whole number'],
  ])('refuses %j', (shot, message) => {
    expect(() => plan([shot])).toThrow(message)
  })

  test('SHOTS_WAIT_MS is a whole number above 0, or unset', () => {
    expect(waitMsOf(undefined)).toBe(LOCK_WAIT_MS)
    expect(waitMsOf('150000')).toBe(150000)
    for (const text of ['10m', '', '0', '-5', '1.5', '1e3', '9'.repeat(30)]) {
      expect(() => waitMsOf(text)).toThrow('SHOTS_WAIT_MS')
    }
  })

  test('refuses a plan with no shots, no save, or a name twice', () => {
    expect(() => parsePlan({ shots: [] }, '/p')).toThrow('at least one shot')
    expect(() => parsePlan({ shots: [{ name: 'a' }] }, '/p')).toThrow('needs a save file')
    expect(() => plan([{ name: 'a' }, { name: 'A' }])).toThrow('used twice')
  })
})

describe('shots: zooms and pictures to take', () => {
  test('a zoom is a number, K times the framing, or the deepest', () => {
    expect(zoomAt({ from: 7, to: 7, t: 0 }, 2, 100)).toBe(7)
    expect(zoomAt({ from: 'x3', to: 'x3', t: 0 }, 2, 100)).toBe(6)
    expect(zoomAt({ from: 'max', to: 'max', t: 0 }, 2, 100)).toBe(100)
  })

  test('a sweep is geometric between its ends', () => {
    expect(zoomAt({ from: 1, to: 100, t: 0.5 }, 1, 1)).toBeCloseTo(10)
  })

  test('each zoom is a picture, shots that share a page stand together', () => {
    const shots = plan([{ name: 'a', zoom: [1, 2] }, { name: 'b', save: 'other.lifeborn' }, { name: 'c' }])
    expect(pageKey(shots[0])).toBe(pageKey(shots[2]))
    expect(expand(shots).map((cell) => cell.file)).toEqual(['a.1', 'a.2', 'c', 'b'])
  })

  test('a paused film is one picture a frame, a running one a single take', () => {
    const [paused] = [expand(plan([{ name: 'f', film: { seconds: 1, fps: 5, zoom: { from: 1, to: 16 } } }]))]
    expect(paused.map((cell) => cell.film)).toEqual(Array(5).fill('frame'))
    expect(paused.map((cell) => cell.span.t)).toEqual([0, 0.25, 0.5, 0.75, 1])
    const live = expand(plan([{ name: 'f', clock: 100, film: { seconds: 4, fps: 10 } }]))
    expect(live.map((cell) => cell.film)).toEqual(['live'])
  })
})
