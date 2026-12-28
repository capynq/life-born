import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { GroundCard } from '../src/story/dash/card/groundCard'
import { ANSWER, ASK } from '../src/story/dash/answer/answer.constants'
import { Voice } from '../src/story/dash/answer/voice'
import { PLACES, SILL } from '../src/story/dash/dash.constants'
import { Flight } from '../src/story/flight/flight'
import type { Input } from '../src/story/flight/input'
import { isWorth } from '../src/story/rounds/facts'
import { ARM } from '../src/story/hands/hands.constants'
import { Finds, noFinds } from '../src/story/hands/finds'
import type { Load } from '../src/story/hands/things/load'
import type { Cue } from '../src/story/hints/cue'
import { SHEET } from '../src/story/hints/film/film.constants'
import { placeOf } from '../src/story/hints/film/reel'
import { GroundCues } from '../src/story/hints/groundCues'
import { SkyCues } from '../src/story/hints/skyCues'
import type { FlightScene } from '../src/story/play/flightScene'
import { landing, withWorker } from './helpers/storyGround'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

/* It knows of no world. */
const BLIND = { key: () => 'q' as const, where: () => null }

const W = 720
const H = 450
const DT = 1 / 60
const { frame, seed } = openAge600()
const system = flownSystem(firstStar(frame, seed))

/* An input with no page: keys that were pressed, and a pointer. */
const hand = () => {
  const fresh = new Set<string>()
  const input = {
    mx: 200, my: 100, seen: true, byMouse: true, held: false, clicked: false,
    took: (code: string) => fresh.delete(code), down: () => 0,
    click() { const was = this.clicked; this.clicked = false; return was },
  }
  return { input, ask: () => void fresh.add(ASK) }
}

describe('her gauges, asked by the key', () => {
  const asked = () => {
    const { input, ask } = hand()
    const flight = new Flight(system)
    flight.look(W, H)
    const voice = new Voice(flight, input as unknown as Input, new Finds(noFinds(null)), { over: false })
    const run = (s: number): void => {
      for (let t = 0; t < s; t += DT) {
        voice.step(DT, W, H)
      }
    }
    const click = (): boolean => {
      input.clicked = true
      voice.press()
      return input.click()
    }
    const onGauge = (of: keyof typeof PLACES) => Object.assign(input, { mx: W / 2 + PLACES[of], my: H - SILL.high + SILL.row })
    return { input, ask, voice, run, click, onGauge }
  }
  test('open first what she lacks most; pressed again they shut it, and soon after that go on to the next', () => {
    const { ask, voice, run } = asked()
    const of = (): string | null => (ask(), run(0.1), voice.answers.of)
    expect([of(), of(), of(), of(), of()]).toEqual(['air', null, 'clock', null, 'fuel'])
    expect(of()).toBeNull()
    const round = Array.from({ length: 20 }, of)
    expect(new Set(round)).toEqual(new Set(['air', 'clock', 'fuel', 'hull', null]))
    run(ANSWER.again + 0.1)
    expect(of()).toBe('air')
  })
  test('leave every click elsewhere to the flight, and keep only one on a gauge', () => {
    const { ask, voice, run, click, onGauge } = asked()
    ask()
    run(0.2)
    expect(voice.answers.over).toBe('air')
    expect(click()).toBe(true)
    onGauge('air')
    expect(click()).toBe(false)
  })
  test('go on under a pointer that rests on one, until it is moved', () => {
    const { input, ask, voice, run, onGauge } = asked()
    onGauge('fuel')
    run(0.2)
    expect(voice.answers.over).toBe('fuel')
    ask()
    run(0.2)
    expect(voice.answers.over).toBe('air')
    input.mx += 3
    run(0.2)
    expect(voice.answers.over).toBe('fuel')
  })
})

describe('the hints while she flies', () => {
  test('never lie over her, wherever the world is that they are about', () => {
    const found = system.worlds.find((w) => w.parent === null && isWorth(w))
    if (found === undefined) {
      throw new Error('no world')
    }
    const world = { ...found, id: 0 }
    const z = 60 / world.r
    const size = 24
    const at = (angle: number, d: number, home: boolean): readonly Cue[] => {
      const ship = { x: world.x - (Math.cos(angle) * d) / z, y: world.y - (Math.sin(angle) * d) / z, main: { x: 0 }, field: { world: home ? world : null } }
      const lens = { px: W / 2, py: H / 2, w: W, h: H, z, x: (x: number) => W / 2 + (x - ship.x) * z, y: (y: number) => H / 2 + (y - ship.y) * z }
      const flight = { ship, lens, size, system: { ...system, worlds: [world], facts: system.facts }, pilot: { goal: null }, far: { of: () => null }, whole: { open: false }, needs: { air: 1, fuel: 1, hurt: () => false } }
      const scene = { flight, share: 1, scout: { share: 1, ray: { up: { x: 0 } } }, voice: null, dash: { chart: { over: false, at: { x: 0, y: 0 } } } }
      return new SkyCues(scene as unknown as FlightScene, new Finds(noFinds(null)), { did: () => undefined, leaps: () => false }).cues()
    }
    const over: string[] = []
    const seen = new Set<string>()
    for (let a = 0; a < 16; a++) {
      for (const d of [30, 75, 90, 120, 160]) {
        for (const home of [true, false]) {
          for (const cue of at((a / 8) * Math.PI, d, home)) {
            const { x, y } = placeOf({ w: W, h: H }, cue)
            const r = size / 2
            seen.add(cue.act)
            if (x < W / 2 + r && x + SHEET.w > W / 2 - r && y < H / 2 + r && y + SHEET.h > H / 2 - r) {
              over.push(`${cue.act} ${a} ${d}`)
            }
          }
        }
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['scan', 'go', 'whole']))
    expect(over).toEqual([])
  })
})

describe('on a ground', () => {
  const landed = () => withWorker((worker) => {
    const { scene, go, input } = landing(worker)
    go(40, () => scene.phase === 'foot' && scene.afoot.pilot.climb === 0)
    const { pilot } = scene.afoot
    const { bench } = scene.works
    pilot.goal = null
    bench.water = () => null
    bench.yard.things.length = 0
    Object.assign(input, { mx: -999, my: -999 })
    const lay = (kind: Load, d: number): void => void bench.yard.things.push({ kind, col: pilot.col + d, row: pilot.row, air: null } as never)
    const lore = scene.ports.finds.lore
    const card = new GroundCard(scene, input, lore, BLIND, true)
    const run = (s: number): void => {
      for (let t = 0; t < s; t += DT) {
        card.step(DT)
      }
    }
    const press = (): void => {
      Reflect.get(input, 'fresh').add(ASK)
      card.step(DT)
    }
    const lit = (): number => (Reflect.get(card, 'lit') as unknown[]).length
    /* The key, until it asks about that. */
    const askFor = (of: string): void => {
      for (let k = 0; k < 9 && card.asked?.of !== of; k++) {
        press()
      }
      expect(card.asked?.of as string).toBe(of)
    }
    return { scene, input, pilot, bench, lay, lore, card, run, press, lit, askFor }
  })

  test('the keys show the way to a thing before the hand that takes it', () => {
    const { scene, input, lay, bench } = landed()
    scene.step(DT)
    const far = (d: number): boolean | undefined => {
      bench.yard.things.length = 0
      lay('iron', d)
      scene.works.hands.nearby.clear()
      scene.works.hands.nearby.step(DT, true)
      return new GroundCues(scene, input, () => undefined).cues().find((k) => k.act === 'take')?.far
    }
    expect(far(ARM.reach + 30)).toBe(true)
    expect(far(ARM.reach - 10)).toBe(false)
  })

  test('only what was found out to help is lit: life is not water', () => {
    const { bench, lore, askFor, run, lit } = landed()
    lore.note('ground', 'life')
    bench.water = () => 'water'
    askFor('air')
    run(1)
    expect(lit()).toBe(0)
    bench.water = () => 'green'
    run(1)
    expect(lit()).toBe(1)
    lore.note('ground', 'water')
    bench.water = () => 'water'
    run(1)
    expect(lit()).toBe(1)
  })

  test('what helps is lit with the card and not after it, and again when she is asked anew', () => {
    const { bench, card, lore, askFor, run } = landed()
    lore.note('ground', 'water')
    bench.water = () => 'water'
    const screen = new Screen()
    screen.size(W, H, false)
    const painted = (s: number): number => {
      for (let t = 0; t < s; t += DT) {
        card.step(DT)
        card.paint(screen)
      }
      return (Reflect.get(card, 'lit') as unknown[]).length
    }
    askFor('air')
    expect(painted(0.1)).toBe(1)
    card.rest()
    expect(card.asked).toBeNull()
    expect(painted(0.1)).toBe(0)
    run(0.1)
    askFor('air')
    expect(painted(0.1)).toBe(1)
  })

  test('what was lit for one gauge goes with it', () => {
    const { bench, lore, askFor, run, lit } = landed()
    lore.note('ground', 'water')
    bench.water = () => 'water'
    askFor('air')
    run(1)
    expect(lit()).toBe(1)
    askFor('clock')
    expect(lit()).toBe(0)
  })

  test('the key wins over a pointer that rests on her, until it is moved', () => {
    const { scene, input, card, run, press } = landed()
    const { here, ship } = scene
    const spot = { mx: here.x(ship.col), my: here.y(ship.row, ship.col) - 12 }
    scene.works.hands.spots.wanting.length = 0
    Object.assign(input, spot)
    run(1)
    const rested = card.asked
    expect(rested).not.toBeNull()
    press()
    expect(card.asked?.of).toBe('air')
    press()
    expect(card.byKey).toBe(false)
    press()
    expect(card.asked?.of).toBe('clock')
    const { asked } = card
    run(1)
    expect(card.asked).toEqual(asked)
    input.mx += 2
    run(1)
    expect(card.asked).toEqual(rested)
  })
})
