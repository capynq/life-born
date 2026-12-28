import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { GroundCard } from '../src/story/dash/card/groundCard'
import { ANSWER } from '../src/story/dash/answer/answer.constants'
import { PLACES, SILL } from '../src/story/dash/dash.constants'
import { Hints } from '../src/story/hints/hints'
import type { Telling } from '../src/story/play/telling'
import type { Aims } from '../src/story/wish/aims'
import type { Wishing } from '../src/story/wish/wish'
import { THINKS } from '../src/story/wish/wish.constants'
import { free, inside, stayOf } from './helpers/postRig'
import { answerGround, openPage, storyAt, wakeStory } from './helpers/storyPage'
import { firstStar, openAge600 } from './helpers/storyStar'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'

const DT = 1 / 60
const told = (landings: object): Telling => Reflect.get(landings, 'told') as Telling
const wishOf = (landings: object): Wishing => Reflect.get(Reflect.get(told(landings), 'aims') as Aims, 'wish') as Wishing
const signOf = (landings: object): number => (Reflect.get(wishOf(landings), 'share') as { x: number }).x

describe('nothing silences his wish in space', () => {
  let leave: () => void = () => undefined
  beforeAll(() => {
    leave = standInPage()
  })
  afterAll(() => leave())

  function begun() {
    const r = storyRig()
    expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
    expect(r.until(() => free(r))).toBe(true)
    const { scene, landings, finds } = stayOf(r)
    const hints = new Hints(finds.lore, { mouse: false })
    const seen = { thought: false, sign: false, ring: false, tip: false }
    const run = (secs: number, each: (t: number) => void = () => undefined): void => {
      for (let t = 0; t < secs; t += DT) {
        each(t)
        r.tick(DT)
        if (r.loop.now !== null) {
          hints.step(DT, r.loop.now)
        }
        seen.thought ||= wishOf(landings).thinking
        seen.sign ||= signOf(landings) > 0.9
        seen.ring ||= scene.beacon?.world != null
        seen.tip ||= hints.cue !== null
      }
    }
    return { r, scene, landings, hints, seen, run }
  }
  type Begun = ReturnType<typeof begun>
  const at = (r: Rig, x: number, y: number): void => void Object.assign(r.input, { mx: x, my: y, seen: true })
  const onGauge = (r: Rig, of: keyof typeof PLACES): void => at(r, r.screen.w / 2 + PLACES[of], r.screen.h - SILL.high + SILL.row)
  const ALL = { thought: true, sign: true, ring: true, tip: true }

  /* What he may leave as it is for as long as he likes, and all of his own still comes. */
  const RESTS: Record<string, (s: Begun, t: number) => void> = {
    'the pointer on the gauge of her hull': ({ r }) => onGauge(r, 'hull'),
    'the pointer on the gauge of her fuel': ({ r }) => onGauge(r, 'fuel'),
    'the pointer on the gauge of his air': ({ r }) => onGauge(r, 'air'),
    'the pointer on the clock': ({ r }) => onGauge(r, 'clock'),
    'the pointer on the broken glass': ({ r }) => at(r, r.screen.w * 0.81, r.screen.h * 0.12),
    'the pointer on the button of the star map': ({ r, scene }) => at(r, scene.dash.chart.at.x, scene.dash.chart.at.y),
    'the pointer on the ringed world': ({ r, scene }) => {
      const w = scene.beacon?.world
      if (w != null) {
        at(r, scene.flight.lens.x(w.x), scene.flight.lens.y(w.y))
      }
    },
    'her key pressed again and again': ({ r }, t) => {
      if (t % 3 < DT) {
        r.press('KeyI')
      }
    },
  }
  for (const [name, does] of Object.entries(RESTS)) {
    test(name, () => {
      const s = begun()
      s.run(THINKS.waits * 2, (t) => does(s, t))
      expect(s.seen).toEqual(ALL)
    }, 60000)
  }

  /* While he does these a film would be in his way: his sign stands in its place all the same. */
  const HELD: Record<string, string> = { 'her engine': 'KeyW', 'a key that turns her': 'KeyD', 'the look about': 'KeyQ', 'the key to leave': 'ShiftLeft' }
  for (const [name, code] of Object.entries(HELD)) {
    test(`${name}, held without end`, () => {
      const s = begun()
      s.r.press(code)
      s.r.keys.add(code)
      s.run(THINKS.waits + 4)
      expect(s.seen).toMatchObject({ sign: true, ring: true })
      s.r.keys.clear()
      s.run(THINKS.waits)
      expect(s.seen.thought || s.seen.tip).toBe(true)
    }, 60000)
  }

  test('the whole system left in the picture: his sign stands there too', () => {
    const s = begun()
    s.r.wheel(50)
    s.run(THINKS.waits + 4)
    expect(s.scene.flight.whole.open).toBe(true)
    expect(signOf(s.landings)).toBeGreaterThan(0.9)
  }, 60000)

  test('a card goes as he sets off, by the way back and once it was read, and comes anew by a click or when he left it', () => {
    const { r, scene, run } = begun()
    const of = (): string | null => scene.voice?.answers.of ?? null
    const opens = (): void => {
      at(r, 300, 100)
      run(0.1)
      onGauge(r, 'fuel')
      run(1)
      expect(of()).toBe('fuel')
    }
    opens()
    r.keys.add('KeyW')
    run(0.1)
    expect(of()).toBeNull()
    r.keys.clear()
    run(1)
    expect(of()).toBeNull()
    opens()
    r.press('Escape')
    run(0.1)
    expect(of()).toBeNull()
    opens()
    run(ANSWER.rests)
    expect(of()).toBeNull()
    Object.assign(r.input, { clicked: true })
    run(0.1)
    expect(of()).toBe('fuel')
    at(r, 300, 100)
    r.press('KeyI')
    run(0.1)
    expect(of()).toBe('air')
    r.press('Escape')
    run(0.1)
    expect(of()).toBeNull()
  }, 60000)
})

describe('nothing silences his wish on a ground', () => {
  const { frame } = openAge600()
  let page: ReturnType<typeof openPage>
  beforeEach(() => void (page = openPage()))
  afterEach(() => page.leave())

  /* He has just climbed out, and has not thought of anything yet. */
  function landed() {
    const s = wakeStory(frame, 7, storyAt(firstStar(frame, 7)))
    s.step(5)
    const { stay } = s.journey
    if (stay === null) {
      throw new Error('she did not come to her star')
    }
    const { landings, scene } = stay
    const { ship, system } = scene.flight
    const w = scene.beacon?.to ?? system.worlds[0]
    Object.assign(ship, { x: w.x + w.r, y: w.y, vx: w.vx, vy: w.vy })
    ship.feel(system)
    s.step(0.1)
    s.lore.did('land')
    landings.begin(w, 0, 0)
    answerGround()
    s.step(8)
    const { land } = landings
    expect(land.phase).toBe('foot')
    const seen = { thought: false, sign: false }
    const run = (secs: number, each: () => void = () => undefined): void => {
      for (let t = 0; t < secs; t += 0.1) {
        each()
        s.step(0.1)
        seen.thought ||= wishOf(landings).thinking
        seen.sign ||= signOf(landings) > 0.9
      }
    }
    const card = Reflect.get(told(landings), 'card') as GroundCard
    const onHer = (): void => void Object.assign(s.input, { mx: land.here.x(land.ship.col), my: land.here.y(land.ship.row, land.ship.col) - 12, seen: true, byMouse: true })
    return { ...s, landings, land, card, seen, run, onHer }
  }

  test('the pointer that rests on her', () => {
    const s = landed()
    let open = false
    s.run(THINKS.waits * 2, () => {
      s.onHer()
      open ||= s.card.asked !== null
    })
    expect([open, s.card.asked]).toEqual([true, null])
    expect(s.seen).toEqual({ thought: true, sign: true })
  }, 60000)

  test('her key pressed again and again: his thought makes room for the card and comes after it, and the card takes no key from beside him', () => {
    const s = landed()
    let both = false
    let over = 0
    let reads = 0
    const steps = (presses: boolean) => (): void => {
      if (presses && s.card.asked === null) {
        ;(Reflect.get(s.input, 'fresh') as Set<string>).add('KeyI')
      }
      both ||= s.card.asked !== null && s.landings.cues().length > 0
      reads = s.card.byKey ? reads + 1 : 0
      over += reads > 40 && wishOf(s.landings).thinking ? 1 : 0
    }
    s.run(THINKS.waits, steps(true))
    expect([both, over]).toEqual([true, 0])
    s.run(THINKS.waits * 2, steps(false))
    expect([s.seen, over]).toEqual([{ thought: true, sign: true }, 0])
  }, 60000)

  /* As he plays it: with the tips, which come one after another for one who stands about. */
  function played() {
    const s = landed()
    const hints = new Hints(s.lore, { mouse: false })
    const wish = wishOf(s.landings)
    const until = (is: () => boolean, most: number): number => {
      let t = 0
      for (; t < most && !is(); t += 0.05) {
        s.step(0.05)
        if (s.loop.now !== null) {
          hints.step(0.05, s.loop.now)
        }
      }
      return is() ? t : Infinity
    }
    const tip = (): boolean => (Reflect.get(hints, 'road') as { tip: unknown }).tip !== null
    return { ...s, wish, tip, until }
  }

  test('the tips for one who only stands there', () => {
    const { wish, until, needs } = played()
    needs.air = 0.2
    expect(until(() => wish.id === 'mend' && wish.thinking, 30)).toBeLessThan(6)
  }, 60000)

  test('a tip that stands as it grows dark', () => {
    const { wish, until, tip, land } = played()
    until(() => wish.id === 'mend' && wish.thinking, 30)
    expect(until(() => !wish.thinking && tip(), 60)).toBeLessThan(60)
    land.hunters.evening.hour = 'dusk'
    expect(until(() => wish.id === 'dusk' && wish.thinking, 20)).toBeLessThan(1.5)
  }, 60000)

  test('the tip for his air or for a wound, which waits for the thought of it', () => {
    const { wish, until, land } = played()
    until(() => wish.id === 'mend' && wish.thinking, 30)
    until(() => !wish.thinking, 10)
    until(() => false, 4)
    land.ports.needs.hurts.struck('fall', 0.7)
    expect(until(() => wish.id === 'wound' && wish.thinking, 30)).toBeLessThan(4)
    until(() => !wish.thinking, 10)
    until(() => false, 4)
    land.ports.needs.air = 0.02
    expect(until(() => wish.id === 'air' && wish.thinking, 30)).toBeLessThan(1.5)
  }, 60000)

  test('a thought that missed its time comes in the quiet after a tip', () => {
    const { wish, until, tip, lore, land } = played()
    until(() => wish.id === 'mend' && wish.thinking, 30)
    until(() => !wish.thinking && tip(), 60)
    const { hands } = land.works
    const now = wish as unknown as { waits: number }
    ;(Reflect.get(lore, 'acts') as Map<string, number>).delete('wish/mend')
    now.waits = THINKS.waits
    expect([hands.busy, wish.thinking]).toEqual([false, false])
    expect(until(() => wish.thinking, 40)).toBeLessThan(16)
  }, 60000)

  test('her light held up without end', () => {
    const s = landed()
    ;(Reflect.get(s.input, 'keys') as Set<string>).add('KeyQ')
    s.run(THINKS.waits + 4)
    expect(s.seen.sign).toBe(true)
  }, 60000)
})
