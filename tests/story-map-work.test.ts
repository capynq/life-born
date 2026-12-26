import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Screen } from '../src/story/base/screen'
import { Known } from '../src/story/map/known'
import { Chart, noMarks } from '../src/story/map/stars/chart'
import type { Light } from '../src/story/map/stars/reach'
import { Standing } from '../src/story/map/stars/standing'
import { Taken } from '../src/story/map/stars/taken'
import { MapScene } from '../src/story/map/mapScene'
import type { FrameData } from '../src/worker/protocol'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const W = 720
const H = 450
/* Scattered over a wide sky, the same each time. */
const sky = (many: number): Light[] => Array.from({ length: many }, (_, k) => ({ id: k, du: k === 0 ? 0 : ((k * 0.754877) % 1) - 0.5, dv: k === 0 ? 0 : ((k * 0.569840) % 1) - 0.5, units: k, suns: 1, kind: Kind.Star, open: false }))
const view = { u: 0, v: 0, box: 1500 }
const note = (id: number) => ({ id, year: 1, worlds: [true, false], marks: { ...noMarks(), water: true, leaf: true } })

/* Counts what a list of the neighbours has cost. */
function counted(standing: Standing): { lists: number; spots: number } {
  const cost = { lists: 0, spots: 0 }
  const real = standing.near.bind(standing)
  standing.near = (k, wide, high) => {
    const spots = real(k, wide, high)
    cost.lists++
    cost.spots += spots.length
    return spots
  }
  return cost
}

describe('what stands on the picture', () => {
  test('beside a star is just what asking every other would find', () => {
    const all = sky(2000)
    const standing = new Standing(all)
    standing.lay(view, W, H)
    expect(standing.shown.length).toBeGreaterThan(200)
    for (const k of standing.shown) {
      const slow = standing.shown.filter((j) => j !== k && Math.abs(standing.x[j] - standing.x[k]) <= 40 && Math.abs(standing.y[j] - standing.y[k]) <= 25)
      const near = standing.near(k, 40, 25)
      expect(near.length).toBe(slow.length)
      expect(near.reduce((sum, { x }) => sum + x, 0)).toBeCloseTo(slow.reduce((sum, j) => sum + standing.x[j] - standing.x[k], 0), 6)
    }
  })

  test('is laid anew only when the view has moved or the page has another size', () => {
    const standing = new Standing(sky(50))
    standing.lay(view, W, H)
    standing.lay({ ...view }, W, H)
    expect(standing.laid).toBe(1)
    standing.lay({ ...view, u: 0.01 }, W, H)
    standing.lay({ ...view, u: 0.01, box: 1600 }, W, H)
    expect(standing.laid).toBe(3)
    standing.lay({ ...view, u: 0.01, box: 1600 }, W + 2, H)
    expect(standing.laid).toBe(4)
  })
})

describe('what she knows, painted', () => {
  test('looks for room once for each star seen, again only when the view moves, and never for one off the picture', () => {
    const standing = new Standing(sky(2000))
    const chart = new Chart()
    for (let k = 1; k <= 80; k++) {
      chart.keep(note(k * 20))
    }
    const known = new Known(chart, standing)
    const screen = new Screen()
    screen.size(W, H)
    const cost = counted(standing)
    standing.lay(view, W, H)
    const seen = standing.shown.filter((k) => chart.of(k) !== undefined).length
    expect(seen).toBeGreaterThan(5)
    expect(seen).toBeLessThan(60)
    known.paint(screen, 1, [], 1)
    expect(cost.lists).toBe(seen)
    expect(cost.spots).toBeLessThan(seen * 40)
    known.paint(screen, 1, [], 1)
    expect(cost.lists).toBe(seen)
    chart.keep(note(standing.shown.find((k) => k > 0 && chart.of(k) !== undefined) as number))
    known.paint(screen, 1, [], 1)
    expect(cost.lists).toBe(seen + 1)
    standing.lay({ ...view, u: 0.001 }, W, H)
    known.paint(screen, 1, [], 1)
    expect(cost.lists).toBeGreaterThan(seen + 1)
  })
})

describe('where the stars stand close', () => {
  test('no sign and no round lies over another, and the nearest star keeps its own', () => {
    const boxes: number[][] = []
    const real = Taken.prototype.take
    Taken.prototype.take = function (this: Taken, x, y, wide, high) {
      const took = real.call(this, x, y, wide, high)
      if (took) {
        boxes.push([x - wide / 2, y - high / 2, x + wide / 2, y + high / 2])
      }
      return took
    }
    const standing = new Standing(sky(400))
    const chart = new Chart()
    for (let k = 1; k <= 200; k++) {
      chart.keep(note(k))
    }
    const screen = new Screen()
    screen.size(W, H)
    standing.lay({ ...view, box: 260 }, W, H)
    new Known(chart, standing).paint(screen, 1, [], 1)
    Taken.prototype.take = real
    expect(boxes.length).toBeGreaterThan(10)
    expect(boxes.length).toBeLessThan(250)
    const over = boxes.some((a, i) => boxes.some((b, j) => j < i && a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]))
    expect(over).toBe(false)
    const first = standing.shown.find((k) => chart.of(standing.all[k].id) !== undefined) as number
    expect((boxes[0][0] + boxes[0][2]) / 2).toBeCloseTo(standing.x[first], 6)
  })
})

/* The map over a universe with so many stars. */
function crowded(many: number): { r: Rig; map: MapScene } {
  const r = storyRig()
  expect((r.journey as unknown as { resume(story: object, lastsS: number): boolean }).resume(keptAt(r), 0)).toBe(true)
  expect(r.until(() => r.loop.now === r.journey.stay?.landings)).toBe(true)
  const frame = r.link.frame as FrameData
  const kind = frame.kind.slice()
  for (let i = 0, have = 0; i < frame.count && have < many; i++) {
    kind[i] = Kind.Star
    have++
  }
  r.link.matter.take({ ...frame, kind }, 0)
  r.link.matter.step(Infinity)
  r.link.look = () => undefined
  r.press('KeyM')
  expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 300)).toBe(true)
  return { r, map: r.loop.now as MapScene }
}

describe('a map of 2,000 stars and 80 she has read', () => {
  test('that lies still asks for next to nothing each frame', () => {
    const { r, map } = crowded(2000)
    expect(map.lights.length).toBeGreaterThan(1500)
    const { chart } = r.journey.voyage
    map.lights.filter((_, k) => k % 20 === 0).slice(0, 80).forEach(({ id }) => chart.keep(note(id)))
    r.until(() => false, 120)
    const { standing } = map as unknown as { standing: Standing }
    const cost = counted(standing)
    const was = standing.laid
    r.until(() => false, 30)
    expect(standing.laid - was).toBeLessThanOrEqual(1)
    expect(cost.lists).toBeLessThan(30 * 25)
    expect(cost.spots).toBeLessThan(30 * 400)
  }, 60_000)
})

test('what her gauges told in flight is over once the map is open', () => {
  const r = storyRig()
  expect((r.journey as unknown as { resume(story: object, lastsS: number): boolean }).resume(keptAt(r), 0)).toBe(true)
  expect(r.until(() => r.loop.now === r.journey.stay?.landings)).toBe(true)
  const voice = r.journey.stay?.scene.voice
  expect(r.until(() => (r.journey.stay?.scene.share ?? 0) >= 1, 600)).toBe(true)
  voice?.answers.next({ mx: 0, my: 0, seen: false })
  r.tick()
  expect(voice?.answers.of).toBe('fuel')
  r.press('KeyM')
  expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 300)).toBe(true)
  r.until(() => false, 60)
  expect([voice?.answers.of, voice?.card.open]).toEqual([null, 0])
})
