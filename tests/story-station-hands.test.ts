import { describe, expect, test } from 'bun:test'
import type { Cue } from '../src/story/hints/cue'
import { STATION } from '../src/story/hints/film/stationFilms'
import { HullCues } from '../src/story/station/hullCues'
import { newStation } from '../src/story/station/kept'
import { DRIFT } from '../src/story/station/view/loose.constants'
import { WATCH } from '../src/story/station/plans/watch'
import { NEAR } from '../src/story/station/view/view.constants'
import { springOf } from '../src/story/station/walk/leap'
import { LEAP, PUFF } from '../src/story/station/walk/walk.constants'
import { DOCK, onFoot, POST, type OnFoot } from './helpers/stationRig'

const body = (r: OnFoot) => r.scene.walker.body

describe('a leap', () => {
  test('begins at the press, is an ordinary one for a tap, and grows while the key is held', () => {
    const fast = (held: number): number => {
      const r = onFoot()
      r.go(1 / 120, ['Space'])
      expect(body(r).mode).toBe('air')
      let top = 0
      r.go(held, ['Space'], () => { top = Math.max(top, -body(r).vy); return false })
      return top
    }
    const tap = -springOf(LEAP.tap, 0).vy
    expect(Math.abs(fast(0.08) - tap)).toBeLessThan(4)
    expect(fast(0.25)).toBeGreaterThan(tap + 8)
    expect(fast(LEAP.holdS)).toBeGreaterThan(LEAP.most - 12)
    expect(fast(2)).toBeLessThan(LEAP.most + 1)
  })

  test('held on into the landing does not make him leap again', () => {
    const r = onFoot()
    r.scene.walker.put(20, 54)
    r.go(9, ['Space'])
    expect([r.scene.walker.leaps, body(r).mode]).toEqual([1, 'stand'])
  })

  test('is bent by the small jets, and never by more than they can', () => {
    const across = (keys: readonly string[]): number => {
      const r = onFoot()
      r.scene.walker.put(100, -58)
      r.go(0.05, ['Space'])
      r.go(2.8, keys)
      expect(body(r).mode).toBe('air')
      return body(r).vx
    }
    expect(across([])).toBe(0)
    expect(across(['KeyD'])).toBeGreaterThan(PUFF.push)
    expect(across(['KeyA'])).toBeLessThan(-PUFF.push)
    expect(across(['KeyD'])).toBeCloseTo(PUFF.most, 0)
  })

  test('through a doorway strikes no frame, wherever in the opening he was sent', () => {
    for (const [sx, sy, x, y] of [[-100, -14, 0, 0], [-30, 30, 0, 8], [12, 54, 119, 8], [60, 54, 60, 0], [108, 54, 130, 0], [180, 54, 119, 0], [60, 54, 2, -8]] as const) {
      const r = onFoot()
      r.scene.walker.put(sx, POST.free(sx, sy) ? sy : sy - 1)
      r.go(1.2)
      r.click(x, y)
      let [struck, was] = [0, 0]
      r.go(20, [], () => {
        const { mode, vx } = body(r)
        struck += mode === 'air' && Math.abs(was) > 8 && Math.sign(vx) === -Math.sign(was) ? 1 : 0
        was = vx
        return !r.scene.walker.bound && mode === 'stand' && Math.abs(vx) < 1
      })
      expect([struck, Math.abs(body(r).x - x) < 12]).toEqual([0, true])
    }
  }, 30000)
})

describe('the hint for his legs', () => {
  test('is for a long leap at a gap one can cross, and for any leap elsewhere', () => {
    const at = (x: number, y: number): string[] => {
      const r = onFoot()
      r.scene.walker.put(x, y)
      r.go(0.5)
      return new HullCues(r.scene).all().map((k) => k.act).filter((k) => k === 'over' || k === 'spring')
    }
    expect(at(-198, -13)).toEqual(['over'])
    expect(at(-120, -13)).toEqual(['spring'])
    expect(at(100, -58)).toEqual(['spring'])
    expect(at(20, 54)).toEqual([])
  })

  test('hangs under him beside his ship, so that its picture leaves her free', () => {
    const { scene } = onFoot()
    const leap = (x: number): Cue | undefined => {
      scene.walker.put(x, -13)
      return new HullCues(scene).all().find((k) => k.act === 'spring')
    }
    const by = leap(-240)
    expect(by?.hang).toBeGreaterThan(by?.y ?? Infinity)
    expect(leap(-120)).toBeDefined()
    expect(leap(-120)?.hang).toBeUndefined()
  })

  test('offers the hand only what his arm reaches, and the way there before', () => {
    const r = onFoot()
    const far = (x: number): boolean | undefined => {
      r.scene.walker.put(x, 54)
      r.go(3)
      return new HullCues(r.scene).all().find((k) => k.act === 'take')?.far
    }
    expect(far(232)).toBe(true)
    expect(far(201)).toBe(false)
  })

  test('says the hand under what floats over him, and that one press leaps for it', () => {
    const r = onFoot()
    const fuel = WATCH.loads.fuel!
    r.scene.walker.put(fuel.x - 9, 30)
    r.go(2.5)
    expect(r.scene.errands.reach).toBeNull()
    expect(new HullCues(r.scene).all().find((k) => k.act === 'take')).toMatchObject({ bears: 'fuel', far: false })
    r.go(0.05, ['KeyE'])
    r.go(12, [], () => r.scene.carry.has('fuel'))
    expect(r.scene.carry.has('fuel')).toBe(true)
  })

  test('a click fetches the fuel from within, from the door and from his ship, and the iron at his feet', () => {
    const { fuel, iron } = WATCH.loads
    for (const [x, y, load] of [[-50, 30, 'fuel'], [-121, -12, 'fuel'], [WATCH.dock.out, WATCH.dock.sole, 'fuel'], [92, 54, 'iron'], [104, 54, 'iron'], [110, 54, 'iron']] as const) {
      const r = onFoot()
      r.scene.walker.put(x, y)
      r.go(0.3)
      const at = r.scene.lying.all.find((k) => k.load === load)!
      expect(Math.abs(at.x - (load === 'fuel' ? fuel! : iron!).x)).toBeLessThan(1)
      r.click(at.x, at.y)
      r.go(25, [], () => r.scene.carry.has(load))
      expect([x, load, r.scene.carry.has(load)]).toEqual([x, load, true])
    }
  })

  test('is played out here and not on the ground of a world, with the thing itself', () => {
    const { scene } = onFoot()
    for (const x of [-240, -198, -120]) {
      scene.walker.put(x, -13)
      const all = new HullCues(scene).all()
      expect(all.length).toBeGreaterThan(0)
      expect(all.filter((k) => k.film === undefined || !(k.film in STATION))).toEqual([])
    }
    scene.walker.put(201, 54)
    const near = scene.lying.near(scene.walker.middle, 60)
    expect(new HullCues(scene).all().find((k) => k.act === 'take')?.bears).toBe(near!.load)
  })

  test('makes room while the hand draws him', () => {
    const { scene } = onFoot()
    scene.walker.put(-198, -13)
    const cues = new HullCues(scene)
    expect(cues.all().length).toBeGreaterThan(0)
    scene.hands.pull = { x: -150, y: -50, power: 0.5 }
    expect(cues.all()).toEqual([])
  })
})

describe('what floats in the rooms', () => {
  test('is pushed by whoever comes through it, far faster than it drifts', () => {
    const r = onFoot()
    r.scene.walker.put(20, 54)
    const fastest = (): number => Math.max(...r.scene.loose.all.map((k) => Math.hypot(k.vx, k.vy)))
    expect(fastest()).toBeLessThan(DRIFT.own * 1.5)
    let top = 0
    r.go(0.5, ['KeyD', 'Space'])
    r.go(5, ['KeyD'], () => { top = Math.max(top, fastest()); return false })
    expect(top).toBeGreaterThan(DRIFT.least * 2)
    expect(r.scene.loose.all.some((k) => POST.inDoor(k.x, k.y))).toBe(false)
  })
})

describe('fetched', () => {
  const adrift = (r: OnFoot): void => {
    r.scene.walker.put(100, -58)
    r.go(1.3, ['Space'])
    r.go(12, [], () => body(r).mode === 'lost')
  }

  test('from straight above the hull he stands again within twelve and a half seconds of his leap, by the small one and by the hook', () => {
    for (const spent of [false, true]) {
      const r = onFoot({ ...newStation(0), spent })
      let t = 0
      adrift({ ...r, go: (seconds, keys, each) => r.go(seconds, keys, () => { t += 1 / 120; return each?.() === true }) })
      r.go(30, [], () => { t += 1 / 120; return body(r).mode === 'stand' })
      expect(t).toBeLessThan(12.5)
      expect(t).toBeGreaterThan(5)
    }
  })

  test('he is set down outside, even when he last stood in a room', () => {
    const r = onFoot()
    r.scene.walker.put(20, 30)
    r.go(2)
    expect(r.scene.walker.inside).toBe(true)
    Object.assign(body(r), { mode: 'air', x: 60, y: -170, vx: 0, vy: -40 })
    r.go(30, [], () => body(r).mode === 'stand')
    expect(r.kept.spent).toBe(true)
    expect(r.scene.walker.inside).toBe(false)
  })

  test('the small one, once it is in his ship, lies there no more', () => {
    const r = onFoot({ ...newStation(0), spent: true, small: { x: -230, y: -22 } })
    r.go(0.1, ['KeyE'])
    r.go(0.1)
    expect(r.scene.carry.has('small')).toBe(true)
    r.click(DOCK.x, DOCK.y)
    r.go(6, [], () => r.given.length > 0)
    expect([r.given, r.kept.got, r.kept.small]).toEqual([['small'], ['small'], null])
    r.go(0.1)
    expect(r.scene.lying.has('small')).toBe(false)
  })
})

describe('for calm eyes', () => {
  const wayIn = (calm: boolean): { sizes: Set<number>; most: number } => {
    const r = onFoot(newStation(0), calm)
    const sizes = new Set<number>()
    let most = 0
    const look = (): boolean => { sizes.add(r.scene.eyes.z); most = Math.max(most, Math.abs(r.scene.walker.turn)); return false }
    r.scene.walker.put(-100, -14)
    r.click(20, 40)
    r.go(9, [], look)
    r.scene.walker.put(30, 54)
    r.go(1.1, ['KeyD', 'Space'], look)
    r.go(5, [], look)
    return { sizes, most }
  }

  test('the view is near or far and nothing between, and he never turns over', () => {
    const [calm, other] = [wayIn(true), wayIn(false)]
    expect([...calm.sizes].sort()).toEqual([1, NEAR.z])
    expect(other.sizes.size).toBeGreaterThan(10)
    expect(calm.most).toBeLessThan(1.6)
    expect(other.most).toBeGreaterThan(5)
  })

  test('adrift he does not tumble', () => {
    const spun = (calm: boolean): number => {
      const r = onFoot(newStation(0), calm)
      Object.assign(body(r), { mode: 'lost', x: 60, y: -220, vx: 5, vy: -20 })
      r.go(1)
      return Math.abs(r.scene.walker.turn)
    }
    expect(spun(true)).toBe(0)
    expect(spun(false)).toBeGreaterThan(0.3)
  })
})
