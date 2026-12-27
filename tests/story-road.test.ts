import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { AllKeys } from '../src/story/hints/all/allKeys'
import { ALL } from '../src/story/hints/all/all.constants'
import { Input } from '../src/story/flight/input'
import { Overlay } from '../src/story/hints/echo/overlay'
import type { Act, Cue, Place } from '../src/story/hints/cue'
import { Hints } from '../src/story/hints/hints'
import { LINES, MANNERS } from '../src/story/hints/hints.constants'
import { keyWay } from '../src/story/hints/manner'
import { NEEDS, PATIENCE, QUIET, RESTS, ROAD, STANDS } from '../src/story/hints/road/road.constants'
import { Road } from '../src/story/hints/road/road'
import { Lore } from '../src/story/lore/lore'
import { Loop } from '../src/story/play/loop'
import type { Scene } from '../src/story/play/scene'
import type { Stage } from '../src/story/play/stage'

import { openPage } from './helpers/storyPage'

const DT = 1 / 20
let page: ReturnType<typeof openPage>
beforeAll(() => {
  page = openPage()
})
afterAll(() => page.leave())
const key = (code: string, kind = 'keydown'): void => void page.page.dispatchEvent(Object.assign(new Event(kind), { code }))
const at = (act: Act, more: Partial<Cue> = {}): Cue => ({ act, x: 100, y: 100, ...more })

function walk(lore = new Lore()) {
  const road = new Road(lore)
  const state = { place: 'foot' as Place, busy: false }
  const did = (act: Act): void => {
    lore.did(act)
    road.did(act)
  }
  /* What was told, one after the other, and when it began. */
  const go = (secs: number, ...cues: Cue[]): { act: Act; at: number }[] => {
    const out: { act: Act; at: number }[] = []
    let was: Act | null = road.tip?.act ?? null
    for (let t = 0; t < secs; t += DT) {
      road.step(DT, { ...state, cues })
      const now = road.tip?.act ?? null
      if (now !== null && now !== was) {
        out.push({ act: now, at: t })
      }
      was = now
    }
    return out
  }
  return { lore, road, state, did, go }
}

const known = (...acts: Act[]): Lore => {
  const lore = new Lore()
  acts.forEach((k) => lore.did(k))
  return lore
}
const steps = ROAD.filter((k) => k.beside === undefined).map((k) => k.act)

describe('the road', () => {
  test('names every act that has a hint, once', () => {
    expect(ROAD.map((k) => k.act).sort()).toEqual((Object.keys(MANNERS) as Act[]).sort())
    expect(steps.slice(0, 5)).toEqual(['go', 'land', 'walk', 'take', 'set'])
  })

  test('is told in its order, one at a time, whatever is offered, with quiet between', () => {
    const { road, did, go } = walk()
    const offered = [...steps].reverse().map((k) => at(k, { far: true }))
    const told: Act[] = []
    for (const _ of steps) {
      const [next] = go(QUIET.place + QUIET.done + 1, ...offered)
      told.push(next.act)
      did(next.act)
      if (next.act === 'over') {
        did('over')
      }
      expect(road.tip).toBeNull()
      expect(go(QUIET.done - 0.2, ...offered)).toEqual([])
    }
    expect(told).toEqual(steps)
  })

  test('counts a deed as learned that he did unasked', () => {
    const { did, go } = walk(known('go', 'land'))
    did('walk')
    expect(go(5, at('walk'), at('take')).map((k) => k.act)).toEqual(['take'])
  })

  test('says nothing in the first moments of a place, nor while he is at something', () => {
    const { state, go } = walk()
    expect(go(QUIET.place - 0.2, at('go'))).toEqual([])
    state.busy = true
    expect(go(20, at('go'))).toEqual([])
    state.busy = false
    expect(go(QUIET.calm - 0.2, at('go'))).toEqual([])
    expect(go(0.5, at('go')).map((k) => k.act)).toEqual(['go'])
  })

  test('lets one that is not followed rest, longer each time, and goes on meanwhile', () => {
    const { lore, go } = walk(known('go', 'land'))
    const told = go(400, at('walk')).map((k) => k.at)
    const apart = told.slice(1).map((t, n) => t - told[n])
    expect(apart.length).toBeGreaterThanOrEqual(3)
    apart.slice(1).forEach((s, n) => expect(s).toBeGreaterThan(apart[n] * 1.4))
    expect(apart[0]).toBeGreaterThan(STANDS.stays + RESTS.first - 1)
    expect(lore.times('vain/walk')).toBeGreaterThan(2)
    expect(go(60, at('walk'), at('take')).map((k) => k.act)).toContain('take')
  })

  test('waits for the steps before one, but not for good where they cannot be done', () => {
    const { go } = walk()
    const [first] = go(PATIENCE + 10, at('weld', { far: true }))
    expect(first.act).toBe('weld')
    expect(first.at).toBeGreaterThan(PATIENCE - 1)
  })

  test('a thing beside the road waits only for what it names, and for nothing once he stands before it', () => {
    expect(walk(known('go')).go(10, at('stow', { far: true }))).toEqual([])
    expect(walk(known('take')).go(10, at('stow', { far: true })).map((k) => k.act)).toEqual(['stow'])
    expect(walk(known('go')).go(10, at('stow')).map((k) => k.act)).toEqual(['stow'])
  })

  test('lets what he needs badly in first, alone, and goes on after it', () => {
    const { road, did, go } = walk(known('go', 'land'))
    go(QUIET.place + STANDS.told - 0.4, at('walk'))
    expect(road.tip?.act).toBe('walk')
    go(0.1, at('walk'), at('scoop', { need: 'soon' }))
    expect(road.tip?.act).toBe('scoop')
    did('scoop')
    expect(go(10, at('walk')).map((k) => k.act)).toEqual(['walk'])
  })

  test('danger goes before everything, also in a new place and while he is busy', () => {
    const { state, go } = walk()
    state.busy = true
    expect(go(0.2, at('go'), at('fling', { need: 'now' })).map((k) => k.act)).toEqual(['fling'])
  })

  test('danger breaks in on a tip in the same step, on what he needs soon too', () => {
    for (const need of [undefined, 'soon'] as const) {
      const { road, go } = walk(known('go', 'land', 'take'))
      go(QUIET.place + 1, at('scoop', { need }))
      expect(road.tip?.act).toBe('scoop')
      go(DT, at('scoop', { need }), at('fling', { need: 'now' }))
      expect(road.tip?.act).toBe('fling')
    }
  })

  test('leaves quiet after a tip, however it ended', () => {
    const next = at('stow', { far: true })
    const done = walk(known('go', 'land', 'take'))
    done.go(QUIET.place + 1, at('walk'))
    done.did('walk')
    expect(done.go(20, next)[0].at).toBeCloseTo(QUIET.done, 0)
    const left = walk(known('go', 'land', 'take'))
    left.go(QUIET.place + 1, at('walk'))
    expect(left.go(20, next)[0].at).toBeCloseTo(STANDS.lost + QUIET.left, 0)
    const vain = walk(known('go', 'land', 'take'))
    vain.go(QUIET.place, at('walk'))
    expect(vain.go(STANDS.stays + 20, at('walk'), next)[0].act).toBe('walk')
    const later = walk(known('go', 'land', 'take')).go(60, at('walk'), next)
    expect(later[1].act).toBe('stow')
    expect(later[1].at - later[0].at).toBeCloseTo(STANDS.stays + QUIET.vain, 0)
    const near = walk(known('go', 'land', 'take'))
    near.go(QUIET.place + 1, at('walk'))
    near.did('walk')
    expect(near.go(20, at('stow'))[0].at).toBeCloseTo(QUIET.near, 0)
  })

  test('is kept with the Story: what was learned and what was in vain', () => {
    const { lore, go } = walk(known('go', 'land'))
    go(STANDS.stays + 5, at('walk'))
    const again = new Lore()
    again.restore(lore.state)
    const later = walk(again)
    expect(later.go(RESTS.first - 1, at('walk'), at('land'))).toEqual([])
    expect(later.go(5, at('walk')).map((k) => k.act)).toEqual(['walk'])
  })
})

describe('a tip whose thing he left', () => {
  test('does not come back at once', () => {
    const { go } = walk(known('go', 'land'))
    expect(go(QUIET.place + 2, at('walk')).map((k) => k.act)).toEqual(['walk'])
    go(STANDS.lost + 0.5)
    expect(go(RESTS.left - 2, at('walk'))).toEqual([])
    expect(go(5, at('walk')).map((k) => k.act)).toEqual(['walk'])
  })
})

describe('a tip cut short', () => {
  test('is not told, but rests longer each time while its thing comes and goes, and holds nothing up', () => {
    const lore = known('go', 'land')
    const { go } = walk(lore)
    const tellings: number[] = []
    /* Its thing is there for three seconds and then gone for three. */
    for (let t = 0; t < 500; t += 6) {
      tellings.push(...go(3, at('walk')).map(() => t))
      go(3)
    }
    const apart = tellings.slice(1).map((s, n) => s - tellings[n])
    expect(tellings.length).toBeLessThanOrEqual(8)
    expect(tellings.length).toBeGreaterThanOrEqual(4)
    expect(apart.at(-1)!).toBeGreaterThan(apart[0] * 3)
    expect(lore.times('vain/walk')).toBe(0)
    expect(go(RESTS.far, at('walk'), at('take', { far: true })).map((k) => k.act)).toContain('take')
  })

  test('lets the road go on though it was only seen, long before patience ends', () => {
    const { go } = walk(known('go', 'land'))
    go(QUIET.place + STANDS.told + 0.5, at('walk'))
    expect(go(10, at('take', { far: true })).map((k) => k.act)).toEqual(['take'])
  })

  test('is told anew when the game is left in the middle of it', () => {
    const lore = known('go', 'land')
    walk(lore).go(QUIET.place + STANDS.told + 0.5, at('walk'))
    const again = new Lore()
    again.restore(lore.state)
    expect(walk(again).go(QUIET.place + 0.2, at('walk')).map((k) => k.act)).toEqual(['walk'])
  })

  test('was only a glimpse before that, and is no telling', () => {
    const { lore, go } = walk(known('go', 'land'))
    go(QUIET.place + STANDS.told - 0.5, at('walk'))
    go(5)
    expect(lore.times('vain/walk')).toBe(0)
  })
})

describe('what he needs badly', () => {
  const hintsOf = () => {
    const hints = new Hints(known(...ROAD.flatMap(({ act }) => Array<Act>(20).fill(act))), { mouse: false })
    const run = (secs: number, ...cues: Cue[]): void => {
      for (let t = 0; t < secs; t += DT) {
        hints.step(DT, { place: 'foot', cues: () => cues })
      }
    }
    return { hints, run }
  }

  test('has its key there at once however often he did it, and its picture when he does nothing', () => {
    for (const [act, need] of [['skim', 'soon'], ['scoop', 'soon'], ['cling', 'now']] as const) {
      const { hints, run } = hintsOf()
      run(10)
      run(0.1, at(act, { need }))
      expect([act, hints.cue?.act, hints.film]).toEqual([act, act, null])
      run(NEEDS.waits - 0.3, at(act, { need }))
      expect(hints.film).toBeNull()
      run(0.5, at(act, { need }))
      expect(hints.film?.act).toBe(act)
      hints.did(act)
      run(1, at(act, { need }))
      expect([hints.film, hints.cue?.act]).toEqual([null, act])
    }
  })

  test('shows its picture less and less where he does not follow, and its key all the while', () => {
    const { hints, run } = hintsOf()
    let films = 0
    for (let t = 0; t < 120; t += 0.5) {
      run(0.5, at('scoop', { need: 'soon' }))
      films += hints.film === null ? 0 : 1
      expect(hints.cue?.act).toBe('scoop')
    }
    expect(films / 240).toBeGreaterThan(0.2)
    expect(films / 240).toBeLessThan(0.5)
  })

  test('danger has its picture in its first moment for one who never did it', () => {
    const { road, go } = walk()
    go(DT, at('cling', { need: 'now' }))
    expect(road.tip?.act).toBe('cling')
  })
})

describe('while a tip stands', () => {
  test('all else is told to be silent, and may speak again later', () => {
    const lore = new Lore()
    const hints = new Hints(lore, { mouse: false })
    const said: boolean[] = []
    const talk = { busy: false, wants: false, tipped: (on: boolean) => void said.push(on) }
    const run = (secs: number, cues: Cue[]): void => {
      for (let t = 0; t < secs; t += DT) {
        hints.step(DT, { place: 'fly', cues: () => cues, talk })
      }
    }
    run(QUIET.place + 1, [at('go')])
    expect([said[0], said.at(-1)]).toEqual([false, true])
    hints.did('go')
    run(QUIET.done + 1, [])
    expect(said.at(-1)).toBe(false)
  })

  test('the key of what he needs is there at once and his thought waits for what is urgent', () => {
    const said: boolean[] = []
    const talk = { busy: true, wants: true, tipped: (on: boolean) => void said.push(on) }
    const hints = new Hints(known('land'), { mouse: false })
    const step = (need: Cue['need']): (Act | undefined)[] => {
      hints.step(DT, { place: 'over', cues: () => [at('land', { need })], talk })
      return [hints.cue?.act, hints.film?.act]
    }
    expect(step('soon')).toEqual(['land', undefined])
    step('now')
    step(undefined)
    expect(said).toEqual([false, true, false])
  })

  test('and while she tells of what she needs only a key that helps stands beside a thing', () => {
    const shown = (wants: boolean, act: Act, waits = false): Act | undefined => {
      const hints = new Hints(known('go', 'land', 'walk', 'take', 'scoop', 'aboard'), { mouse: false })
      for (let t = 0; t < QUIET.place + 2; t += DT) {
        hints.step(DT, { place: 'foot', cues: () => [at(act)], talk: { busy: wants, wants, waits, tipped: () => undefined } })
      }
      return hints.cue?.act
    }
    expect([shown(false, 'take'), shown(true, 'take')]).toEqual(['take', undefined])
    expect(shown(true, 'aboard')).toBeUndefined()
    /* His own thought takes no key from what he stands beside. */
    expect([shown(true, 'take', true), shown(true, 'aboard', true)]).toEqual(['take', 'aboard'])
  })
})

describe('flying low', () => {
  test('the hint to set her down names the key that does it', () => {
    expect(keyWay({ act: 'land', film: 'down' }).key).toBe('space')
    expect(keyWay({ act: 'land' }).key).toBe('e')
  })
})

describe('all keys in one place', () => {
  const rig = () => {
    const input = new Input(new EventTarget() as HTMLElement, () => 1)
    const held: boolean[] = []
    const all = new AllKeys(input, (on) => void held.push(on))
    all.see({ place: 'foot' })
    const press = (code: string): void => {
      key(code)
      all.step(DT)
      key(code, 'keyup')
    }
    return { all, press, input, held }
  }

  test('open by their own key, go at the press of anything, and that press does nothing else', () => {
    const { all, press, input, held } = rig()
    for (const code of ['KeyH', 'Escape', 'KeyE', 'KeyW', 'Space']) {
      press('KeyH')
      expect(all.open).toBe(true)
      key(code)
      all.step(DT)
      expect([code, all.open, input.took(code), input.down(code), input.heard()]).toEqual([code, false, false, 0, []])
      key(code, 'keyup')
    }
    expect(held).toEqual(Array.from({ length: 10 }, (_, k) => k % 2 === 0))
    press('Escape')
    expect([all.open, input.took('Escape')]).toEqual([false, true])
  })

  test('hold the whole game while they are open: neither the scene nor what is around it steps', () => {
    const lore = new Lore()
    const input = new Input(new EventTarget() as HTMLElement, () => 1)
    const over = new Overlay(lore, input, false)
    const steps = { scene: 0, before: 0 }
    const s = new Screen()
    s.size(720, 450, false)
    let frame: (at: number) => void = () => undefined
    const was = globalThis.requestAnimationFrame
    globalThis.requestAnimationFrame = (f) => {
      frame = f
      return 0
    }
    const loop = new Loop({ fit: () => false, screen: s, show: () => undefined } as unknown as Stage, () => void steps.before++, over)
    loop.go({ place: 'foot', cues: () => [], step: () => void steps.scene++, paint: () => undefined } as unknown as Scene)
    loop.start()
    let at = 1000
    const frames = (n: number): number[] => {
      const { scene, before } = steps
      for (let k = 0; k < n; k++) {
        frame(at += 8)
      }
      return [steps.scene - scene, steps.before - before]
    }
    try {
      frames(1)
      expect(frames(10)).toEqual([10, 10])
      key('KeyH')
      expect(frames(120)).toEqual([0, 0])
      expect(over.all.share).toBeGreaterThan(0.95)
      key('KeyH', 'keyup')
      expect(frames(10)).toEqual([0, 0])
      key('KeyE')
      expect(frames(1)).toEqual([1, 1])
      expect(input.down('KeyE')).toBe(0)
      expect(frames(10)).toEqual([10, 10])
    } finally {
      key('KeyE', 'keyup')
      globalThis.requestAnimationFrame = was
    }
  })

  test('has every key of every line, and paints in every place', () => {
    const keys = new Set<string>(ALL.flat().map((k) => k.key))
    expect(ALL.flat().filter(({ key }) => ['left', 'right', 'wheel'].includes(key))).toEqual([])
    const { all, press } = rig()
    press('KeyH')
    for (const [place, line] of Object.entries(LINES)) {
      line.forEach(({ key }) => expect(keys.has(key === 'ad' || key === 'w' ? 'wasd' : key)).toBe(true))
      all.see({ place: place as Place })
      const s = new Screen()
      s.size(720, 450, false)
      for (let k = 0; k < 20; k++) {
        all.step(DT)
      }
      all.paint(s)
      if (place !== 'none') {
        expect(s.px32.some((c) => (c & 0xffffff) !== 0)).toBe(true)
        press('KeyH')
        press('KeyH')
      }
    }
  })
})

describe('what he goes for', () => {
  const run = (road: Road, cue: Cue, more: { waits?: boolean; serves?: (act: Act) => boolean }): Act | null => {
    for (let t = 0; t < QUIET.place + 2; t += DT) {
      road.step(DT, { place: 'foot', busy: false, cues: [cue], ...more })
    }
    return road.tip?.act ?? null
  }
  test('keeps every deed that would send him another way untold', () => {
    expect(run(new Road(known('light', 'go', 'land', 'walk')), at('take', { far: true }), { serves: () => true })).toBe('take')
    expect(run(new Road(known('light', 'go', 'land', 'walk')), at('take', { far: true }), { serves: (act) => act !== 'take' })).toBeNull()
  })
  test('is thought of before any tip, but for what he needs badly', () => {
    expect(run(new Road(known('light', 'go', 'land', 'walk')), at('take', { far: true }), { waits: true })).toBeNull()
    expect(run(new Road(known('light', 'go', 'land', 'walk')), at('take'), { waits: true })).toBe('take')
    expect(run(new Road(known('light', 'go', 'land', 'walk')), at('scoop', { need: 'now', off: 4 }), { waits: true })).toBe('scoop')
    expect(run(new Road(known('land', 'walk')), at('scoop', { need: 'soon', off: 4 }), { waits: true })).toBeNull()
    expect(run(new Road(known('land', 'walk')), at('scoop', { need: 'soon', off: 4 }), {})).toBe('scoop')
  })
})
