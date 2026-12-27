import { describe, expect, test } from 'bun:test'
import { Guide } from '../src/story/hints/guide'
import { FORE, WET } from '../src/story/land/ground/ground.constants'
import type { Cell } from '../src/story/land/here'
import { Way } from '../src/story/land/way/way'
import { landed } from './helpers/hintsRig'

type Rig = ReturnType<typeof landed>
type Spot = readonly [number, number]

/* Places are cells of the ground from the middle of his ship, right and toward the viewer. */
const placeOf = ({ scene: { ship } }: Rig, [x, y]: Spot): Cell => ({ col: ship.col + x, row: ship.row + y * FORE })
const spotOf = ({ scene: { ship } }: Rig, at: Cell): Spot => [at.col - ship.col, (at.row - ship.row) / FORE]
const round = (k: number, r: number): Spot => [Math.cos((k / 24) * Math.PI * 2) * r, Math.sin((k / 24) * Math.PI * 2) * r]

/* How often he turns on the way a click would take him. */
function turnsOf({ floor }: Rig, from: Cell, to: Cell): number {
  const way = new Way(floor)
  way.scout(from, to, 1)
  let out = way.corners(from)
  for (let k = 0; out === null && k < 200; k++) {
    out = way.corners(from)
  }
  return out === null ? NaN : out.length - 1
}

/* From one place to a thing at another by the lit key alone: what is wrong with it, if anything. */
function faults(rig: Rig, from: Spot, to: Spot, late = 0): string[] {
  const [at, thing] = [placeOf(rig, from), placeOf(rig, to)]
  rig.stand(at)
  rig.lay(thing)
  const turns = turnsOf(rig, at, thing)
  const lit = rig.follow('take', 14, late)
  const there = rig.hands.nearby.thing !== null
  return there && lit !== '' && lit.length - 1 <= Math.max(1, turns * 2) ? [] : [`${from.map(Math.round).join()} > ${to.map(Math.round).join()}: ${lit}, ${turns} turns${there ? '' : ', lost'}`]
}

const bay = ([x, y]: Spot): number => (x > 30 && x < 110 && Math.abs(y) < 30 && !(x < 95 && Math.abs(y) < 18) ? WET.deep : WET.land)
/* Waters with a way between them that is three cells wide and goes aslant. */
const waters = ([x, y]: Spot): number => ([[91, -155, 9], [10, -155, 15], [36, -117, 19], [61, -146, 18], [82, -135, 9]].some(([a, b, r]) => Math.hypot(x - a, y - b) < r) ? WET.deep : WET.land)
const rock = ([x, y]: Spot): boolean => Math.hypot(x - 70, y - 50) < 14
const isle = ([x, y]: Spot): number => (Math.hypot(x - 90, y) > 12 && Math.hypot(x - 90, y) < 46 ? WET.deep : WET.land)

describe('one who follows the lit key', () => {
  test('comes to things on every side of his ship, and it changes only at a corner', () => {
    const rig = landed()
    rig.draw()
    /* He walks into the dark, and hurt he would be led to his ship first. */
    rig.bench.needs.hurts.struck = () => false
    const all = Array.from({ length: 24 }, (_, k) => [6, 9, 12, 15, 18].flatMap((on) => [0, 8].flatMap((late) => faults(rig, round(k, 34), round(k + on, 70), late))))
    expect(all.flat()).toEqual([])
  })

  test('comes round her from close beside her, and over a diagonal', () => {
    const rig = landed()
    rig.draw()
    expect([[18, 0], [30, 0]].flatMap(([x, y]) => faults(rig, [x, y], [-50, 0]))).toEqual([])
    expect(faults(rig, [20, 40], [70, 85])).toEqual([])
  })

  test('is not sent up her ladder on the way to something else', () => {
    const rig = landed()
    rig.draw()
    const all = [[0, 62, 40, 19], [3, 70, -45, 18], [-4, 55, 60, -30], [8, 24, 30, -50], [-2, 28, -60, 15]].flatMap(([x, y, a, b]) => [0, 8].flatMap((late) => faults(rig, [x, y], [a, b], late)))
    expect([rig.scene.phase, all]).toEqual(['foot', []])
  })

  test('comes out of a bay and round a rock', () => {
    const rig = landed()
    rig.draw((at) => bay(spotOf(rig, at)))
    expect([...faults(rig, [80, 0], [135, 0]), ...faults(rig, [80, 10], [135, 40]), ...faults(rig, [80, 0], [70, 60])]).toEqual([])
    rig.draw(undefined, (at) => rock(spotOf(rig, at)))
    expect([...faults(rig, [40, 50], [120, 50]), ...faults(rig, [70, 25], [70, 100]), ...faults(rig, [40, 20], [100, 90])]).toEqual([])
  })

  test('is not held up at an edge by a key that leads into it', () => {
    const rig = landed()
    rig.draw((at) => waters(spotOf(rig, at)))
    const lost = [66, 70, 72, 74, 76, 80].flatMap((x) => [-122, -118, -114].flatMap((y) => [0, 4, 8].filter((late) => {
      rig.stand(placeOf(rig, [x, y]))
      rig.lay(placeOf(rig, [14, -179]))
      rig.follow('take', 16, late)
      return rig.hands.nearby.thing === null
    }).map((late) => [x, y, late])))
    expect(lost).toEqual([])
  })

  test('is led after someone who walks on, without a key that flickers', () => {
    const rig = landed()
    rig.draw()
    const { bench: { yard }, scene: { ship } } = rig
    rig.stand(placeOf(rig, [30, 40]))
    rig.lay(placeOf(rig, [90, 70]))
    const lit = rig.follow('take', 8, 0, () => {
      yard.things[0].col += 0.6
    })
    expect(rig.hands.nearby.thing).not.toBeNull()
    expect(yard.things[0].col).toBeGreaterThan(ship.col + 95)
    expect(lit.length).toBeLessThanOrEqual(4)
  })
})

test('where no way leads there is no hint that shows one', () => {
  const rig = landed()
  rig.draw((at) => isle(spotOf(rig, at)))
  rig.stand(placeOf(rig, [30, 0]))
  rig.lay(placeOf(rig, [90, 0]))
  expect(rig.cue('take')).toBeUndefined()
  rig.lay(placeOf(rig, [30, 60]))
  expect(rig.cue('take')?.toward).toBe('s')
})

test('costs a tenth of a millisecond a frame, and never more than two', () => {
  const rig = landed()
  /* A bay to his right, and to his left an isle no way leads to. */
  rig.draw((at) => Math.max(bay(spotOf(rig, at)), isle(spotOf(rig, { col: 2 * rig.scene.ship.col - at.col, row: at.row }))))
  const { step, toward } = Guide.prototype
  let spent = 0
  const timed = <A extends unknown[], T>(act: (...a: A) => T) => function (this: Guide, ...a: A): T {
    const from = performance.now()
    const out = act.apply(this, a)
    spent += performance.now() - from
    return out
  }
  const frames: number[] = []
  const run = (): void => {
    for (const [from, to] of [[[80, 0], [135, 0]], [[80, 10], [135, 40]], [[34, 0], [-30, 60]], [[-30, 0], [-90, 0]]] as const) {
      rig.stand(placeOf(rig, from))
      rig.lay(placeOf(rig, to))
      rig.follow('take', 14, 0, () => {
        frames.push(spent)
        spent = 0
      })
    }
  }
  Object.assign(Guide.prototype, { step: timed(step), toward: timed(toward) })
  try {
    run()
    frames.length = 0
    run()
  } finally {
    Object.assign(Guide.prototype, { step, toward })
  }
  const mean = frames.reduce((n, k) => n + k, 0) / frames.length
  expect(mean).toBeLessThan(0.1)
  expect(Math.max(...frames)).toBeLessThan(2)
})
