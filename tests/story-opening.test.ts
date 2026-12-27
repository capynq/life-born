import { describe, expect, spyOn, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Input } from '../src/story/flight/input'
import { Needs } from '../src/story/flight/needs'
import { Matter } from '../src/story/sky/matter'
import { Castaway } from '../src/story/start/castaway'
import { ANEW } from '../src/story/start/near/near.constants'
import { NearShip, type Stand } from '../src/story/start/near/nearShip'
import { Raster } from '../src/story/start/near/raster'
import { Opening, type Left, type OpeningPorts } from '../src/story/start/opening'
import { Fire } from '../src/story/start/fire'
import { Link } from '../src/story/start/link'
import { LOOKS_S, NEARER, RUNS_AT, THROWN, WAKES } from '../src/story/start/start.constants'
import { foundIn } from '../src/story/start/wait/foundIn'
import { Haze } from '../src/story/start/wait/haze'
import { SERVES, TORN } from '../src/story/start/wait/haze.constants'
import { ageOf, Loading, shareAt } from '../src/story/start/wait/loading'
import { LAID, SHOWN } from '../src/story/start/wait/loading.constants'
import { Zoom } from '../src/story/start/wait/zoom'
import { C } from '../src/render/palette'
import type { SimClient } from '../src/worker/client'
import type { FrameData } from '../src/worker/protocol'
import { openAge600 } from './helpers/storyStar'

const { frame, seed } = openAge600()
const screen = new Screen()
screen.size(320, 200, false)
const LOOKS = { x: 0, y: 0, side: 0, engine: false }

describe('the ship before she flies', () => {
  test('thrown she tumbles, less and less; with reduced motion only a hand turns her', () => {
    const turned = (calm: boolean, side = 0): number[] => {
      const ship = new Castaway(calm)
      ship.thrown()
      ship.step(0, LOOKS, 1)
      const from = ship.pose.heading
      return [2, 12].map((s) => {
        for (let k = 0; k < s * 60; k++) {
          ship.step(1 / 60, { ...LOOKS, side }, 1)
        }
        return Math.abs(ship.pose.heading - from)
      })
    }
    const [soon, late] = turned(false)
    expect(soon).toBeGreaterThan(1)
    expect((late - soon) / 12).toBeLessThan(soon / 2)
    expect(turned(true)).toEqual([0, 0])
    expect(turned(true, 1)[0]).toBeGreaterThan(0.4)
  })
})

describe('the ship from near', () => {
  const needs = new Needs()
  const ship = new NearShip(true)
  while (!ship.bake(needs)) {
    /* A piece a call. */
  }
  const stand = (more: Partial<Stand> = {}): Stand => ({ x: 160, y: 100, len: 150, light: 0, much: 1, fire: 0, awake: 0, ...more })
  const picture = (at: Stand): Screen => {
    const s = new Screen()
    s.size(320, 200, false)
    s.px32.fill(0xff000000)
    ship.step(ANEW.everyS, 0, 0, 0)
    ship.paint(s, at)
    return s
  }
  /* Mean brightness of what is drawn on one side of her middle, across the light. */
  const side = (s: Screen, from: number, to: number): number => {
    let sum = 0
    let n = 0
    for (let y = 20; y < 180; y++) {
      for (let x = from; x < to; x++) {
        const o = (y * 320 + x) * 4
        const much = s.px[o] + s.px[o + 1] + s.px[o + 2]
        n += much > 0 ? 1 : 0
        sum += much
      }
    }
    return sum / Math.max(1, n)
  }

  test('she is no turning image: the side toward the light is the bright one, however she lies', () => {
    for (const heading of [0.3, 1.6, 2.9, 4.4]) {
      ship.heading = heading
      const right = picture(stand({ light: 0 }))
      const left = picture(stand({ light: Math.PI }))
      expect(side(right, 160, 320) / side(right, 0, 160)).toBeGreaterThan((side(left, 160, 320) / side(left, 0, 160)) * 1.25)
    }
  })

  test('she stays within the picture at any size, and her lamps are out until she wakes', () => {
    for (const len of [3, 40, 150, 700]) {
      expect(() => picture(stand({ len }))).not.toThrow()
    }
    const sum = (s: Screen): number => s.px.reduce((all, much, k) => all + (k % 4 === 3 ? 0 : much), 0)
    expect(sum(picture(stand({ awake: 1 })))).toBeGreaterThan(sum(picture(stand({ awake: 0 }))))
  })

  test('her body is painted anew only when one could tell: after a while, or once she has moved a little', () => {
    const painted = spyOn(Raster.prototype, 'open')
    const s = new Screen()
    s.size(320, 200, false)
    const after = (dt: number, more: Partial<Stand> = {}): number => {
      painted.mockClear()
      ship.step(dt, 0, 0, 0)
      ship.paint(s, stand(more))
      return painted.mock.calls.length
    }
    after(ANEW.everyS)
    s.px32.fill(0xff000000)
    expect(after(ANEW.everyS / 4)).toBe(0)
    expect(side(s, 0, 320)).toBeGreaterThan(20)
    expect(after(0, { x: 160.5 })).toBe(0)
    expect(after(0, { x: 160 + ANEW.moved + 0.5 })).toBe(1)
    expect(after(0, { x: 160 + ANEW.moved + 0.5, len: 156 })).toBe(1)
    expect(after(ANEW.everyS)).toBe(1)
    painted.mockRestore()
  })
})

describe('what one waits in', () => {
  const matter = new Matter()
  matter.take(frame, 0)

  test('a picture of the clouds serves for a moment, not once the view has moved', () => {
    const haze = new Haze()
    haze.take(matter)
    for (let k = 0; k < TORN.side; k++) {
      haze.bake()
    }
    haze.step(9)
    const view = { u: haze.u, v: haze.v, box: 700 }
    const seen = (more: Partial<typeof view>, a = 1): Uint32Array => {
      haze.paint(screen, { ...view, ...more }, a, false)
      return screen.px32.slice()
    }
    const first = seen({})
    expect(new Set(first).size).toBeGreaterThan(5)
    expect(seen({ u: view.u + 0.5 / view.box }, 0.5)).toEqual(first)
    expect(seen({ u: view.u + 9 / view.box })).not.toEqual(first)
    haze.step(SERVES.forS)
    expect(seen({}, 0.5)).not.toEqual(first)
  })

  test('the fire is painted in one frame and lit in the next, and its light is laid on every one', () => {
    const fire = new Fire()
    let painted = 0
    const row = (): number => {
      fire.step(screen, 1, (fb) => {
        painted++
        fb.pixels.fill(C.white, 0, fb.width * 4)
      })
      screen.px32.fill(0xff000000)
      fire.lay(screen, true)
      return screen.px32[0] & 0xff
    }
    expect([1, 2, 3, 4, 5].map(row).every((red) => red > 200)).toBe(true)
    expect(painted).toBe(3)
    expect(screen.px32[screen.w * 100]).toBe(0xff000000)
  })

  test('the bodies are looked at only every so often, and then the newest', () => {
    const client = { latest: { ...frame }, onFrame: () => undefined as void, drainEvents: () => [], drainFeed: () => [] }
    const link = new Link(client as unknown as SimClient, seed)
    const took = spyOn(link.matter, 'take')
    const looks = (everyS: number): number => {
      link.everyS = everyS
      took.mockClear()
      for (let k = 0; k < 60; k++) {
        client.latest = { ...frame, time: client.latest.time + 1 }
        client.onFrame()
        link.step(1 / 60)
      }
      expect(link.matter.share).toBeLessThanOrEqual(1)
      return took.mock.calls.length
    }
    expect(looks(0)).toBe(60)
    expect(looks(LOOKS_S)).toBeLessThanOrEqual(1 / LOOKS_S)
    expect(looks(LOOKS_S)).toBeGreaterThanOrEqual(1 / LOOKS_S - 1)
  })
})

describe('the wheel', () => {
  test('each notch does the same, and an end gives way a little and holds', () => {
    const zoom = new Zoom()
    const run = (notches: number): number => {
      zoom.turn(notches)
      for (let k = 0; k < 180; k++) {
        zoom.step(1 / 60)
      }
      return zoom.share
    }
    const first = zoom.share
    const near = run(-1)
    expect(near / first).toBeCloseTo(first / run(1) * near / first, 3)
    expect(run(-60)).toBeCloseTo(NEARER.most, 2)
    zoom.turn(-60)
    zoom.step(0.1)
    expect(zoom.share).toBeGreaterThan(NEARER.most)
    expect(zoom.share).toBeLessThan(NEARER.most * 1.12)
    expect(run(90)).toBeCloseTo(NEARER.least, 3)
  })
})

describe('the bar', () => {
  test('goes on all the time, is well on when the first star may come, nearly full when most have, and is never full by itself', () => {
    let last = -1
    for (let year = 0; year < 6e9; year += 2e7) {
      expect(shareAt(year)).toBeGreaterThan(last)
      last = shareAt(year)
    }
    expect(shareAt(1e9)).toBeGreaterThan(0.65)
    expect(shareAt(1.5e9)).toBeGreaterThan(0.8)
    expect(shareAt(6e9)).toBeLessThan(1)
  })

  test('never goes back, not even when the years do, and fills once she has her star', () => {
    const loading = new Loading()
    let last = 0
    for (const year of [0, 2e8, 1.9e8, 7e8, 0, 1.2e9]) {
      for (let k = 0; k < 60; k++) {
        loading.step(1 / 60, year, false)
        expect(loading.share).toBeGreaterThanOrEqual(last)
        last = loading.share
      }
    }
    expect(last).toBeLessThan(0.9)
    for (let k = 0; k < 60; k++) {
      loading.step(1 / 60, 1.2e9, true)
    }
    expect(loading.share).toBeGreaterThan(0.99)
  })

  test('a run that begins at a great age begins with an empty bar', () => {
    const loading = new Loading()
    loading.step(1 / 60, 4e9, false)
    expect(loading.share).toBe(0)
  })

  test('reads on the brightest gas, also while it comes, and leaves the rest of the picture alone', () => {
    const loading = new Loading()
    loading.step(1 / 60, 4e8, false)
    const s = new Screen()
    s.size(720, 450, false)
    const bright = 0xffb0d8f0
    const light = (o: number): number => (s.px32[o] & 0xff) + ((s.px32[o] >> 8) & 0xff) + ((s.px32[o] >> 16) & 0xff)
    for (const show of [0.5, 1]) {
      s.px32.fill(bright)
      loading.paint(s, show)
      /* Between the figures and the bar nothing is written. */
      const row = (LAID.y + 13) * s.w
      expect(light(row + 360)).toBeLessThan(light(0) * (1 - show * 0.6))
      const steps = Array.from({ length: s.w - 1 }, (_, i) => Math.abs(light(row + i + 1) - light(row + i)))
      expect(Math.max(...steps)).toBeLessThan(60)
      expect(s.px32[row + 100]).toBe(bright)
      expect(s.px32[80 * s.w + 360]).toBe(bright)
    }
  })

  test('the age is the universe’s own', () => {
    expect([0, 4.129e8, 9.999e8, 1e9, 1.518e9].map((y) => Object.values(ageOf(y)).join(' '))).toEqual(['0 million years', '412 million years', '999 million years', '1.00 billion years', '1.51 billion years'])
  })
})

/* An opening whose universe and burst are told by the test. */
function openingRig(more: Partial<OpeningPorts> = {}) {
  const world = { age: -1, year: 0 }
  let runTo = -1
  const sent: string[] = []
  const pace: (string | number)[] = []
  const left: Left[] = []
  const keys = new Set<string>()
  const taps = new Set<string>()
  let notches = 0
  let asked = 0
  const matter = new Matter()
  matter.take(frame, 0)
  const ports = {
    link: { matter, seed, get frame() { return { ...frame, worldYear: world.year, runTo } }, get age() { return world.age }, client: { command: (c: { type: string }) => sent.push(c.type) }, tempo: { plain: () => pace.push('plain'), sleep: (year: number) => { runTo = year; pace.push(year) }, rest: () => pace.push('rest') } },
    universe: { paint: () => undefined },
    burst: { meet: () => undefined, paint: () => undefined },
    input: { mx: 0, my: 0, seen: false, held: false, down: (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0), took: (code: string) => taps.delete(code), letGo: () => keys.clear() },
    wheel: { take: () => { const n = notches; notches = 0; return n } },
    needs: new Needs(),
    calm: false,
    ask: (f: FrameData) => Promise.resolve(foundIn({ ...f, worldYear: frame.worldYear }, seed)),
    thrown: () => { asked++; return { x: 160, y: 90, size: 40, lean: 0.2 } },
    onward: (l: Left) => left.push(l),
    ...more,
  } as unknown as OpeningPorts
  const opening = new Opening(ports)
  opening.fit(screen)
  let clock = 0
  const run = (s: number): void => {
    for (let t = 0; t < s - 1e-9; t += 0.05) {
      clock += 0.05
      opening.step(0.05)
      opening.paint(screen, clock)
    }
  }
  const burst = (): void => {
    world.age = 0
    run(0.05)
  }
  return { opening, link: ports.link, sent, pace, left, world, keys, run, burst, asked: () => asked, turn: (n: number) => { notches = n }, tap: (code: string) => { taps.add(code) } }
}

test('a key held when the keys become hers counts from its next press', () => {
  const input = new Input(new EventTarget() as never as HTMLElement, () => 1)
  const key = (type: string, repeat = false): boolean => dispatchEvent(Object.assign(new Event(type), { code: 'KeyD', repeat }))
  key('keydown')
  expect(input.down('KeyD')).toBe(1)
  input.letGo()
  key('keydown', true)
  expect(input.down('KeyD')).toBe(0)
  expect(input.took('KeyD')).toBe(false)
  key('keyup')
  key('keydown')
  expect(input.down('KeyD')).toBe(1)
  key('keyup')
})

describe('from the touch to the first star', () => {
  test('dark until the burst is there; then it asks once where the touch left him, and he is home before one waits', () => {
    const rig = openingRig()
    rig.run(1)
    expect([rig.asked(), rig.opening.place, new Set(screen.px32).size]).toEqual([0, 'none', 1])
    rig.burst()
    expect([rig.asked(), rig.opening.ship.near.manned]).toEqual([1, false])
    rig.run(SHOWN.to + 1)
    expect([rig.asked(), rig.opening.ship.near.manned, rig.opening.place]).toEqual([1, true, 'waits'])
    expect(rig.sent).toEqual([])
  })

  test('the burst keeps its own time, then the universe goes as fast as it can from look to look, and one star is handed on once', async () => {
    const rig = openingRig()
    rig.burst()
    rig.run(RUNS_AT - 0.1)
    expect(rig.pace).toEqual(['plain'])
    rig.run(8)
    expect(rig.pace).toEqual(['plain', 1e9])
    expect(rig.link.everyS).toBe(LOOKS_S)
    rig.world.year = 1e9
    rig.run(0.1)
    await Bun.sleep(0)
    rig.run(0.1)
    expect(rig.pace.at(-1)).toBe('rest')
    expect(rig.link.everyS).toBe(0)
    expect(rig.left.length).toBe(0)
    rig.run(WAKES.lastsS + 1)
    expect(rig.left.length).toBe(1)
    expect(rig.left[0].found.facts.planets.length).toBeGreaterThan(1)
    expect(rig.pace.filter((p) => p === 'rest').length).toBe(1)
  })

  test('until her star is found no key is offered and none does anything; the wheel and the keys that zoom are, and do', async () => {
    const drift = async (...held: string[]) => {
      const rig = openingRig()
      held.forEach((k) => rig.keys.add(k))
      rig.burst()
      const places = new Set<string>()
      for (let k = 0; k < 40; k++) {
        rig.run(0.2)
        places.add(rig.opening.place)
      }
      const heading = rig.opening.ship.pose.heading
      return { rig, places: [...places], heading }
    }
    const still = await drift()
    const pressed = await drift('KeyD', 'KeyW')
    expect(pressed.heading).toBe(still.heading)
    expect(pressed.places).toEqual(['none', 'waits'])
    const { rig } = pressed
    const was = rig.opening.zoom.share
    rig.turn(-3)
    rig.run(1)
    expect(rig.opening.zoom.share).toBeGreaterThan(was * 1.3)
    const wheeled = rig.opening.zoom.share
    rig.tap('Minus')
    rig.run(1)
    const farther = rig.opening.zoom.share
    expect(farther).toBeLessThan(wheeled * 0.8)
    rig.tap('Equal')
    rig.run(1)
    expect(rig.opening.zoom.share).toBeGreaterThan(farther * 1.2)
    rig.world.year = 1e9
    rig.run(0.1)
    await Bun.sleep(0)
    rig.run(WAKES.keysFrom + 0.2)
    expect(rig.opening.place).toBe('drift')
    const turned = (): number => {
      const before = rig.opening.ship.pose.heading
      rig.run(0.6)
      return rig.opening.ship.pose.heading - before
    }
    const alone = turned()
    rig.keys.add('KeyD')
    expect(turned()).toBeGreaterThan(alone + 0.2)
  })

  test('the view never jumps: she grows and shrinks a little a frame, in the burst, under the wheel and as she wakes', async () => {
    const rig = openingRig()
    rig.burst()
    let last = 0
    const smoothly = (s: number): void => {
      for (let t = 0; t < s; t += 0.05) {
        rig.run(0.05)
        const { len } = rig.opening.ship.pose
        if (last > 30) {
          expect(Math.abs(Math.log(len / last))).toBeLessThan(0.16)
        }
        last = len
      }
    }
    smoothly(SHOWN.to + 5)
    rig.turn(-20)
    smoothly(2)
    expect(last).toBeGreaterThan(screen.h)
    rig.turn(40)
    smoothly(2)
    rig.world.year = 1e9
    rig.run(0.05)
    await Bun.sleep(0)
    smoothly(WAKES.lastsS)
    expect(last / (screen.h / 450)).toBeCloseTo(THROWN.rest, 0)
  })

  test('what the wheel was turned before she drifted does not zoom her', () => {
    let notches = -5
    const rig = openingRig({ begun: true, wheel: { take: () => { const n = notches; notches = 0; return n } } })
    rig.run(1)
    expect(rig.opening.zoom.share).toBeCloseTo(NEARER.first, 5)
  })

  test('whose star is lost sees her within a few seconds, though no scene has made her before', () => {
    const rig = openingRig({ begun: true })
    rig.world.age = 0
    let frames = 0
    const near = rig.opening.ship.near as unknown as { body: object | null }
    while (near.body === null && frames < 1000) {
      rig.run(0.05)
      frames++
    }
    expect(frames / 60).toBeLessThan(2.5)
  })

  test('whose star is lost drifts on at once: no point, no burst, the looks go on', () => {
    const rig = openingRig({ begun: true })
    rig.world.age = 0
    rig.world.year = 2.31e9
    rig.run(0.2)
    expect(rig.opening.place).toBe('waits')
    expect(rig.sent).toEqual([])
    expect(rig.pace).toEqual([2.4e9])
    expect(rig.opening.loading.share).toBeLessThan(0.02)
  })
})
