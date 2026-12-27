import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { hash } from '../src/story/base/math'
import { LINES } from '../src/story/hints/hints.constants'
import { newStation } from '../src/story/station/kept'
import type { Kind } from '../src/story/station/plans/plan'
import { PLANS } from '../src/story/station/plans/plans'
import { RELAY } from '../src/story/station/plans/relay'
import { WATCH } from '../src/story/station/plans/watch'
import { Loose } from '../src/story/station/view/loose'
import { Sheets } from '../src/story/station/view/sheets'
import { Solid } from '../src/story/station/walk/solid'
import { DRAW } from '../src/story/station/walk/walk.constants'
import { burns, Gloom } from '../src/story/station/weight/gloom'
import { placesOf } from '../src/story/station/weight/led'
import { BOOTS, WEIGHT, type Dim } from '../src/story/station/weight/weight.constants'
import { onFoot, type OnFoot } from './helpers/stationRig'
import { outside } from './helpers/postRig'
import { standInPage } from './helpers/storyRig'
import { onYard } from './helpers/yardRig'

let leavePage = (): void => undefined
beforeAll(() => { leavePage = standInPage() })
afterAll(() => leavePage())

const SLOW = 100_000
const WORN = { gear: { wears: (piece: string) => piece === 'line', wear: () => true } }
const [WATCHED, CALLED] = [WATCH, RELAY].map((plan) => Solid.of(plan))
const dead = (kind: Kind, calm = false): OnFoot => onFoot(newStation(0, kind), calm, WORN)
const PLACES = (['watch', 'relay'] as const).map((kind) => [kind, placesOf(Solid.of(PLANS[kind]))] as const)

/* He is far out, and the drone has just taken hold of him. */
function drawn(kind: Kind, from: { x: number; y: number }): OnFoot {
  const r = dead(kind)
  const { walker, fetcher } = r.scene
  walker.put(from.x, from.y)
  r.go(0.2)
  Object.assign(walker.body, { mode: 'air', y: from.y - 60, vx: 20, vy: -90, bare: true })
  r.go(40, [], () => fetcher.has)
  expect(fetcher.has).toBe(true)
  return r
}

describe('what a place weighs', () => {
  test('is asked of its plan, at the border of every part', () => {
    const { x0, x1, y0, y1 } = WATCH.weighs.open!
    const near = [[x1 - 2, 0], [x1 + 1, 0], [x1 + 20, 0], [x0 - 4, -16], [x0 + 1, -20], [-30, y1 - 6], [-30, y0 - 2], [60, 0], [180, 0], [180, -70]] as const
    expect(near.map(([x, y]) => WATCHED.weightAt(x, y))).toEqual(['none', 'little', 'little', 'none', 'none', 'none', 'none', 'little', 'little', 'none'])
    const [door] = RELAY.doors
    expect([door.x0 - 1, door.x0 + 1, 46].map((x) => CALLED.weightAt(x, -8))).toEqual(['none', 'little', 'little'])
    const { on } = onYard(0.5).scene.walker
    for (let x = on.from; x < on.to; x += 25) {
      expect(on.weightAt(x, on.roofAt(x) - 8)).toBe('full')
    }
  })

  test('and draws him by that, or by his boots alone while they hold', () => {
    const roof = WATCHED.roofAt(150)
    expect(WATCHED.drawAt(60, 40, true)).toBe(WEIGHT.little)
    expect(WATCHED.drawAt(60, 40)).toBe(WEIGHT.little)
    expect([4, BOOTS.reach + 4].map((up) => WATCHED.drawAt(150, roof - up, true))).toEqual([BOOTS.pull, 0])
    expect(WATCHED.drawAt(150, roof - DRAW.near + 4)).toBe(DRAW.pull)
  })

  test('he goes light, and lighter still on a hull', () => {
    const paces = [[60, 54], [150, WATCHED.roofAt(150)]].map(([x, y]) => {
      const r = dead('watch')
      r.scene.walker.put(x, y)
      r.go(1.5, ['KeyD'])
      return r.scene.walker.body.vx
    })
    expect(paces[0]).toBeGreaterThan(paces[1])
    expect(paces[1]).toBeGreaterThan(paces[0] * 0.85)
  })

  test('a leap in a dead room comes down again, and one off the hull does not', () => {
    const up = (x: number, y: number): OnFoot => {
      const r = dead('watch')
      r.scene.walker.put(x, y)
      r.go(0.4)
      r.go(0.5, ['Space'])
      r.go(9, [], () => r.scene.walker.body.mode !== 'air')
      return r
    }
    expect(up(60, 54).scene.walker.body.mode).toBe('stand')
    expect(['stand', 'hold']).not.toContain(up(120, WATCHED.roofAt(120)).scene.walker.body.mode)
  })
})

describe('what is loose there', () => {
  const after = (seconds: number, by: { x: number; y: number }): Loose => {
    const loose = new Loose(WATCHED, WATCH)
    for (let k = 0; k < seconds * 60; k++) {
      loose.step(1 / 60, { ...by, vx: 0, vy: 0 })
    }
    return loose
  }

  test('hangs where nothing weighs, sinks where he comes and it weighs a little, and lies still', () => {
    const { all } = after(30, { x: 60, y: 30 })
    const jars = all.filter((k) => k.is === 'jar')
    const [low, hung] = [jars.find((k) => k.x > 0)!, jars.find((k) => k.x < 0)!]
    expect(low.y + low.r).toBeGreaterThan(50)
    expect(Math.hypot(low.vx, low.vy)).toBeLessThan(0.5)
    expect(hung.y).toBeLessThan(28)
    expect(Math.hypot(hung.vx, hung.vy)).toBeGreaterThan(0)
  })
})

describe('the dark room', () => {
  test('is asked by place, keeps none of his light, and burns steady for calm eyes', () => {
    const laid = new Sheets(WATCH)
    const gloom = new Gloom(laid)
    const { box, gloom: [dark] } = WATCH as { box: typeof WATCH.box; gloom: readonly Dim[] }
    const at = (x: number, y: number): number => (y - box.top) * box.w + x - box.left
    expect([gloom.has(180, 0), gloom.has(60, 0)]).toEqual([true, false])
    expect(dark).toBeDefined()
    laid.seen[at(180, 0)] = laid.seen[at(60, 0)] = 200
    gloom.forgets()
    expect([laid.seen[at(180, 0)], laid.seen[at(60, 0)]]).toEqual([0, 200])
    const burnt = (calm: boolean): number => new Set(Array.from({ length: 600 }, (_, k) => burns(k / 10, calm))).size
    expect([burnt(true), burnt(false) > 2]).toEqual([1, true])
  })
})

describe('the drone he leads', () => {
  test('knows a place by his ship, before the door and on the roofs, and he can stand on each', () => {
    for (const [kind, places] of PLACES) {
      const { dock, wayOut } = PLANS[kind]
      expect(places[0]).toEqual({ x: dock.out, y: dock.sole })
      expect(places).toContainEqual({ x: wayOut.x, y: wayOut.y })
      expect(places.length).toBeGreaterThan(4)
    }
    expect(PLACES[0][1].some((k) => k.x > 0 && k.y < -50)).toBe(true)
  })

  test('left alone it takes him where he stood', () => {
    const r = drawn('watch', { x: 200, y: WATCHED.roofAt(200) })
    r.go(30, [], () => r.scene.walker.body.mode === 'stand')
    expect(Math.abs(r.scene.walker.body.x - 200)).toBeLessThan(6)
    expect(r.did).not.toContain('steer')
  })

  test('led there by keys it comes to every one of them', () => {
    for (const [kind, places] of PLACES) {
      const from = places[places.length - 1]
      for (const to of places) {
        const r = drawn(kind, from)
        const { walker, led } = r.scene
        const now = (): { x: number; y: number } => led.at ?? from
        for (let k = 0; k < 40 && Math.hypot(now().x - to.x, now().y - to.y) > 1; k++) {
          const [dx, dy] = [to.x - now().x, now().y - to.y]
          const was = now()
          for (const keys of [[Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'KeyD' : 'KeyA') : dy > 0 ? 'KeyW' : 'KeyS'], [dx > 0 ? 'KeyD' : 'KeyA'], [dy > 0 ? 'KeyW' : 'KeyS']]) {
            if (now() === was) {
              r.go(0.03, keys)
              r.go(0.02)
            }
          }
        }
        expect([kind, to, now()]).toEqual([kind, to, { x: to.x, y: to.y }])
        r.go(40, [], () => walker.body.mode === 'stand')
        expect([walker.body.mode, Math.hypot(walker.body.x - to.x, walker.body.y - to.y) < 4]).toEqual(['stand', true])
        expect(r.did.includes('steer')).toBe(to !== from)
      }
    }
  }, SLOW)
})

test('a key held for his jets as the drone takes him chooses no place, and one pressed anew does', () => {
  const r = dead('watch')
  const { walker, fetcher, led } = r.scene
  walker.put(150, walker.on.roofAt(150))
  r.go(0.2)
  Object.assign(walker.body, { mode: 'air', y: walker.body.y - 60, vx: 20, vy: -90, bare: true })
  r.go(40, ['KeyD'], () => fetcher.has)
  expect(fetcher.has).toBe(true)
  r.go(1.5, ['KeyD'])
  expect(led.at).toBeNull()
  r.go(0.05)
  r.go(0.05, ['KeyA'])
  expect(led.at).not.toBeNull()
}, SLOW)

test('while the drone draws him the row names the four keys that lead it, and his own again afterwards', () => {
  const { r, post } = outside()
  const { walker, fetcher } = post.station
  expect(post.place).toBe('hull')
  Object.assign(walker.body, { mode: 'air', y: walker.body.y - 90, vx: 20, vy: -90, bare: true })
  expect(r.until(() => fetcher.has)).toBe(true)
  expect(post.place).toBe('drawn')
  expect(LINES.drawn.map((k) => k.key)).toContain('wasd')
  expect(r.until(() => !fetcher.has)).toBe(true)
  expect(post.place).toBe('hull')
}, SLOW)

test('on a hull a tap is a hop that his boots end, and a held leap carries him off', () => {
  for (const kind of ['watch', 'relay'] as const) {
    for (const side of [[], ['KeyA'], ['KeyD']]) {
      const [tapped, held] = [0.05, 0.6].map((s) => {
        const r = dead(kind)
        const { walker } = r.scene
        walker.put(100, walker.on.roofAt(100))
        r.go(0.3)
        r.go(s, ['Space', ...side])
        r.go(9, [], () => walker.body.mode === 'stand' || walker.body.mode === 'hold' || walker.lostS > 0)
        return walker.body.mode
      })
      expect([kind, side, ['stand', 'hold'].includes(tapped)]).toEqual([kind, side, true])
      if (side.length === 0) {
        expect(['air', 'lost']).toContain(held)
      }
    }
  }
}, SLOW)

describe('his line at each weight', () => {
  test('holds him where nothing weighs, and where all does, and lets him go', () => {
    const yard = onYard(0.5, false, WORN)
    for (const r of [dead('watch'), yard]) {
      const { walker, line } = r.scene
      const { on } = walker
      const x = r === yard ? on.plan.dock.out : 150
      line.scrap.all.length = 0
      walker.put(x, r === yard ? on.plan.dock.sole : on.roofAt(x))
      const { y } = walker.body
      r.go(0.2)
      r.go(0.4, ['Space'])
      r.go(1.5, [], () => y - walker.body.y > 40)
      r.go(3, ['KeyF', 'KeyS'], () => line.held !== null)
      expect(line.held).not.toBeNull()
      const long = line.held!.swing.long
      r.go(0.6, ['KeyF', 'KeyW'])
      expect(line.held === null || line.held.swing.long < long).toBe(true)
      r.go(0.3)
      expect(line.held).toBeNull()
    }
  })

  test('brings what hangs in the open node, and what lies in a room', () => {
    for (const [load, x, y] of [['fuel', -50, 30], ['iron', 50, 54]] as const) {
      const r = dead('watch')
      const { walker, carry } = r.scene
      walker.put(x, y)
      walker.left = false
      r.go(0.3)
      r.go(3, ['KeyF'], () => carry.has(load))
      expect([load, carry.has(load)]).toEqual([load, true])
    }
  })
})

test('a long play by any keys loses nobody, and never sticks him in a wall', () => {
  const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'Space', 'KeyF'] as const
  let lost = 0
  for (const [kind, seed] of [['watch', 1], ['watch', 2], ['watch', 3], ['relay', 4], ['relay', 5]] as const) {
    const r = dead(kind)
    const { walker } = r.scene
    let [awayS, longest] = [0, 0]
    const sound = (): boolean => {
      const { mode, x, y } = walker.body
      if (!Number.isFinite(x + y) || (mode !== 'lost' && !walker.on.free(x, y))) {
        throw new Error(`${kind} ${seed}: ${mode} ${x} ${y}`)
      }
      lost += Number(mode === 'lost')
      awayS = mode === 'stand' || mode === 'hold' || mode === 'mast' ? 0 : awayS + 1 / 120
      longest = Math.max(longest, awayS)
      return false
    }
    for (let k = 0; k < 420; k++) {
      r.go(0.1 + hash(seed, k) * 1.3, KEYS.filter((_, i) => hash(seed * 91 + k, i) > 0.72), sound)
    }
    r.go(60, [], () => sound() || ['stand', 'mast'].includes(walker.body.mode))
    expect(['stand', 'mast']).toContain(walker.body.mode)
    expect(longest).toBeLessThan(75)
  }
  expect(lost).toBeGreaterThan(0)
}, SLOW)
