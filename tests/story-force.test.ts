import { describe, expect, test } from 'bun:test'
import { Answerers } from '../src/story/force/answerers'
import { Either } from '../src/story/force/either'
import { HELD_S } from '../src/story/base/press.constants'
import type { Answerer, Blow, Target } from '../src/story/force/force'
import { BLOWS, HURT } from '../src/story/force/force.constants'
import { healed, hurtBy } from '../src/story/force/hurt'
import { Use, type Press } from '../src/story/force/use'

const at = { col: 10, row: 10 }
const blow = (over: Partial<Blow> = {}): Blow => ({ force: 'push', at, dir: { x: 0, y: 0 }, reach: 5, strength: 1, by: 'pilot', ...over })
const target = (over: Partial<Target> = {}): Target => ({ at, off: 0, stand: at, near: () => true, hit: () => undefined, ...over })
const answering = (t: Target): Answerer => ({ aim: (force) => (force === 'push' ? t : null), around: (force) => (force === 'push' ? [t] : []) })

describe('the answerers of a scene', () => {
  test('give the nearest that answers that force', () => {
    const all = new Answerers()
    const [far, near] = [target({ off: 7 }), target({ off: 2 })]
    all.add(answering(far))
    all.add(answering(near))
    expect(all.aim('push', 0, 0)).toBe(near)
    expect(all.aim('cut', 0, 0)).toBeNull()
  })

  test('take up what is sent in the next step, so many a frame and no more', () => {
    const all = new Answerers()
    let struck = 0
    let rested = 0
    all.add({ aim: () => null, rest: () => rested++ })
    all.add(answering(target({ hit: () => { struck++; all.send(blow()) } })))
    all.send(blow())
    expect(struck).toBe(0)
    all.step(0.1)
    expect([struck, rested]).toEqual([1, 1])
    all.step(0.1)
    expect(struck).toBe(2)
    for (let k = 0; k < BLOWS.queued * 2; k++) {
      all.send(blow())
    }
    struck = 0
    all.step(0.1)
    expect(struck).toBe(BLOWS.most)
    all.clear()
    struck = 0
    all.step(0.1)
    expect(struck).toBe(0)
  })

  test('let every sent blow strike the living, for none of them is from his hand', () => {
    const all = new Answerers()
    const got: Blow[] = []
    all.add(answering(target({ harms: true, hit: (b) => got.push(b) })))
    all.send(blow({ by: 'pilot', lead: { x: 1, y: 1, wx: 0, wy: 0, mouse: true } }))
    all.send(blow({ by: 'world' }))
    all.step(0.1)
    expect(got.map((b) => [b.by, b.hop, b.lead])).toEqual([['pilot', 0, undefined], ['world', 0, undefined]])
  })

  test('pass a blow on a few times only, weaker each time, and it stays his', () => {
    const all = new Answerers()
    const got: Blow[] = []
    all.add(answering(target({ hit: (b) => { got.push(b); all.send({ ...b }) } })))
    all.send(blow({ strength: 10 }))
    for (let k = 0; k < BLOWS.hops + 4; k++) {
      all.step(0.1)
    }
    expect(got.map((b) => b.hop)).toEqual(Array.from({ length: BLOWS.hops + 1 }, (_, k) => k))
    got.forEach((b, k) => expect(b.strength).toBeCloseTo(10 * BLOWS.fades ** k))
    expect(got.every((b) => b.by === 'pilot')).toBe(true)
  })

  test('let the weakest give way where too many wait', () => {
    const all = new Answerers()
    const got: number[] = []
    all.add(answering(target({ hit: (b) => got.push(b.strength) })))
    for (let k = 0; k < BLOWS.queued; k++) {
      all.send(blow({ strength: k === 3 ? 1 : 2 }))
    }
    all.send(blow({ strength: 9 }))
    all.send(blow({ strength: 0.5 }))
    for (let k = 0; k < BLOWS.queued; k++) {
      all.step(0.1)
    }
    expect([got.length, got.indexOf(9), got.includes(1), got.includes(0.5)]).toEqual([BLOWS.queued, 3, false, false])
  })
})

describe('a press that may mean either of two things', () => {
  const press: Press = { x: 0, y: 0, held: true, key: true, wx: 0, wy: 0 }
  const chosen = (key: boolean, steps: { s: number; p?: Partial<Press>; away?: boolean }[]): string[] => {
    const either = new Either()
    const got: string[] = []
    either.wait(key, () => got.push('short'), () => got.push('long'))
    for (const { s, p, away = false } of steps) {
      either.step(s, { ...press, ...p }, away)
    }
    return got
  }

  test('is the first let go soon, drawn away or walked off, and the second held', () => {
    expect(chosen(false, [{ s: HELD_S - 0.01 }])).toEqual([])
    expect(chosen(false, [{ s: HELD_S }, { s: 1, p: { held: false } }])).toEqual(['long'])
    expect(chosen(false, [{ s: 0.1 }, { s: 0.01, p: { held: false } }])).toEqual(['short'])
    expect(chosen(false, [{ s: 0.1, away: true }])).toEqual(['short'])
    expect(chosen(false, [{ s: 0.1, p: { wx: 1 } }])).toEqual(['short'])
    expect(chosen(false, [{ s: 0.1, p: { wy: -1 } }])).toEqual(['short'])
    expect(chosen(true, [{ s: 0.1, p: { held: false }, away: true }, { s: HELD_S }])).toEqual(['long'])
    expect(chosen(true, [{ s: 0.1, p: { key: false } }])).toEqual(['short'])
  })
})

describe('a thing used on a thing', () => {
  const press: Press = { x: 0, y: 0, held: true, key: false, wx: 0, wy: 0 }
  const stroke = { force: 'push', reach: 4, strength: 1, by: 'pilot' } as const
  const used = (over: Partial<Target>) => {
    let hits = 0
    let engaged = 0
    const use = new Use(() => engaged++)
    const t = target({ hit: () => hits++, ...over })
    const go = (s: number, p: Partial<Press> = {}): void => {
      for (let k = 0; k < Math.round(s * 20); k++) {
        use.step(0.05, { ...press, ...p })
      }
    }
    const begin = (): void => use.begin(t, stroke, { col: 0, row: 10 }, { x: 0, y: 0 })
    return { use, go, begin, count: () => ({ hits, engaged }) }
  }

  test('strikes at once, for as long as the button is down', () => {
    const k = used({})
    k.begin()
    k.go(0.2)
    expect(k.count()).toEqual({ hits: 4, engaged: 4 })
    k.go(0.1, { held: false })
    k.go(0.2)
    expect(k.count().hits).toBe(4)
    expect(k.use.target).toBeNull()
  })

  test('strikes the living only after a wind-up, which letting go calls off', () => {
    const k = used({ harms: true })
    k.begin()
    k.go(BLOWS.windup - 0.1)
    k.go(0.1, { held: false })
    k.begin()
    k.go(BLOWS.windup - 0.1)
    expect(k.count().hits).toBe(0)
    k.go(0.3)
    expect(k.count().hits).toBeGreaterThan(0)
  })

  test('stops at what gets out of reach, and goes after it only when led by the pointer and it does not live', () => {
    const run = (over: Partial<Target>, mouse: boolean): { hits: number; again: number; busy: boolean } => {
      const at = { col: 10, row: 10 }
      const from = { col: 0, row: 10 }
      let hits = 0
      let again = 0
      const use = new Use(() => undefined)
      const t = target({ at, near: (k) => Math.hypot(k.col - at.col, k.row - at.row) < 12, hit: () => hits++, ...over })
      use.begin(t, stroke, from, mouse ? { x: 0, y: 0 } : null, () => again++)
      const go = (s: number): void => {
        for (let k = 0; k < Math.round(s * 20); k++) {
          use.step(0.05, { ...press, key: true })
        }
      }
      go(1)
      at.col = 10 + BLOWS.slack
      hits = 0
      go(0.1)
      expect([hits > 0, use.target !== null]).toEqual([true, true])
      at.col = 30
      hits = 0
      go(0.5)
      return { hits, again, busy: use.target !== null }
    }
    expect(run({}, true)).toEqual({ hits: 0, again: 1, busy: false })
    expect(run({}, false)).toEqual({ hits: 0, again: 0, busy: false })
    expect(run({ harms: true }, true)).toEqual({ hits: 0, again: 0, busy: false })
  })

  test('calls off a wind-up when the living one walks out of reach', () => {
    const at = { col: 10, row: 10 }
    let hits = 0
    const use = new Use(() => undefined)
    use.begin(target({ at, harms: true, near: () => at.col < 20, hit: () => hits++ }), stroke, { col: 0, row: 10 }, { x: 0, y: 0 })
    use.step(BLOWS.windup / 2, press)
    at.col = 40
    use.step(0.05, press)
    at.col = 10
    use.step(BLOWS.windup, press)
    use.step(0.1, press)
    expect([hits, use.target]).toEqual([0, null])
  })

  test('ends when there is no more to do', () => {
    let done = false
    const k = used({ over: () => done })
    k.begin()
    k.go(0.1)
    done = true
    k.go(0.1)
    expect(k.count().hits).toBe(2)
    expect(k.use.target).toBeNull()
  })
})

describe('the hurt of the living', () => {
  test('a push lays him down and heat pains him, both heal, and he knows whether it was only the world', () => {
    const down = hurtBy(undefined, blow({ by: 'world' }), 0.1)
    expect(down).toEqual({ down: HURT.down, pain: 0, by: 'world' })
    const burnt = hurtBy(down, blow({ force: 'heat', by: 'pilot' }), 1)
    expect(burnt.pain).toBeCloseTo(HURT.burn)
    expect(hurtBy(burnt, blow({ force: 'heat', by: 'world', strength: 9 }), 1)).toMatchObject({ pain: 1, by: 'pilot' })
    expect(healed(burnt, HURT.down)?.down).toBe(0)
    expect(healed(burnt, HURT.heals)).toBeUndefined()
  })
})
