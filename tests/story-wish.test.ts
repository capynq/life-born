import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import type { Act } from '../src/story/hints/cue'
import { BEAT, GLAD, HAND, LOOKS, PLACE, SPELLS, THINKS } from '../src/story/wish/wish.constants'
import { isFirstMending } from '../src/story/wish/firstMending'
import { Spells } from '../src/story/wish/spells'
import { Trodden } from '../src/story/hands/yard/trodden'
import { SIGN } from '../src/story/wish/sign'
import { SILL } from '../src/story/dash/dash.constants'
import { liesOf } from '../src/story/wish/where/goal'
import { AtHand, type Calls } from '../src/story/wish/where/hand'
import { Wishing } from '../src/story/wish/wish'
import { Ready } from '../src/story/wish/thought/ready'
import { leadsTo, TANKS, wishBy, WISHES, wishOf, type Known, type WishId } from '../src/story/wish/wishes'

const known = (acts: readonly string[] = [], k: Partial<Known> = {}): Known => ({
  times: (act) => acts.filter((a) => a === act).length,
  air: 0.24, fuel: 0.52, hurt: 4, flies: false, iron: 'guess', water: true, down: false, people: false, sow: false, grows: false, old: false, eye: false, station: 'none', yard: false, cleft: false, leaps: false, mask: 'none', cloak: 'none', fresh: true, looked: false, ends: false, wound: false, dark: false, hand: null, ...k,
})
const well = { air: 0.9, fuel: 0.9, hurt: 0 }

describe('what he wishes for', () => {
  test('leads from the first world to another star', () => {
    const road: WishId[] = []
    const step = (k: Known): void => void road.push(wishOf(k, road.at(-1) ?? null).id)
    step(known())
    step(known(['land'], { down: true }))
    step(known(['land', 'weld'], { down: true, hurt: 3 }))
    step(known(['land', 'weld'], { down: true, hurt: 0 }))
    step(known(['land', 'weld'], { down: true, ...well }))
    step(known(['land', 'weld', 'rise'], { down: true, people: true, ...well }))
    const up = ['land', 'weld', 'rise', 'visit']
    step(known(up, { old: true, ...well }))
    step(known(up, { eye: true, station: 'seen', cleft: true, ...well }))
    step(known(up, { eye: true, station: 'had', cleft: true, ...well }))
    step(known(up, { eye: true, leaps: true, ...well }))
    step(known([...up, 'leap'], { eye: true, leaps: true, ...well }))
    step(known([...up, 'leap'], { eye: true, leaps: true, station: 'seen', yard: true, ...well }))
    step(known([...up, 'leap'], { eye: true, leaps: true, fresh: false, ...well }))
    expect(road).toEqual(['ground', 'mend', 'mend', 'air', 'up', 'people', 'old', 'station', 'leap', 'star', 'look', 'yard', 'star'])
  })
  test('passes over what is done and what cannot be had here', () => {
    expect(wishOf(known(['land', 'rise'], { ...well }))?.id).toBe('look')
    expect(wishOf(known(['land', 'rise'], { ...well, people: true }))?.id).toBe('people')
    expect(wishOf(known(['land', 'rise'], { ...well, cleft: true }))?.id).toBe('look')
    expect(wishOf(known(['land', 'rise', 'visit'], { ...well, station: 'had', leaps: true }))?.id).toBe('star')
  })
  test('is a piece for his suit where one is to be had, and is passed over once he had it', () => {
    const at = (k: Partial<Known>): WishId | undefined => wishOf(known(['land', 'weld', 'rise', 'visit'], { ...well, down: true, ...k }))?.id
    expect([at({ mask: 'seen' }), at({ cloak: 'seen' }), at({ mask: 'seen', cloak: 'seen' }), at({ mask: 'had', cloak: 'seen' })]).toEqual(['mask', 'cloak', 'mask', 'cloak'])
    expect([at({ mask: 'had', cloak: 'had' }), at({ mask: 'seen', down: false }), at({ cloak: 'seen', down: false })]).toEqual(['look', 'look', 'look'])
    expect(at({ mask: 'seen', air: 0.02 })).toBe('air')
  })
  test('is a world of his own while nobody lives here, once all here is looked at and until he met the first people; only then the old ship and another star', () => {
    const at = (k: Partial<Known>, acts: string[] = []): WishId => wishOf(known(['land', 'weld', 'rise', ...acts], { ...well, old: true, ...k })).id
    expect([at({ sow: true, old: false }), at({ sow: true, fresh: false }), at({ sow: true, grows: true, fresh: false }), at({ sow: true, grows: true, people: true, fresh: false })]).toEqual(['look', 'sow', 'wait', 'people'])
    expect([at({ sow: true, grows: true, fresh: false }, ['visit']), at({ fresh: false })]).toEqual(['old', 'old'])
  })
  test('is never to sleep for one world while others are unread, nor to go on looking where the star has no time left', () => {
    const at = (k: Partial<Known>): WishId => wishOf(known(['land', 'weld', 'rise'], { ...well, old: true, ...k })).id
    expect([at({ grows: true }), at({ grows: true, fresh: false })]).toEqual(['look', 'wait'])
    expect([at({ ends: true }), at({ ends: true, eye: true, cleft: true }), at({ ends: true, eye: true, leaps: true })]).toEqual(['old', 'leap', 'star'])
  })
  test('is a tank that runs low before all else, and stays with it until there is enough', () => {
    const up = ['land', 'weld', 'rise']
    expect(wishOf(known(['land'], { air: 0.02 }))?.id).toBe('air')
    expect(wishOf(known(['land'], { air: 0.2 }))?.id).toBe('mend')
    expect(wishOf(known(up, { air: 0.33 }), 'air')?.id).toBe('air')
    expect(wishOf(known(up, { air: 0.33 }), 'mend')?.id).toBe('mend')
    expect(wishOf(known(up, { air: 0.2, fuel: 0.15 }), 'air')?.id).toBe('air')
    expect(wishOf(known(up, { air: 0.2, fuel: 0.05 }), 'air')?.id).toBe('fuel')
  })
  test('is all of her whole at his first ground, then air: only a tank all but empty goes before', () => {
    const at = (acts: string[], hurt: number, air: number): WishId | undefined => wishOf(known(['land', ...acts], { down: true, hurt, air }), 'mend')?.id
    expect([at([], 4, 0.2), at(['weld'], 2, 0.2), at(['weld'], 0, 0.2)]).toEqual(['mend', 'mend', 'air'])
    expect([at(['weld'], 2, 0.05), at(['weld'], 2, 0.02)]).toEqual(['mend', 'air'])
    expect(at(['weld', 'rise'], 2, 0.2)).toBe('air')
  })
  test('is to mend her while she can not fly on or iron lies before him, else after the others, and never where there is none', () => {
    const up = ['land', 'weld', 'rise', 'visit']
    const at = (k: Partial<Known>): WishId | undefined => wishOf(known(up, { ...well, hurt: 2, station: 'seen', ...k }))?.id
    expect(at({ iron: 'guess' })).toBe('mend')
    expect(at({ iron: 'none' })).toBe('station')
    expect(at({ flies: true, iron: 'sight' })).toBe('mend')
    expect(at({ flies: true, iron: 'known' })).toBe('station')
    expect(at({ flies: true, iron: 'known', station: 'had' })).toBe('mend')
    expect(at({ flies: true, iron: 'guess', station: 'had' })).toBe('look')
  })
  test('is to look on while a world is unread, then another star, else what would open the way there', () => {
    const up = ['land', 'weld', 'rise']
    expect(wishOf(known(up, { ...well, air: 0.1, water: false })).id).toBe('look')
    expect(wishOf(known(up, { ...well, fresh: false })).id).toBe('old')
    expect(wishOf(known(up, { ...well, fresh: false, eye: true })).id).toBe('leap')
    expect(wishOf(known([...up, 'leap'], { ...well, eye: true, leaps: true })).id).toBe('look')
    expect(wishOf(known([...up, 'leap'], { ...well, eye: true, leaps: true, fresh: false })).id).toBe('star')
  })
  test('is the next world until he met his first people: old ship, station and another star wait, unless he passes them', () => {
    const up = ['land', 'weld', 'rise']
    const at = (k: Partial<Known>, acts: string[] = []): WishId => wishOf(known([...up, ...acts], { ...well, flies: true, old: true, station: 'seen', ...k })).id
    expect([at({}), at({ eye: true, cleft: true }), at({ eye: true, leaps: true, station: 'had' }), at({ hurt: 2, iron: 'known' })]).toEqual(['look', 'look', 'look', 'mend'])
    expect([at({ hand: 'old' }), at({ hand: 'station' }), at({ fresh: false }), at({}, ['visit'])]).toEqual(['old', 'station', 'old', 'old'])
  })
  test('is always there, and not yet done, in every state of a play', () => {
    const ways: Partial<Known>[] = [{}]
    const all = <K extends keyof Known>(key: K, of: readonly Known[K][]): void => void ways.splice(0, Infinity, ...ways.flatMap((k) => of.map((v) => ({ ...k, [key]: v }))))
    for (const key of ['water', 'down', 'people', 'old', 'yard', 'cleft', 'fresh', 'looked', 'ends'] as const) {
      all(key, [true, false])
    }
    all('air', [0, 1])
    all('fuel', [0, 1])
    all('station', ['none', 'seen', 'had'])
    all('iron', ['sight', 'known', 'guess', 'none'])
    const bad: string[] = []
    for (const acts of [[], ['land'], ['land', 'weld', 'rise'], ['land', 'weld', 'rise', 'visit', 'leap']]) {
      for (const [hurt, flies] of [[0, true], [2, true], [4, false]] as const) {
        for (const [eye, leaps] of [[false, false], [true, false], [true, true]] as const) {
          for (const k of ways) {
            const now = known(acts, { hurt, flies, eye, leaps, ...k })
            const wish = wishOf(now) as { id: WishId; done(k: Known): boolean } | null
            if (wish === null || (wish.done(now) && !now.looked)) {
              bad.push(JSON.stringify(now))
            }
          }
        }
      }
    }
    expect(bad).toEqual([])
    expect(Object.keys(TANKS)).toEqual(['air', 'fuel'])
  })
  test('spares his first ground alone: the thrift is over once he rose or the last part is whole', () => {
    const thrift = (acts: string[], hurt: number): boolean => isFirstMending((act) => acts.filter((k) => k === act).length, hurt > 0)
    expect([thrift(['land'], 4), thrift(['land', 'weld', 'weld'], 1), thrift(['land', 'weld'], 0), thrift(['land', 'rise'], 4), thrift(['land', 'rise', 'land'], 4)]).toEqual([true, true, false, false, false])
  })
  test('is what he sees or passes before what is next, but never before his first mending or what can not wait', () => {
    const up = ['land', 'weld', 'rise']
    const k: Partial<Known> = { ...well, flies: true, down: true, people: true, old: true, station: 'seen' }
    expect(wishOf(known(up, k)).id).toBe('people')
    expect(wishOf(known(up, { ...k, hand: 'old' })).id).toBe('old')
    expect(wishOf(known(up, { ...k, hand: 'station' })).id).toBe('station')
    expect(wishOf(known([...up, 'visit'], { ...k, hand: 'people' })).id).toBe('old')
    expect(wishOf(known(['land'], { down: true, people: true, hand: 'people', iron: 'sight' })).id).toBe('mend')
    expect(wishOf(known([], { ...k, hand: 'station' })).id).toBe('ground')
    expect(wishOf(known(up, { ...k, hand: 'old', dark: true })).id).toBe('dusk')
    expect(wishOf(known(up, { ...k, dark: true, wound: true })).id).toBe('wound')
    expect(wishOf(known(up, { ...k, dark: true, wound: true }), 'dusk').id).toBe('dusk')
    expect(wishOf(known(up, { ...k, wound: true, air: 0.02 })).id).toBe('air')
  })
  test('is one of each kind', () => {
    expect(new Set(WISHES.map((k) => k.id)).size).toBe(WISHES.length)
  })
})

describe('a tip', () => {
  const free = (id: WishId, where: { down: boolean; here: boolean }): Act[] => (['go', 'land', 'aboard', 'rise', 'weld', 'visit', 'dock', 'leap'] as const).filter((k) => leadsTo(wishBy(id), k, where))
  test('sends him only where his wish is, and up again when it cannot be had there', () => {
    expect(free('mend', { down: true, here: true })).toEqual(['weld'])
    expect(free('mend', { down: true, here: false })).toEqual(['aboard', 'rise', 'weld'])
    expect(free('mend', { down: false, here: false })).toEqual(['go', 'land', 'weld'])
    expect(free('station', { down: false, here: false })).toEqual(['dock'])
    expect(free('people', { down: true, here: true })).toEqual(['visit'])
  })
  test('for a thing that sends him nowhere is always free', () => {
    for (const { id } of WISHES) {
      expect(leadsTo(wishBy(id), 'scoop', { down: true, here: true })).toBe(true)
      expect(leadsTo(wishBy(id), 'fling', { down: true, here: true })).toBe(true)
    }
  })
})

describe('his thought', () => {
  const DT = 1 / 20
  function thinks(acts: string[] = [], k: Partial<Known> = {}) {
    const lore = { times: (act: string) => acts.filter((a) => a === act).length, did: (act: string) => void acts.push(act) }
    const wish = new Wishing(lore, () => ({ ...known(acts, k), times: lore.times }), true)
    const run = (s: number, m = {}): void => {
      for (let t = 0; t < s; t += DT) {
        wish.step(DT, { quiet: true, breaks: false, hides: false, ...m })
      }
    }
    return { acts, wish, run }
  }
  const HIM = { x: 100, y: 100, half: 10 }

  test('comes once in a quiet moment, and its sign stands from then on', () => {
    const { acts, wish, run } = thinks()
    run(2, { quiet: false })
    expect([wish.id, wish.thinking, wish.speaks]).toEqual(['ground', false, true])
    run(DT)
    expect(wish.thinking).toBe(true)
    run(THINKS.s + 0.2)
    expect([wish.thinking, wish.speaks, acts]).toEqual([false, false, ['wish/ground']])
    run(20)
    expect(wish.thinking).toBe(false)
    const s = new Screen()
    s.size(720, 450, false)
    wish.paint(s, HIM)
    expect(s.px.some((c, k) => k % 4 !== 3 && c > 0)).toBe(true)
  })
  test('is over at once where danger breaks in, and comes again if he had no time to see it', () => {
    const { acts, wish, run } = thinks()
    run(1)
    run(DT, { breaks: true, quiet: false })
    expect([wish.thinking, wish.speaks, acts]).toEqual([false, true, []])
  })
  test('is glad of what came true though his hands are at work, and the next one is thought of before any tip', () => {
    const { acts, wish, run } = thinks(['wish/ground'], { hurt: 3 })
    run(1)
    acts.push('land')
    run(GLAD + BEAT + 1, { quiet: false, works: true })
    expect([wish.id, wish.speaks]).toEqual(['mend', true])
    run(DT * 2)
    expect(wish.thinking).toBe(true)
  })

  test('gives way to the next with a short joy', () => {
    const { acts, wish, run } = thinks()
    run(THINKS.s + 1)
    acts.push('land')
    run(0.4)
    expect([wish.id, wish.glad]).toEqual(['ground', true])
    run(GLAD + BEAT + 0.2)
    expect([wish.id, wish.glad, wish.thinking]).toEqual(['mend', false, true])
  })
  test('stays in its place while he is at work, until the next one can come up or has waited long', () => {
    const acts = ['land', 'wish/ground', 'wish/mend']
    const { wish, run } = thinks(acts, { hurt: 3 })
    run(1)
    expect(wish.id).toBe('mend')
    acts.push('weld', 'rise', 'visit')
    const next = thinks(acts, { ...well, old: true })
    const now = next.wish as unknown as { wish: unknown; share: { put(x: number): void } }
    now.wish = wishBy('look')
    now.share.put(1)
    next.run(12, { quiet: false, works: true })
    expect([next.wish.id, next.wish.speaks]).toEqual(['look', true])
    next.run(THINKS.waits - 0.5, { quiet: false })
    expect(next.wish.id).toBe('look')
    next.run(3, { quiet: false })
    expect([next.wish.id, next.wish.thinking]).toEqual(['old', false])
    next.run(DT * 2)
    expect(next.wish.thinking).toBe(true)
  })
  test('of what can not wait takes the place at once and each time, and what he wished for before waits beneath it and comes back without a thought', () => {
    const acts = ['land', 'weld', 'rise', 'wish/people', 'wish/dusk', 'wish/air']
    const k: Partial<Known> = { ...well, down: true, people: true }
    const { wish, run } = thinks(acts, k)
    run(1)
    expect([wish.id, wish.waiting, wish.thinking]).toEqual(['people', null, false])
    k.dark = true
    run(0.3, { quiet: false, works: true })
    expect([wish.id, wish.waiting, wish.thinking]).toEqual(['dusk', 'people', false])
    run(0.2)
    expect(wish.thinking).toBe(true)
    run(THINKS.s + 1)
    expect(wish.thinking).toBe(false)
    k.air = 0.01
    run(0.4)
    expect([wish.id, wish.waiting, wish.thinking]).toEqual(['air', 'people', true])
    k.air = 0.9
    run(GLAD + BEAT + 0.4)
    expect([wish.id, wish.waiting]).toEqual(['dusk', 'people'])
    k.dark = false
    run(GLAD + BEAT + 0.4)
    expect([wish.id, wish.waiting, wish.thinking]).toEqual(['people', null, false])
    run(10)
    expect(wish.thinking).toBe(false)
  })
  test('is still for a beat after its joy, and nothing stands there', () => {
    const { acts, wish, run } = thinks(['wish/ground', 'wish/mend'])
    run(2)
    acts.push('land')
    const lit = (): boolean => {
      const s = new Screen()
      s.size(720, 450, false)
      wish.paint(s, HIM)
      return s.px.some((c, n) => n % 4 !== 3 && c > 0)
    }
    run(GLAD - 0.2)
    expect([wish.glad, lit()]).toEqual([true, true])
    run(0.2 + LOOKS + BEAT / 3)
    expect([wish.glad, lit()]).toEqual([true, false])
  })
  test('shows her rise first where the ground has nothing for it, and the thing again once it is in sight', () => {
    const { wish, run } = thinks(['land', 'weld', 'wish/mend'], { hurt: 2, down: true })
    const sign = (away: boolean): number[][] => {
      run(3, { away })
      const s = new Screen()
      s.size(720, 450, false)
      wish.paint(s, HIM)
      const side = (from: number, to: number): number[] => [...s.px].filter((_, k) => Math.floor(k / 4) % 720 >= from && Math.floor(k / 4) % 720 < to)
      return [side(0, 60), side(64, 130)]
    }
    const [iron, whole] = sign(false)
    const [rises, still] = sign(true)
    expect(wish.id).toBe('mend')
    expect(rises).not.toEqual(iron)
    expect(still).toEqual(whole)
    expect(sign(false)).toEqual([iron, whole])
  })
  test('of another star is glad when he comes there', () => {
    const { acts, wish, run } = thinks(['land', 'rise', 'leap'], { ...well, leaps: true })
    run(DT * 2)
    expect([wish.id, wish.glad]).toEqual(['star', true])
    run(GLAD + BEAT + 0.5)
    expect([wish.id, acts.filter((k) => k === 'joy/star').length]).toEqual(['look', 1])
  })
})

describe('of two things at hand', () => {
  const smoke = (off = 0.5): Calls => ({ id: 'people', x: 100, y: 0, off })
  const wreck = (off = 0.5): Calls => ({ id: 'old', x: -100, y: 0, off })
  const runs = (hand: AtHand, s: number, calls: Calls[], vx: number): void => {
    for (let t = 0; t < s; t += 0.1) {
      hand.step(0.1, calls, { x: 0, y: 0, vx, vy: 0 }, 8)
    }
  }
  test('it is the one he goes toward', () => {
    const hand = new AtHand()
    runs(hand, 0.1, [smoke(), wreck()], -50)
    expect(hand.id).toBe('old')
  })
  test('it stays as he stands, turns about for a moment or steps back, and changes only when he goes to the other', () => {
    const hand = new AtHand()
    runs(hand, 0.1, [smoke(0.4), wreck()], 0)
    expect(hand.id).toBe('people')
    runs(hand, 20, [smoke(0.9), wreck(0.2)], 0)
    for (let n = 0; n < 10; n++) {
      runs(hand, HAND.turns - 0.5, [smoke(), wreck()], -50)
      runs(hand, 0.5, [smoke(), wreck()], 50)
    }
    runs(hand, 20, [smoke(HAND.holds - 0.1)], -50)
    expect(hand.id).toBe('people')
    runs(hand, HAND.turns + 0.5, [smoke(), wreck()], -50)
    expect(hand.id).toBe('old')
  })
  test('it is forgotten a while after he left it', () => {
    const hand = new AtHand()
    runs(hand, 0.1, [smoke()], 0)
    runs(hand, HAND.lost - 0.5, [], 0)
    expect(hand.id).toBe('people')
    runs(hand, 1, [], 0)
    expect(hand.id).toBeNull()
  })
})

test('all that his thoughts are painted with is made ahead, one step at a time', () => {
  const ready = new Ready()
  ready.step(1 / 60)
  expect(ready.done).toBe(false)
  for (let s = 0; s < 2.5; s += 1 / 60) {
    ready.step(1 / 60)
  }
  expect(ready.done).toBe(true)
})

describe('a wish without an end of its own', () => {
  test('to look about is over once something new was read, and begins anew at once', () => {
    const k = new Spells()
    k.step(1, 'look', 4, false, true)
    expect(k.looked).toBe(false)
    k.step(1, 'look', 5, false, true)
    expect(k.looked).toBe(true)
    k.step(1, null, 5, false, true)
    expect(k.looked).toBe(false)
    k.step(1, 'look', 5, false, true)
    expect(k.looked).toBe(false)
    k.step(1, 'look', 6, false, true)
    expect(k.looked).toBe(true)
  })
  test('for what stands at a star steps back when he flies elsewhere, and is there again when he is near', () => {
    const k = new Spells()
    k.step(SPELLS.away - 1, 'station', 0, false, true)
    k.step(100, 'station', 0, false, false)
    expect(k.passed).toBe(false)
    k.step(2, 'station', 0, false, true)
    expect(k.passed).toBe(true)
    k.step(1, 'look', 0, false, true)
    expect(k.passed).toBe(true)
    k.step(1, 'look', 0, true, true)
    expect(k.passed).toBe(false)
  })
})

test('he remembers the grounds he stood on, what they had none of, and the newest only', () => {
  const at = (spot: number) => ({ sysId: 1, slot: 2, moon: -1, spot })
  const first = new Trodden()
  expect(first.state).toBeUndefined()
  first.marks(at(5), 'iron', true)
  first.marks(at(5), 'water', true)
  first.marks(at(5), 'iron', false)
  const again = new Trodden(JSON.parse(JSON.stringify(first.state)))
  expect(again.on(2, -1)).toEqual([{ ...at(5), has: ['iron'], bare: ['water'] }])
  for (let k = 10; k < 400; k++) {
    again.stands(at(k))
  }
  expect([again.on(2, -1).length, again.on(2, -1).some((k) => k.spot === 5), again.on(2, 0).length]).toEqual([160, false, 0])
})

test('he forgets what he knew of a world that became another while he slept', () => {
  const at = { sysId: 1, slot: 2, moon: -1, spot: 5 }
  const grounds = new Trodden()
  grounds.marks(at, 'water', true, 'desert/0')
  grounds.stands({ ...at, moon: 0 }, 'rock/0')
  expect([grounds.on(2, -1, 'desert/0').length, grounds.since(2, -1)]).toEqual([1, 0])
  expect([grounds.on(2, -1, 'ocean/1').length, grounds.since(2, -1), grounds.on(2, 0, 'rock/0').length]).toEqual([0, -1, 1])
  expect(grounds.stands(at, 'ocean/1')).toEqual({ ...at, kind: 'ocean/1' })
})

test('a piece he has not seen has no place, though it lies on this ground', () => {
  const ship = { col: 1, row: 1 }
  const piece = { col: 90, row: 40 }
  const land = (wreck: object | null) => ({ land: { ship, here: { ground: null }, ports: { finds: {}, needs: { hold: [], grown: { owns: () => false } } }, villages: { afar: { whose: null } }, works: { hands: { held: { item: null }, spots: { seams: [] } }, bench: { yard: { wreck } } } } }) as never
  const none = { shore: null, iron: null, piece: null }
  expect(liesOf('old', land({}), none)).toEqual({ cell: null, here: true })
  expect(liesOf('old', land({}), { ...none, piece })).toEqual({ cell: piece, here: true })
  expect(liesOf('old', land(null), none)).toEqual({ cell: ship, here: false })
  expect(liesOf('leap', land({}), none)).toEqual({ cell: ship, here: false })
})

test('in a narrow picture the sign stands over her gauges', () => {
  expect(PLACE.over).toBeGreaterThan(SILL.high + SIGN.high / 2)
  const acts = ['wish/ground']
  const lore = { times: (act: string) => acts.filter((a) => a === act).length, did: () => undefined }
  const lowest = (w: number): number => {
    const wish = new Wishing(lore, () => ({ ...known(), times: lore.times }), true)
    for (let t = 0; t < 3; t += 0.05) {
      wish.step(0.05, { quiet: true, breaks: false, hides: false })
    }
    const s = new Screen()
    s.size(w, 300, false)
    wish.paint(s, { x: 100, y: 100, half: 10 })
    return [...s.px].reduce((low, c, k) => (k % 4 !== 3 && c > 0 ? Math.floor(k / 4 / w) : low), 0)
  }
  expect(lowest(360)).toBeLessThan(300 - SILL.high)
  expect(lowest(720)).toBeGreaterThan(300 - SILL.high)
})
