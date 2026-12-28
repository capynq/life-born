import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { Input } from '../src/story/flight/input'
import { KEYS, LEAVE_S, STEERING } from '../src/story/flight/keys.constants'
import { Leave } from '../src/story/flight/leave'
import { DRAWN } from '../src/story/hints/echo/echo.constants'
import { LINES, MANNERS, TOGETHER, type Key } from '../src/story/hints/hints.constants'
import { canLand } from '../src/story/land/ground/groundWorld'
import { mouseControlOf, parseSettings, updateSettings, loadSettings } from '../src/ui/settingsModel'
import { openPage, storyAt, wakeStory } from './helpers/storyPage'
import { firstStar, openAge600 } from './helpers/storyStar'

const DT = 1 / 60
const { frame, seed } = openAge600()
const found = firstStar(frame, seed)
let page: ReturnType<typeof openPage>
beforeAll(() => {
  page = openPage()
})
afterAll(() => page.leave())

/* The codes a drawn cap stands for. */
const CAPS: Partial<Record<Key, readonly string[]>> = {
  w: [KEYS.ahead[0]], a: [KEYS.left[0]], s: [KEYS.astern[0]], d: [KEYS.right[0]], e: KEYS.hand, f: KEYS.tool, q: KEYS.look,
  space: KEYS.hop, shift: KEYS.shift, m: KEYS.map, i: KEYS.ship, h: KEYS.keys, ad: [KEYS.left[0], KEYS.right[0]],
  minus: KEYS.farther, equal: KEYS.nearer, zoom: [...KEYS.farther, ...KEYS.nearer],
  wasd: [KEYS.ahead[0], KEYS.left[0], KEYS.astern[0], KEYS.right[0]],
}
const MOUSE: ReadonlySet<Key> = new Set<Key>(['left', 'right', 'wheel'])

/* What each act does, by the name of its deed. */
const ACTS: Record<keyof typeof MANNERS, Key> = {
  light: 'w', go: 'wasd', land: 'e', walk: 'wasd', take: 'e', set: 'e', weld: 'f', scoop: 'e', give: 'e', stow: 'e', aboard: 'e',
  sleep: 'space', lift: 'wasd', rise: 'shift', out: 'e', scan: 'q', spring: 'space', over: 'space', lay: 'e', whole: 'zoom', map: 'm',
  skim: 'w', leap: 'space', douse: 'e', fling: 'f', read: 'q', haul: 'e', cling: 's', melt: 'f', turn: 'f', dock: 'e', visit: 'wasd', line: 'f', reel: 'e', rod: 'e', crack: 'f', lead: 'f', steer: 'wasd', brake: 's', bound: 'space', dismount: 'e', shock: 'f', aside: 'wasd', mend: 'e', unmask: 'e', sail: 'space', burn: 'shift',
}

describe('the one table of keys', () => {
  test('is what every hint shows, and no key of a hint is a button', () => {
    for (const [act, { mouse, keys }] of Object.entries(MANNERS)) {
      expect([act, keys.key]).toEqual([act, ACTS[act as keyof typeof MANNERS]])
      expect([act, MOUSE.has(keys.key)]).toEqual([act, false])
      expect([act, CAPS[keys.key] !== undefined]).toEqual([act, true])
      expect([act, mouse.key !== undefined]).toEqual([act, true])
    }
    for (const line of Object.values(LINES)) {
      for (const { key, mouse } of line) {
        expect(MOUSE.has(key)).toBe(false)
        expect(mouse === undefined || MOUSE.has(mouse)).toBe(true)
      }
    }
  })

  test('lights the cap that stands for the key pressed', () => {
    for (const [cap, codes] of Object.entries(CAPS)) {
      if (TOGETHER[cap as Key] !== undefined) {
        continue
      }
      for (const code of codes ?? []) {
        expect([code, DRAWN[code]]).toEqual([code, cap])
      }
    }
  })

  test('is the only place in Story where a key is named', async () => {
    const named: string[] = []
    for await (const file of new Bun.Glob('**/*.ts').scan('src/story')) {
      if (file !== 'flight/keys.constants.ts' && /'(Key[A-Z]|Digit\d|Space|Shift(Left|Right)|Arrow[A-Z]\w*|Escape)'/.test(await Bun.file(`src/story/${file}`).text())) {
        named.push(file)
      }
    }
    expect(named).toEqual([])
  })

  test('gives no key two deeds', () => {
    const all = Object.values(KEYS).flatMap((codes) => [...codes])
    expect(new Set(all).size).toBe(all.length)
  })
})

const press = (code: string, kind = 'keydown'): void => void page.page.dispatchEvent(Object.assign(new Event(kind), { code }))

describe('leaving', () => {
  test('is a Shift pressed anew and held until the ring is full', () => {
    const keys = new Set<string>()
    const fresh = new Set<string>()
    const input = { took: (c: string) => fresh.delete(c), down: (a: string, b = a) => (keys.has(a) || keys.has(b) ? 1 : 0) }
    const leave = new Leave()
    keys.add('ShiftLeft')
    for (let t = 0; t < 2; t += DT) {
      expect(leave.step(DT, input)).toBe(false)
    }
    fresh.add('ShiftLeft')
    let s = 0
    while (!leave.step(DT, input)) {
      s += DT
    }
    expect(s).toBeCloseTo(LEAVE_S, 1)
    fresh.add('ShiftLeft')
    leave.step(DT, input)
    keys.clear()
    expect(leave.step(DT, input)).toBe(false)
    expect(leave.share).toBe(0)
  })

  test('is not done by the keys that steer, which only light the ring', () => {
    const fresh = new Set([STEERING[0]])
    const leave = new Leave()
    leave.refuse(DT, { took: (c) => fresh.delete(c) })
    expect(leave.pulse).toBe(1)
    expect(leave.share).toBe(0)
  })
})

describe('the mouse', () => {
  test('is off until it is set on, and only then is it stored', () => {
    const kept = new Map<string, string>()
    const store = { get: (k: string) => kept.get(k) ?? null, set: (k: string, v: string) => void kept.set(k, v) }
    expect(mouseControlOf(loadSettings(store))).toBe(false)
    updateSettings(store, { mouseControl: true })
    expect(mouseControlOf(loadSettings(store))).toBe(true)
    updateSettings(store, { mouseControl: false })
    expect(parseSettings(JSON.stringify(loadSettings(store))).mouseControl).toBeUndefined()
  })

  test('goes nowhere and does nothing while off', () => {
    const s = wakeStory(frame, seed, storyAt(found))
    expect(s.input).toBeInstanceOf(Input)
    expect(s.input.mouse).toBe(false)
    s.canvas.dispatchEvent(Object.assign(new Event('mousedown'), { clientX: 100, clientY: 100, button: 0 }))
    expect([s.input.held, s.input.clicked, s.input.click()]).toEqual([false, false, false])
    s.canvas.dispatchEvent(Object.assign(new Event('mousedown'), { clientX: 100, clientY: 100, button: 2 }))
    expect(s.input.aim).toBe(false)
  })
})

describe('the hand\'s key in the sky', () => {
  /* Beside a world with ground, or one without. */
  const over = (firm: boolean, aside: number) => {
    const s = wakeStory(frame, seed, storyAt(found))
    s.step(5)
    const { stay } = s.journey
    if (stay === null) {
      throw new Error('she did not come to her star')
    }
    const { landings, scene } = stay
    s.globes.turnOf = () => 0
    const preps = rigPrepsOf(scene.flight.system)
    const world = scene.flight.system.worlds.filter((w) => canLand(preps[w.id].prep) === firm).sort((a, b) => b.r - a.r)[0]
    scene.flight.put(world, { u: aside, v: 0 }, 0)
    s.step(1.5)
    scene.flight.put(world, { u: aside, v: 0 }, 0)
    s.step(DT)
    return { ...s, landings }
  }

  test('lands her on the ringed world under her', () => {
    const s = over(true, 0.3)
    expect(s.landings.down).toBe(false)
    press(KEYS.hand[0])
    s.step(DT)
    press(KEYS.hand[0], 'keyup')
    expect(s.landings.down).toBe(true)
    expect(s.landings.land.fall?.u).toBeCloseTo(0.3, 1)
  }, 60_000)

  test('does nothing where nothing is ringed, then or later', () => {
    const s = over(false, 0.3)
    press(KEYS.hand[0])
    s.step(1)
    press(KEYS.hand[0], 'keyup')
    expect(s.landings.down).toBe(false)
  }, 60_000)
})

describe('a press', () => {
  const hand = (): Input => new Input(new EventTarget() as HTMLElement, () => 1)

  test('that nothing took in its step is gone by the next', () => {
    const input = hand()
    for (const code of [...KEYS.hand, ...KEYS.tool, ...KEYS.hop, ...KEYS.shift]) {
      press(code)
      input.lapse('foot')
      expect([code, input.took(code)]).toEqual([code, false])
      press(code, 'keyup')
    }
  })

  test('still held from the place before begins nothing in the next, until pressed anew', () => {
    const input = hand()
    input.lapse('fly')
    const held = [KEYS.shift[0], KEYS.hand[0], KEYS.ahead[0]]
    held.forEach((code) => press(code))
    input.lapse('over')
    expect(held.map((code) => input.down(code))).toEqual([1, 1, 1])
    input.lapse('low')
    expect(held.map((code) => input.down(code))).toEqual([0, 0, 1])
    press(KEYS.hand[0], 'keyup')
    press(KEYS.hand[0])
    expect([input.down(KEYS.hand[0]), input.took(KEYS.hand[0])]).toEqual([1, true])
    held.forEach((code) => press(code, 'keyup'))
  })

  test('keeps Space held while he lies down to sleep', () => {
    const input = hand()
    input.lapse('aboard')
    press(KEYS.hop[0])
    input.lapse('asleep')
    expect(input.down(KEYS.hop[0])).toBe(1)
    press(KEYS.hop[0], 'keyup')
  })
})
