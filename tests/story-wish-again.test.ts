import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Lens } from '../src/story/view/lens'
import { Hints } from '../src/story/hints/hints'
import type { Cue, Talk } from '../src/story/hints/cue'
import { COMES_TO } from '../src/story/hints/hints.constants'
import { Comes } from '../src/story/hints/near/comes'
import { Lore } from '../src/story/lore/lore'
import type { World } from '../src/story/system/storySystem'
import { Camera } from '../src/story/view/camera'
import { paintDust } from '../src/story/view/dust'
import { Spells } from '../src/story/wish/spells'
import { Shows } from '../src/story/wish/shows'
import { THINKS } from '../src/story/wish/wish.constants'
import { Wishing } from '../src/story/wish/wish'
import { wishOf, type Known } from '../src/story/wish/wishes'

const DT = 1 / 60

const lit = (paint: (s: Screen) => void): number => {
  const s = new Screen()
  s.size(720, 450, false)
  const blank = s.px.slice()
  paint(s)
  return s.px.reduce((n, c, k) => n + (c !== blank[k] ? 1 : 0), 0)
}

function thinks(k: Partial<Known> = {}) {
  const acts = ['land', 'wish/up', 'wish/star', 'wish/ground']
  const times = (act: string): number => acts.filter((a) => a === act).length
  const known = (): Known => ({ times, air: 0.9, fuel: 0.9, hurt: 0, flies: true, iron: 'none', water: true, down: true, people: false, sow: false, grows: false, old: false, eye: false, station: 'none', yard: false, cleft: false, leaps: false, mask: 'none', cloak: 'none', fresh: true, looked: false, ends: false, wound: false, dark: false, hand: null, ...k })
  const wish = new Wishing({ times, did: (act: string) => void acts.push(act) }, known, false)
  const run = (s: number, m = {}): void => {
    for (let t = 0; t < s; t += DT) {
      wish.step(DT, { quiet: true, breaks: false, hides: false, ...m })
    }
  }
  return { k, wish, run, known }
}

describe('a thought', () => {
  test('does not begin while a hunter is near: its sign stands still, and it comes once he is gone', () => {
    const { k, wish, run } = thinks()
    run(10)
    k.dark = true
    run(3, { breaks: true })
    const seen = new Set<number>()
    for (let n = 0; n < 60; n++) {
      run(DT, { breaks: true })
      expect(wish.thinking).toBe(false)
      seen.add(wish.speaks ? 1 : 0)
    }
    expect([wish.id, seen.size]).toEqual(['dusk', 1])
    run(DT * 2)
    expect(wish.thinking).toBe(true)
  })

  test('comes again when he clicks its pictures in the corner, and only there', () => {
    const { wish, run } = thinks()
    run(THINKS.s + 4)
    const p = { w: 720, h: 450 }
    expect([wish.thinking, wish.over(p, 62, 424), wish.over(p, 200, 424), wish.over(p, 62, 300)]).toEqual([false, true, false, false])
    wish.recall()
    run(DT * 2)
    expect([wish.thinking, wish.over(p, 62, 424)]).toEqual([true, false])
    run(THINKS.s + 1)
    expect(wish.thinking).toBe(false)
  })

  test('shows both its pictures to calm eyes too, each time those of its own wish', () => {
    const shows = new Shows(true)
    const p = new Screen()
    p.size(720, 450, false)
    const { gain } = shows as unknown as { gain: { s: Screen } }
    const seen = (['ground', 'mend', 'ground'] as const).map((id) => {
      shows.cloud(p, { id, goes: id, byKeys: false }, { x: 300, y: 300, half: 8 }, 2, 0)
      return gain.s.px.join()
    })
    expect(new Set(gain.s.px32).size).toBeGreaterThan(5)
    expect([seen[0] === seen[1], seen[0] === seen[2]]).toEqual([false, true])
  })

  test('of the dark sends him in once a night', () => {
    const s = new Spells()
    s.night('1/0', true, true)
    expect(s.sheltered('1/0')).toBe(false)
    s.night('1/0', true, false)
    s.night('1/0', true, true)
    expect([s.sheltered('1/0'), s.sheltered('2/0'), s.sheltered(null)]).toEqual([true, false, false])
    s.night('1/0', false, true)
    s.night('1/0', true, true)
    expect(s.sheltered('1/0')).toBe(false)
  })

  test('is of the more deadly first: air that runs out goes before a wound and the dark', () => {
    const { known } = thinks()
    const id = (k: Partial<Known>, now: 'dusk' | 'wound'): string => wishOf({ ...known(), ...k }, now).id
    expect([id({ dark: true, air: 0.2 }, 'dusk'), id({ dark: true, air: 0.1 }, 'dusk'), id({ wound: true, air: 0.1 }, 'wound'), id({ wound: true, fuel: 0.1 }, 'wound')]).toEqual(['dusk', 'air', 'air', 'wound'])
  })
})

test('beside a thought no other key is in sight, only what can not wait', () => {
  const hints = new Hints(new Lore(), { mouse: false })
  const cue = (more: Partial<Cue>): Cue => ({ act: 'take', x: 300, y: 200, ...more }) as Cue
  const of = (thinks: boolean, more: Partial<Cue> = {}): string | null => {
    const talk: Partial<Talk> = { thinks, busy: thinks, waits: false, stands: { x: 300, y: 200 }, tipped: () => undefined, serves: () => true }
    for (let t = 0; t < 12; t += DT) {
      hints.step(DT, { place: 'foot', cues: () => [cue(more)], talk: talk as Talk })
    }
    return hints.cue?.act ?? null
  }
  expect([of(false), of(true), of(true, { need: 'now' })]).toEqual(['take', null, 'take'])
})

describe('one who is lost', () => {
  const to = { x: 0, y: 0, r: 50 } as World
  const count = (burns: (t: number) => boolean, ends: number): number => {
    const comes = new Comes()
    let times = 0
    let was = false
    for (let t = 0; t < ends; t += DT) {
      comes.step(DT, to, { x: 2000, y: 0 }, burns(t))
      times += comes.astray && !was ? 1 : 0
      was = comes.astray
    }
    return times
  }
  const round = COMES_TO.astray + COMES_TO.told
  test('is told only while he flies, three times, and then not for long', () => {
    expect([count(() => false, 100), count((t) => t < 1, 100), count(() => true, round * 3 + COMES_TO.rests - 1), count(() => true, round * 4 + COMES_TO.rests)]).toEqual([0, 0, 3, 4])
  })
  test('has not learned to fly her where she was only carried nearer', () => {
    const comes = new Comes()
    const steps = (burns: boolean): boolean => Array.from({ length: 300 }, (_, k) => comes.step(DT, to, { x: 2000 - k * 5, y: 0 }, burns)).some(Boolean)
    expect(steps(false)).toBe(false)
    expect(new Comes().step(DT, to, { x: 2000, y: 0 }, true)).toBe(false)
    const flown = new Comes()
    expect(Array.from({ length: 300 }, (_, k) => flown.step(DT, to, { x: 2000 - k * 5, y: 0 }, true)).some(Boolean)).toBe(true)
  })
})

test('dust streams past her by her own pace: none as she stands, longer lines the faster she is, and only specks where nothing may move', () => {
  const lens = new Lens()
  Object.assign(lens, { w: 720, h: 450, z: 1 })
  const at = (v: number, calm = false): number => lit((s) => {
    for (const front of [true, false]) {
      paintDust(s, { camera: new Camera(), lens, vx: v, vy: 0, front, share: 1, calm })
    }
  })
  expect(at(0)).toBe(0)
  expect(at(60)).toBeGreaterThan(200)
  expect(at(300)).toBeGreaterThan(at(60) * 2)
  expect(at(300, true)).toBeLessThan(at(60))
})
