import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Narrow } from '../src/story/dash/narrow'
import { Breath } from '../src/story/flight/breath'
import { RHYTHM, WANT, WEAK } from '../src/story/flight/breath.constants'
import { Needs } from '../src/story/flight/needs'
import { SILL } from '../src/story/dash/dash.constants'
import { ARM } from '../src/story/hands/hands.constants'
import { Seam } from '../src/story/hands/weld/seam'
import { Journey } from '../src/story/journey'
import { LADDER } from '../src/story/land/land.constants'
import { NAY } from '../src/story/land/pilot/pilot.constants'
import { STOPS } from '../src/story/land/pilot/winded.constants'
import { MapScene } from '../src/story/map/mapScene'
import { setMotionSetting } from '../src/ui/motion'
import { afootOn, DT, madeGround } from './helpers/storyAfoot'
import { landing, withWorker } from './helpers/storyGround'
import { openPage } from './helpers/storyPage'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'

const run = (b: Breath, s: number, air: number): Breath => {
  for (let k = 0; k < s / DT; k++) {
    b.step(DT, air)
  }
  return b
}

const FLAT = madeGround(() => ({}))
const LAKE = madeGround(() => ({ wet: 1 }))

/* He on foot with no air left, his breath as short as it gets. */
const spentOn = (ground = FLAT, springs = false): ReturnType<typeof afootOn> => {
  const q = afootOn(ground, { col: 300, row: 300 }, springs)
  const { needs } = q.works.bench
  needs.air = 0
  needs.breath.want = 1
  return q
}

/* Stood so long that he bends over his knees; what keeps his body busy next has him up again. */
const bent = (springs = false): ReturnType<typeof afootOn> => {
  const q = spentOn(FLAT, springs)
  q.run(STOPS.stands + 0.3)
  expect(q.pilot.spent).toBe(true)
  return q
}

describe('thin air is felt', () => {
  test('slowly as it goes, and not at all while there is enough', () => {
    expect(run(new Breath(), 200, WANT.from).want).toBe(0)
    const b = run(new Breath(), 10, 0)
    expect(b.want).toBeLessThan(0.2)
    expect(run(b, WANT.comes, 0).want).toBe(1)
  })

  test('his breath grows short, and never flickers', () => {
    const breaths = (want: number): number => {
      const b = new Breath()
      b.want = want
      return run(b, 30, want === 0 ? 1 : 0).n
    }
    expect(breaths(1)).toBeGreaterThan(breaths(0) * 2)
    expect(RHYTHM.short).toBeGreaterThan(1 / 3)
  })

  test('one breath of water ends it within a second, and he breathes out deeply', () => {
    const n = new Needs()
    n.air = 0
    n.breath.want = 1
    const { push, swing } = n
    n.give({ air: 0.34, fuel: 0 })
    expect(n.breath.relief).toBe(1)
    for (let k = 0; k < 60; k++) {
      n.step(DT, 0, 0)
    }
    expect(n.breath.want).toBe(0)
    expect(push / n.push).toBeCloseTo(1 - WEAK.push, 1)
    expect(swing).toBeCloseTo(1 - WEAK.swing)
    expect(n.swing).toBe(1)
  })

  test('new air means nothing to one who had enough', () => {
    const n = new Needs()
    n.give({ air: 0.34, fuel: 0 })
    expect(n.breath.relief).toBe(0)
  })

  test('for calm eyes nothing swells', () => {
    const b = new Breath(true)
    b.want = 1
    const seen = new Set<number>()
    for (let k = 0; k < 300; k++) {
      b.step(DT, 0)
      seen.add(b.out)
    }
    expect(seen.size).toBe(1)
  })
})

describe('on foot', () => {
  test('he walks slower, stops now and then, and goes on by himself', () => {
    const { pilot, step } = spentOn()
    let stood = 0
    let stops = 0
    let was = false
    let top = 0
    for (let k = 0; k < 24 / DT; k++) {
      const at = pilot.col
      step({ x: Math.floor((k * DT) / 3) % 2 === 0 ? 1 : -1 })
      stood += pilot.spent && pilot.col === at ? DT : 0
      stops += pilot.spent && !was ? 1 : 0
      was = pilot.spent
      top = Math.max(top, Math.abs(pilot.vx))
    }
    expect(top).toBeLessThan(43)
    expect(stops).toBe(2)
    expect(stood).toBeCloseTo(stops * STOPS.lasts, 0)
  })

  test('where he was sent he still comes', () => {
    const { pilot, step } = spentOn()
    pilot.goal = { col: 480, row: 300 }
    for (let k = 0; k < 9 / DT; k++) {
      step()
    }
    expect(Math.hypot(pilot.col - 480, pilot.row - 300)).toBeLessThan(3)
  })

  test('standing he bends down over his knees, and is up as soon as he goes', () => {
    const { pilot, run, step } = spentOn()
    run(STOPS.stands + 0.3)
    expect(pilot.spent).toBe(true)
    for (let k = 0; k < 4; k++) {
      step({ x: 1 })
    }
    expect(pilot.spent).toBe(false)
  })

  test('never in the water, and never in the air', () => {
    const wet = spentOn(LAKE)
    wet.run(10)
    expect(wet.pilot.spent).toBe(false)
    const { pilot, run, step } = spentOn(FLAT, true)
    run(3)
    step({ act: true })
    let up = 0
    for (; pilot.aloft; up++) {
      step()
      expect(pilot.spent && pilot.aloft).toBe(false)
    }
    expect(up).toBeGreaterThan(5)
  })

  test('he does not bend while he welds', () => {
    const { pilot, works, input, run } = bent()
    const { hands } = works
    hands.spots.seams.push(new Seam('engine', { kind: 'iron', shape: 1, id: -1 }))
    const at = hands.spots.at('engine')
    pilot.put({ col: at.x, row: at.y + ARM.breast }, null)
    run(STOPS.stands + 0.3)
    expect(pilot.spent).toBe(true)
    let fresh = true
    Object.assign(input, { down: (a: string) => (a === 'KeyF' ? 1 : 0), took: (code: string) => code === 'KeyF' && fresh && !(fresh = false) })
    run(3 * DT)
    expect(hands.busy).toBe(true)
    expect(pilot.spent).toBe(false)
  })

  test('nor with something in his arms', () => {
    const { pilot, works, step } = bent()
    works.hands.held.raise({ kind: 'iron', shape: 1, id: -1 }, pilot.col, pilot.row - 20)
    step()
    expect(pilot.spent).toBe(false)
  })

  test('nor while a leap is drawn', () => {
    const { pilot, here, input, step, run } = bent(true)
    const on = { x: here.x(pilot.col), y: here.y(pilot.row, pilot.col) - 10 }
    Object.assign(input, { mx: on.x, my: on.y, held: true })
    step({ click: on })
    input.mx = on.x - 40
    run(0.5)
    expect(pilot.bend).toBeGreaterThan(0)
    expect(pilot.spent).toBe(false)
  })

  test('nor while he shakes his head', () => {
    const { pilot, step } = bent()
    pilot.nay = NAY.s
    step()
    expect(pilot.nay).toBeGreaterThan(0)
    expect(pilot.spent).toBe(false)
  })

  test('one who boards in the middle of a stop has none of it left when he steps out again', () => {
    const { pilot, ship, afoot, step, run } = spentOn()
    for (let k = 0; k < 10 / DT && !pilot.spent; k++) {
      step({ x: 1 })
    }
    expect(pilot.spent).toBe(true)
    pilot.put({ col: ship.col, row: ship.row + LADDER.row }, null)
    expect(step({ y: -1 })).toBe(true)
    afoot.out()
    run(LADDER.from / LADDER.down + 6 * DT)
    expect(pilot.spent).toBe(false)
    expect(Math.hypot(pilot.vx, pilot.vy)).toBeGreaterThan(0)
  })

  test('with new air he stands up, his glass is clear', () => {
    const { pilot, works, run } = spentOn()
    run(2)
    expect(pilot.fog).toBeGreaterThan(0.6)
    const { needs } = works.bench
    needs.give({ air: 0.34, fuel: 0 })
    needs.step(DT, 0, 0)
    for (let k = 0; k < 60; k++) {
      needs.step(DT, 0, 0)
      run(DT)
    }
    expect(pilot.spent).toBe(false)
    expect(pilot.fog).toBe(0)
    expect(pilot.pace).toBe(1)
  })
})

describe('the picture closes in', () => {
  const bright = (much: number): Screen => {
    const s = new Screen()
    s.size(160, 100, false)
    s.px32.fill(0xffffffff)
    new Narrow().paint(s, much)
    return s
  }

  test('a little, from the corners: its middle stays as it is and nothing turns black', () => {
    const at = (s: Screen, x: number, y: number): number => s.px[(y * s.w + x) * 4]
    expect(new Set(bright(0).px32).size).toBe(1)
    const s = bright(1)
    expect(at(s, 80, 50)).toBe(255)
    expect(at(s, 2, 2)).toBeLessThan(150)
    expect(Math.min(...s.px.filter((_, k) => k % 4 === 0))).toBeGreaterThan(90)
    expect(s.px.every((v, k) => k % 4 !== 3 || v === 255)).toBe(true)
  })
})

/* A square of the picture, 8 cells a side, and how much of it has turned bluish, as a breath on glass does. */
const square = (s: Screen, x: number, y: number): number[] => Array.from({ length: 64 }, (_, k) => s.px32[(y + (k >> 3)) * s.w + x + (k & 7)])
const bluish = (cells: readonly number[]): number => cells.filter((c) => ((c >>> 16) & 0xff) > (c & 0xff)).length
const light = (cells: readonly number[]): number => cells.reduce((sum, c) => sum + (c & 0xff) + ((c >>> 8) & 0xff) + ((c >>> 16) & 0xff), 0)

describe('in the game', () => {
  let leave: () => void = () => undefined
  beforeAll(() => {
    leave = standInPage()
  })
  afterAll(() => leave())

  const flying = (): Rig => {
    const r = storyRig()
    expect((r.journey as unknown as { resume(story: object, lastsS: number): boolean }).resume(keptAt(r), 0)).toBe(true)
    expect(r.until(() => r.loop.now === r.journey.stay?.landings)).toBe(true)
    return r
  }

  test('out of her window it closes in, and her breath lies on the glass', () => {
    const r = flying()
    const { screen: s } = r
    const scene = r.journey.stay?.scene
    const seen = (want: number): { corner: number[]; glass: number[] } => {
      r.needs.breath.want = want
      s.px32.fill(0xffffffff)
      scene?.inside(s)
      return { corner: square(s, 0, 0), glass: square(s, (s.w >> 1) - 4, s.h - SILL.high - 12) }
    }
    const clear = seen(0)
    const thin = seen(1)
    expect(light(thin.corner)).toBeLessThan(light(clear.corner) * 0.6)
    expect(bluish(clear.glass)).toBe(0)
    expect(bluish(thin.glass)).toBeGreaterThan(8)
  }, 60_000)

  test('the star map stays clear of both, and of the frost on her window', () => {
    const r = flying()
    r.press('KeyM')
    expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 300)).toBe(true)
    const painted = (want: number): Uint32Array => {
      r.needs.breath.want = want
      r.loop.now?.paint(r.screen, 0)
      return r.screen.px32.slice()
    }
    const clear = painted(0)
    expect(painted(1)).toEqual(clear)
    const rim = (air: number): number[] => {
      r.needs.air = air
      r.loop.now?.paint(r.screen, 0)
      return square(r.screen, 0, 0)
    }
    expect(rim(0)).toEqual(rim(1))
  }, 60_000)

  test('on the ground it closes in as well', () => {
    withWorker((worker) => {
      const on = landing(worker)
      on.go(40, () => on.scene.phase === 'foot')
      expect(on.scene.phase).toBe('foot')
      const { ports } = on.scene as unknown as { ports: { dash: object; needs: Needs } }
      Object.assign(ports.dash, { narrow: new Narrow(), chart: { paint: () => undefined }, paint: () => undefined })
      on.input.seen = false
      const s = new Screen()
      s.size(720, 450, false)
      const corner = (want: number): number => {
        ports.needs.breath.want = want
        on.scene.paint(s, 0)
        return light(square(s, 0, 0))
      }
      const clear = corner(0)
      expect(clear).toBeGreaterThan(1000)
      expect(corner(1)).toBeLessThan(clear * 0.6)
    })
  }, 60_000)
})

test('calm eyes are passed on to his breath', async () => {
  const page = openPage()
  const extra: Record<string, unknown> = {
    innerWidth: 1440, innerHeight: 900, location: new URL('http://localhost/'), history: { state: null, replaceState: () => undefined }, requestAnimationFrame: () => 0,
    ImageData: class { constructor(readonly data: unknown, readonly width: number, readonly height: number) {} },
  }
  const were = Object.keys(extra).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const)
  for (const [key, value] of Object.entries(extra)) {
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true })
  }
  const canvas = Object.assign(new EventTarget(), { style: {}, getContext: () => ({}) })
  Object.assign(page.doc, { createElement: () => canvas, body: { append: () => undefined } })
  let made: Needs | null = null
  const opening = spyOn(Journey.prototype, 'opening').mockImplementation(function (this: Journey) {
    made = (this as unknown as { ports: { needs: Needs } }).ports.needs
    return { bake: () => true, step: () => undefined, paint: () => undefined } as unknown as ReturnType<Journey['opening']>
  })
  setMotionSetting('on')
  try {
    /* A module of its own: another file of the suite stands a stub in for this one. */
    const own = '../src/story/startStory?breath'
    const { startStory } = (await import(own)) as typeof import('../src/story/startStory')
    void startStory({ kind: 'fresh', seed: 1, options: { count: 10000, gasFraction: 0.75, darkEnergy: 0 } as never }, { store: null, mode: 'story', notice: null }, null)
    const breath = (made as Needs | null)?.breath
    const seen = new Set<number>()
    for (let k = 0; breath !== undefined && k < 300; k++) {
      breath.want = 1
      breath.step(DT, 0)
      seen.add(breath.out)
    }
    expect(seen.size).toBe(1)
  } finally {
    setMotionSetting('auto')
    opening.mockRestore()
    for (const [key, was] of were) {
      Reflect.deleteProperty(globalThis, key)
      if (was !== undefined) {
        Object.defineProperty(globalThis, key, was)
      }
    }
    page.leave()
  }
})
