import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { newStation } from '../src/story/station/kept'
import { laySky } from '../src/story/station/view/beyond'
import { type Body } from '../src/story/station/walk/body'
import { DOCK, onFoot, POST, type OnFoot } from './helpers/stationRig'

const body = (r: OnFoot) => r.scene.walker.body
const stands = (r: OnFoot) => () => body(r).mode === 'stand'

describe('walking and leaping', () => {
  test('he does not fall off the broken arm by walking, and a short leap carries him over the gap', () => {
    const r = onFoot()
    r.go(6, ['KeyD'])
    expect(body(r).mode).toBe('stand')
    expect(body(r).x).toBeLessThan(-185)
    r.go(0.3, ['KeyD', 'Space'])
    r.go(0.1, ['KeyD'])
    expect(body(r).mode).toBe('air')
    r.go(5, ['KeyD'], stands(r))
    expect(body(r).x).toBeGreaterThan(-138)
    expect(r.did).toContain('spring')
    expect(r.did).toContain('over')
  })

  test('held longer he leaps higher', () => {
    const highest = (held: number): number => {
      const r = onFoot()
      let top = 0
      r.go(held, ['Space'])
      r.go(4, [], () => { top = Math.min(top, body(r).y); return false })
      return top
    }
    expect(highest(0.7)).toBeLessThan(highest(0.1) - 40)
  })

  test('a key pressed a moment before he lands is not lost', () => {
    const r = onFoot()
    r.scene.walker.put(30, 54)
    r.go(0.05, ['Space'])
    r.go(9, [], () => body(r).vy > 0 && body(r).y > 51)
    expect(body(r).mode).toBe('air')
    r.go(0.05, ['Space'])
    r.go(0.3, [])
    expect(r.scene.walker.leaps).toBe(2)
  })

  test('he goes where the mouse draws him', () => {
    const r = onFoot()
    r.pull(20, -14)
    expect(body(r).mode).toBe('air')
    expect(body(r).vx).toBeGreaterThan(8)
    expect(body(r).vy).toBeLessThan(-8)
  })

  test('a long leap turns him once over himself and never back, not even when he strikes a wall', () => {
    const r = onFoot()
    r.scene.walker.put(30, 54)
    r.go(1.1, ['KeyD', 'Space'])
    r.go(0.02, ['KeyD'])
    const turns: number[] = []
    r.go(6, [], () => { turns.push(r.scene.walker.turn); return turns.length > 9 && body(r).mode !== 'air' })
    expect(Math.max(...turns)).toBeGreaterThan(5)
    const back = turns.slice(0, -1).map((t, k) => Math.max(0, ...turns.slice(0, k)) - t)
    expect(Math.max(...back)).toBeLessThan(1.2)
  })
})

describe('by the mouse alone', () => {
  test('he looks to a place there is no way to and shakes his head, and to no other', () => {
    const sent = (x: number, y: number): { x: number; left: boolean; shook: boolean } => {
      const r = onFoot()
      let shook = false
      r.click(x, y)
      r.go(20, [], () => {
        shook ||= r.scene.walker.nay > 0
        return shook
      })
      expect(r.scene.walker.bound).toBe(false)
      return { x: body(r).x, left: r.scene.walker.left, shook }
    }
    expect(sent(-400, -60)).toEqual({ x: DOCK.out, left: true, shook: true })
    expect(sent(300, 90)).toEqual({ x: DOCK.out, left: false, shook: true })
    expect(sent(-60, -60).shook).toBe(false)
    expect(sent(200, 10).shook).toBe(false)
  })

  test('he leaves off shaking his head when he is sent on', () => {
    const r = onFoot()
    r.click(300, 90)
    r.go(0.3)
    expect(r.scene.walker.nay).toBeGreaterThan(0)
    const still = r.paint().px32.slice()
    r.go(0.12)
    expect(r.paint().px32).not.toEqual(still)
    r.click(-60, -60)
    r.go(0.1)
    expect(r.scene.walker.nay).toBe(0)
  })

  test('he goes in, takes the chart and the iron, brings them to his ship and goes aboard', () => {
    const r = onFoot()
    const till = (x: number, y: number, s: number): void => { r.click(x, y); r.go(s, [], () => !r.scene.walker.bound && r.scene.errands.goal === null && body(r).mode === 'stand') }
    till(-120, -14, 14)
    till(104, 48, 30)
    till(201, 30, 30)
    expect(r.scene.carry.behind.map((k) => k.load).sort()).toEqual(['chart', 'iron'])
    till(-90, -14, 60)
    till(DOCK.x, DOCK.y, 30)
    r.go(3)
    expect([...r.given].sort()).toEqual(['chart', 'iron'])
    expect(r.home()).toBe(0)
    r.click(DOCK.x, DOCK.y)
    r.go(3)
    expect(r.home()).toBe(1)
    expect(r.scene.lying.all.map((k) => k.load)).toEqual(['fuel'])
  }, 20000)

  test('what floats there gives way and stays in its own room', () => {
    const r = onFoot()
    r.scene.walker.put(20, 54)
    const from = r.scene.loose.all.map((k) => k.x)
    for (let k = 0; k < 12; k++) {
      r.go(0.5, [k % 2 === 0 ? 'KeyD' : 'KeyA', 'Space'])
      r.go(3, [k % 2 === 0 ? 'KeyD' : 'KeyA'])
    }
    const { all } = r.scene.loose
    expect(all.some((k, i) => Math.abs(k.x - from[i]) > 12)).toBe(true)
    const room = (x: number): number => [4, 122].filter((d) => x > d).length
    expect(all.map((k) => room(k.x))).toEqual(from.map(room))
    expect(all.some((k) => POST.inDoor(k.x, k.y))).toBe(false)
  })
})

describe('the sky behind him', () => {
  test('never shows a row twice, however far he has gone', () => {
    const [s, sky] = [new Screen(), new Screen()]
    s.size(72, 45, false)
    sky.size(80, 53, false)
    sky.px32.forEach((_, i) => { sky.px32[i] = i })
    for (const [x, y] of [[0, 0], [-3000, -3000], [3000, 3000]]) {
      laySky(s, sky, x, y)
      expect(new Set(s.px32).size).toBe(72 * 45)
    }
  })
})

describe('too far', () => {
  const gone = (r: OnFoot): void => {
    r.scene.walker.put(100, -58)
    r.go(1.3, ['Space'])
    r.go(12, [], () => body(r).mode === 'lost')
  }

  test('the small one fetches him and is spent; it lies beside him and can be carried home', () => {
    const r = onFoot()
    gone(r)
    expect(body(r).mode).toBe('lost')
    r.go(40, [], stands(r))
    expect(body(r).mode).toBe('stand')
    expect(r.kept.spent).toBe(true)
    expect(Math.abs(r.scene.walker.turn)).toBeLessThan(0.05)
    expect(r.scene.errands.reach).toBe('small')
  })

  test('after that the hook of his own ship does, and as often as he likes', () => {
    const r = onFoot({ ...newStation(0), spent: true })
    for (let k = 0; k < 2; k++) {
      gone(r)
      expect(r.scene.fetcher.hook).toBe(true)
      r.go(40, [], stands(r))
      expect(body(r).mode).toBe('stand')
      r.go(8)
    }
    expect(r.kept.small).toBeNull()
  })
})

describe('never inside a wall', () => {
  const walls: { x: number; y: number; side: number }[] = []
  for (let y = -20; y <= 50; y += 3) {
    for (let x = -110; x < 236; x++) {
      for (const side of [1, -1]) {
        if (POST.free(x, y) && !POST.free(x + side, y) && POST.within(x, y - 8)) {
          walls.push({ x, y, side })
        }
      }
    }
  }
  const hanging = (r: OnFoot, { x, y, side }: (typeof walls)[number]): boolean => {
    Object.assign(body(r), { mode: 'hold', x, y, vx: 0, vy: 0, side, edge: NaN } satisfies Body)
    r.go(0.02)
    return body(r).mode === 'hold'
  }

  test('drawn along the wall he hangs on, he leaps, and is not pushed into it', () => {
    let hung = 0
    for (const wall of walls) {
      for (const pull of [[-3, 40], [3, 40], [-3, -40], [3, -40]] as const) {
        const r = onFoot()
        if (hanging(r, wall)) {
          hung++
          r.pull(pull[0], pull[1])
          expect(r.scene.walker.leaps).toBe(1)
          expect(Math.hypot(body(r).vx, body(r).vy)).toBeGreaterThan(pull[1] < 0 && POST.free(wall.x, wall.y - 3) ? 10 : -1)
          expect(Math.abs(body(r).x - wall.x)).toBeLessThan(6)
          r.go(4, [], () => { expect(POST.free(body(r).x, body(r).y)).toBe(true); return stands(r)() })
        }
      }
    }
    expect(hung).toBeGreaterThan(200)
  }, 30000)

  test('at an edge, the key to leap with the key up draws him over it and not away', () => {
    const over = walls.filter(({ x, side }) => !Number.isNaN(POST.roofAt(x + side * 4))).find((wall) => {
      const r = onFoot()
      return hanging(r, wall) && (r.go(4, ['KeyW'], () => !Number.isNaN(body(r).edge)), !Number.isNaN(body(r).edge))
    })
    expect(over).toBeDefined()
    const r = onFoot()
    hanging(r, over as (typeof walls)[number])
    r.go(4, ['KeyW'], () => !Number.isNaN(body(r).edge))
    const { edge } = body(r)
    r.go(3, ['KeyW', 'Space'], stands(r))
    expect(r.scene.walker.leaps).toBe(0)
    expect(body(r)).toMatchObject({ mode: 'stand' })
    expect(Math.abs(body(r).y - edge)).toBeLessThan(3)
  })

  test('and were he ever in one, he is free at once and can go on', () => {
    const r = onFoot()
    for (const [x, y] of [[0, -20], [119, 40], [60, -56], [-100, 5], [-250, 0]] as const) {
      expect(POST.free(x, y) || !POST.hard(x, y - 1)).toBe(false)
      Object.assign(body(r), { mode: 'stand', x, y, vx: 0, vy: 0, edge: NaN, side: 1 } satisfies Body)
      r.go(0.02)
      expect(POST.free(body(r).x, body(r).y)).toBe(true)
      r.go(8, [], stands(r))
      expect(body(r).mode).toBe('stand')
    }
  })
})

describe('his ship', () => {
  test('is boarded by a click, whatever lies beside the clamp', () => {
    const r = onFoot({ ...newStation(0), spent: true, small: { x: -227, y: -22 } })
    r.click(DOCK.x, DOCK.y)
    r.go(6)
    expect(r.home()).toBe(1)
    expect(r.did).not.toContain('take')
  })

  /* The way he began to think out where he stood must not be flown from where he has slid to. */
  test('is reached by one click from the brim he is just sliding off', () => {
    const r = onFoot()
    r.scene.walker.put(0, -60)
    r.go(1)
    r.go(0.15, ['KeyA'])
    r.click(-230, -20)
    r.go(12, [], () => {
      expect(body(r).mode).not.toBe('lost')
      return Math.abs(body(r).x + 230) < 20
    })
    expect(Math.abs(body(r).x + 230)).toBeLessThan(20)
  })

  test('is reached again after whatever he did before', () => {
    let s = 0
    const some = (): number => { s = (s * 48271) % 2147483647; return s / 2147483647 }
    const places = [[-30, -18], [20, 30], [150, 30], [220, 30], [-100, -20], [-230, -20], [120, -60], [180, -120]] as const
    for (let run = 1; run <= 16; run++) {
      s = run * 7919 + 13
      const r = onFoot()
      const outOfWalls = (): boolean => { expect(r.scene.fetcher.has || body(r).mode === 'lost' || POST.free(body(r).x, body(r).y)).toBe(true); return false }
      for (let k = 0; k < 24; k++) {
        const what = some()
        if (what < 0.3) {
          r.go(0.1 + some() * 1.4, ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space'].filter(() => some() < 0.28), outOfWalls)
          r.go(0.05 + some(), [], outOfWalls)
        } else if (what < 0.65) {
          r.pull((some() - 0.5) * 140, (some() - 0.5) * 80)
          r.go(some() * 2, [], outOfWalls)
        } else {
          const [x, y] = places[Math.floor(some() * places.length)]
          r.click(x + (some() - 0.5) * 30, y + (some() - 0.5) * 20)
          r.go(some() * 8, [], outOfWalls)
        }
      }
      const homes = r.home()
      r.go(60, [], () => stands(r)() && !r.scene.fetcher.has)
      for (let t = 0; t < 8 && r.home() === homes; t++) {
        r.scene.walker.stop()
        r.click(DOCK.x, DOCK.y)
        r.go(25, [], () => r.home() > homes || (!r.scene.walker.bound && stands(r)() && r.scene.errands.goal === null))
        r.go(2.5)
      }
      expect(r.home()).toBeGreaterThan(homes)
    }
  }, 60000)
})
