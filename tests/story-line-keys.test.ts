import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { hash } from '../src/story/base/math'
import { Screen } from '../src/story/base/screen'
import type { Heard } from '../src/story/flight/input'
import type { Gear } from '../src/story/gear/gear'
import type { Place, Tells } from '../src/story/hints/cue'
import { Echo } from '../src/story/hints/echo/echo'
import { Hints } from '../src/story/hints/hints'
import { LINES, type Key } from '../src/story/hints/hints.constants'
import { LINE, WINDS } from '../src/story/line/line.constants'
import { Lore } from '../src/story/lore/lore'
import { newStation } from '../src/story/station/kept'
import { KINDS } from '../src/story/station/line/line.constants'
import type { Piece } from '../src/story/station/line/scrap'
import { toolOut } from '../src/story/station/line/tool'
import { Rim } from '../src/story/station/yard/rim'
import { FLAME } from '../src/story/station/yard/yard.constants'
import { inside, outside, stayOf } from './helpers/postRig'
import { onFoot, type OnFoot } from './helpers/stationRig'
import { standInPage } from './helpers/storyRig'
import { FIRST, onYard } from './helpers/yardRig'

let leavePage = (): void => undefined
beforeAll(() => { leavePage = standInPage() })
afterAll(() => leavePage())

const WORN = { gear: { wears: (piece: string) => piece === 'line', wear: () => true } }
const [E, F] = ['KeyE', 'KeyF']
const SLOW = 100_000
const crateAt = (x: number, y: number): Piece => ({ is: 'crate', ...KINDS.crate, x, y, z: 0, vx: 0, vy: 0, vz: 0, turn: 0, spin: 0, home: { x, y }, broken: false, open: 0, owed: 0 })

describe('a press that nothing took', () => {
  test('is gone with its step: E while a crate hangs on the line boards her no more when the line is let go', () => {
    const r = onFoot(newStation(0), true, WORN)
    const { walker, line } = r.scene
    r.go(1)
    line.scrap.all.splice(0, Infinity, crateAt(walker.body.x + 110, walker.body.y - 100))
    line.aim.look(0, 0)
    r.go(0.5, [F])
    expect([line.held?.prey?.is, line.held?.braced]).toEqual(['crate', true])
    r.go(0.05, [F, E])
    r.go(5, [F])
    expect(line.held).not.toBeNull()
    r.go(6)
    expect(r.home()).toBe(0)
    r.go(0.05, [E])
    r.go(6)
    expect(r.home()).toBe(1)
  })
})

/* He got hold of an edge, by whatever keys. */
function hanging(seed: number): OnFoot | null {
  const r = onFoot(newStation(0), true, WORN)
  const { walker, line } = r.scene
  line.scrap.all.length = 0
  const holds = (): boolean => walker.body.mode === 'hold'
  for (let k = 0; k < 50 && !holds(); k++) {
    r.go(0.2 + hash(seed, k), ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].filter((_, i) => hash(seed * 77 + k, i) > 0.7), holds)
  }
  r.go(0.3)
  return holds() ? r : null
}

test('hanging on an edge he can pull at what floats, and keeps his hold', () => {
  let tried = 0
  for (let seed = 1; seed < 60 && tried < 4; seed++) {
    const r = hanging(seed)
    if (r === null) {
      continue
    }
    const { walker, line } = r.scene
    const m = walker.middle
    const crate = crateAt(m.x + (walker.left ? -60 : 60), m.y - 60)
    line.scrap.all.push(crate)
    line.aim.look(0, 1)
    if (line.ringed?.is !== 'scrap') {
      continue
    }
    tried++
    const far = Math.hypot(crate.x - m.x, crate.y - m.y)
    r.go(0.3, [F])
    expect(line.held?.prey).toBe(crate)
    /* One who was just pulling himself up may stand by now. */
    r.go(0.9, [F])
    expect(line.held?.prey).toBe(crate)
    expect(['hold', 'stand']).toContain(walker.body.mode)
    expect(Math.hypot(crate.x - m.x, crate.y - m.y)).toBeLessThan(far - 15)
    r.go(0.1)
    expect(line.held).toBeNull()
    expect(['hold', 'stand']).toContain(walker.body.mode)
  }
  expect(tried).toBeGreaterThan(1)
})

describe('F let go while the hook still flies', () => {
  test('calls it back with a short wind, and throws him nowhere', () => {
    const r = onFoot(newStation(0), true, WORN)
    const { walker, line, line: { shot } } = r.scene
    line.scrap.all.length = 0
    walker.put(20, walker.on.roofAt(20))
    r.go(1)
    line.aim.look(0, 0)
    expect(line.ringed?.is).toBe('mast')
    const { x, y } = walker.body
    let [held, up] = [false, false]
    const sees = (): boolean => {
      held ||= line.held !== null || shot.is === 'bites'
      up ||= walker.body.mode !== 'stand'
      return false
    }
    r.go(0.05, [F], sees)
    expect(shot.is).toBe('flies')
    r.go(WINDS.hit + 0.02, [], sees)
    expect([held, up, shot.ready]).toEqual([false, false, true])
    expect([walker.body.x, walker.body.y]).toEqual([x, y])
  })

  test('nor does it bite when he lets go in the moment it has got there', () => {
    const r = onFoot(newStation(0), true, WORN)
    const { walker, line, line: { shot } } = r.scene
    line.scrap.all.length = 0
    walker.put(20, walker.on.roofAt(20))
    r.go(1)
    line.aim.look(0, 0)
    r.go(2, [F], () => shot.is === 'bites')
    expect(shot.is).toBe('bites')
    r.go(1, [], () => line.held !== null)
    expect(line.held).toBeNull()
  })

  test('a miss that was held out takes the long wind', () => {
    const r = onFoot(newStation(0), true, WORN)
    const { walker, line, line: { shot } } = r.scene
    line.scrap.all.length = 0
    Object.assign(walker.body, { mode: 'air', x: -4000, y: -4000, vx: 0, vy: 0, edge: NaN })
    line.aim.look(0, 0)
    expect(line.ringed).toBeNull()
    r.go(2, [F], () => shot.is === 'winds')
    r.go(WINDS.hit + 0.05)
    expect(shot.ready).toBe(false)
  })
})

describe('what stands beside F is what it does', () => {
  const lastly = (gear: typeof WORN | undefined, x: number): { r: ReturnType<typeof onYard>; tool: () => Tells['gear'] | null } => {
    const r = onYard(0.6, true, gear)
    const { yard, scene } = r
    yard.plates.rim = new Rim(FIRST, yard.seats[0])
    const { middle } = yard.plates.rim
    scene.walker.put(middle.x + x, FIRST.ridge(middle.x + x))
    Object.assign(scene.walker.body, x === 0 ? { x: middle.x, y: middle.y } : {})
    return { r, tool: () => toolOut({ station: scene, yard }) }
  }

  test('the flame at the rim of a plate, his line elsewhere and while it is out', () => {
    const near = lastly(WORN, 0)
    expect(near.tool()).toBe(FLAME)
    expect(near.r.scene.line.ringed).toBeNull()
    const far = lastly(WORN, -300)
    expect(far.tool()?.reel).toBe(far.r.scene.line.shot)
    Object.assign(near.r.scene.line.shot, { is: 'holds' })
    expect(near.tool()?.reel).toBe(near.r.scene.line.shot)
  })

  test('without the line it is the flame at a rim, and nothing elsewhere', () => {
    expect(lastly(undefined, 0).tool()).toBe(FLAME)
    expect(lastly(undefined, -300).tool()).toBeNull()
  })

  test('in the journey the key is idle until he has the line', () => {
    const { r } = outside()
    const { landings } = stayOf(r)
    r.tick()
    expect([landings.idle, landings.place]).toEqual(['f', 'hull'])
    const { gear } = inside(r.journey) as unknown as { gear: Gear }
    gear.wear(LINE, 'belt2')
    r.tick()
    expect(landings.idle).toBeNull()
    expect(landings.gear?.reel).toBeDefined()
  }, SLOW)

  const seen = (place: Place, idle: Key | null): number => {
    const hints = new Hints(new Lore(), { mouse: false }, true)
    for (let k = 0; k < 120; k++) {
      hints.step(1 / 60, { place, idle, gear: { chosen: 'torch' } })
    }
    const s = new Screen()
    s.size(720, 450, false)
    hints.paint(s)
    return s.px32.reduce((n, c) => n + (c === s.px32[s.px32.length - 1] ? 0 : 1), 0)
  }

  test('a key that does nothing there is not in the line of keys, and pressed it shakes itself', () => {
    for (const place of ['hull', 'mast'] as const) {
      expect(LINES[place].some((k) => k.key === 'f')).toBe(true)
      expect(seen(place, 'f')).toBeLessThan(seen(place, null))
    }
    const told: Heard[] = []
    const echo = new Echo({ times: () => 0 }, { px: 0, py: 0, heard: () => told.splice(0), down: () => 0 })
    for (const idle of [null, 'f'] as const) {
      told.push({ code: F, up: false, tap: false })
      echo.step(1 / 60, { place: 'mast', idle } as Tells)
      expect(echo.nay).toBe(idle)
    }
  })
})
