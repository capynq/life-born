import { Screen } from '../src/story/base/screen'
import { layLoose, laySprite, spriteOf } from '../src/story/station/view/sprites'
import { describe, expect, test } from 'bun:test'
import { Gear } from '../src/story/gear/gear'
import { hash } from '../src/story/base/math'
import { WINDS } from '../src/story/line/line.constants'
import { Shot } from '../src/story/line/shot'
import { fast, Swing, type End } from '../src/story/line/swing'
import { HullCues } from '../src/story/station/hullCues'
import { newStation } from '../src/story/station/kept'
import { KINDS, LINE } from '../src/story/station/line/line.constants'
import type { Piece } from '../src/story/station/line/scrap'
import type { Kind } from '../src/story/station/plans/plan'
import { onFoot, type OnFoot } from './helpers/stationRig'

const WORN = { gear: { wears: (piece: string) => piece === 'line', wear: () => true } }
const F = 'KeyF'
const [W, A, S, D, E, SPACE] = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'Space']
const speed = ({ scene: { walker: { body } } }: OnFoot): number => Math.hypot(body.vx, body.vy)
const body = (x: number, y: number, vx: number, vy: number, mass = 1): End => ({ x, y, z: 0, vx, vy, vz: 0, mass })

function run(swing: Swing, seconds: number, reel = 0, dt = 1 / 120): void {
  for (let k = 0; k < seconds / dt; k++) {
    swing.pull(dt, reel, 10)
    for (const end of [swing.far, swing.near]) {
      end.x += end.vx * dt
      end.y += end.vy * dt
    }
    const off = swing.short()
    if (off !== null) {
      swing.far.x += off.a.x
      swing.far.y += off.a.y
      swing.near.x += off.b.x
      swing.near.y += off.b.y
    }
  }
}

/* Beside the mast of the watch post, in the air and going past it, with nothing floating about. */
function flung(vx = 90, vy = 0, off = { x: -70, y: 20 }): OnFoot {
  const r = onFoot(newStation(0), true, WORN)
  const { walker, line } = r.scene
  const m = walker.on.plan.mast
  if (m === null) {
    throw new Error('no mast')
  }
  Object.assign(walker.body, { mode: 'air', x: m.x1 + off.x, y: m.y1 + off.y, vx, vy, edge: NaN })
  line.scrap.all.length = 0
  line.aim.look(0, 0)
  return r
}

describe('a rope between two bodies', () => {
  test('a taut one turns speed into a round, and loses none of it', () => {
    const near = body(80, 0, 0, 100)
    const swing = new Swing(fast(0, 0), near, 80)
    run(swing, 4)
    expect(Math.hypot(near.vx, near.vy)).toBeCloseTo(100, -0.5)
    expect(swing.apart).toBeLessThan(81)
    expect(Math.abs(swing.round)).toBeGreaterThan(94)
  })

  test('drawn in, he goes round faster', () => {
    const near = body(100, 0, 0, 80)
    const swing = new Swing(fast(0, 0), near, 100)
    run(swing, 1, 50)
    expect(swing.long).toBeLessThan(75)
    expect(Math.abs(swing.round)).toBeGreaterThan(80 * 1.25)
  })

  test('a slack one holds nothing', () => {
    const near = body(20, 0, 30, 10)
    run(new Swing(fast(0, 0), near, 100), 0.5)
    expect([near.vx, near.vy]).toEqual([30, 10])
  })

  test('two loose ends share the pull by their weight', () => {
    const [a, b] = [body(0, 0, 0, 0, 2), body(60, 0, 90, 0, 1)]
    run(new Swing(a, b, 60), 0.5)
    expect(2 * a.vx + b.vx).toBeCloseTo(90, 3)
    expect(a.vx).toBeGreaterThan(20)
  })
})

describe('the reel', () => {
  const at = { x: 0, y: 0 }
  const until = (s: Shot, done: () => boolean): number => {
    let t = 0
    while (!done() && t < 5) {
      s.step(1 / 120, at)
      t += 1 / 120
    }
    return t
  }

  test('it is ready again about a second after it held, and later after a miss', () => {
    const hit = new Shot()
    hit.fire(at, { x: 100, y: 0 }, true)
    until(hit, () => hit.is === 'holds')
    hit.loose()
    const missed = new Shot()
    missed.fire(at, { x: 100, y: 0 }, false)
    until(missed, () => missed.is === 'winds')
    const [soon, late] = [until(hit, () => hit.ready), until(missed, () => missed.ready)]
    expect(soon).toBeCloseTo(WINDS.hit, 1)
    expect(late).toBeCloseTo(WINDS.miss, 1)
    expect(late).toBeGreaterThan(soon)
  })

  test('a press too early only clicks', () => {
    const s = new Shot()
    s.fire(at, { x: 60, y: 0 }, false)
    until(s, () => s.is === 'winds')
    expect(s.clicks).toBe(0)
    expect(s.fire(at, { x: 60, y: 0 }, true)).toBe(false)
    expect(s.is).toBe('winds')
    expect(s.clicks).toBeGreaterThan(0)
  })
})

describe('his line at a station', () => {
  test('it lies where he steps out, E takes it, and a save keeps it', () => {
    const gear = new Gear()
    const r = onFoot(newStation(0), true, { gear })
    const cues = new HullCues(r.scene)
    expect(r.scene.line.worn).toBe(false)
    expect(cues.all().some((k) => k.bears === 'reel')).toBe(true)
    r.go(0.1, [F])
    expect(r.scene.line.shot.is).toBe('rests')
    r.go(1.2, [D], () => r.scene.errands.reach === 'line')
    r.go(0.1, [E])
    expect(r.did).toEqual(['take'])
    expect(r.scene.line.worn).toBe(true)
    expect(cues.all().some((k) => k.bears === 'reel')).toBe(false)
    const other = new Gear()
    other.restore(gear.state)
    expect(other.wears('line')).toBe(true)
    r.go(2)
    expect(r.scene.line.shot.ready).toBe(true)
  })

  test('at each station the place he finds it is one he can stand at', () => {
    for (const kind of ['watch', 'relay'] as Kind[]) {
      const r = onFoot({ ...newStation(0), kind }, true, { gear: new Gear() })
      r.go(3, [D], () => r.scene.errands.reach === 'line')
      expect(r.scene.errands.reach).toBe('line')
      expect(r.scene.walker.body.mode).toBe('stand')
    }
  })

  test('what is ringed is what the hook takes, and he goes a full round about the mast', () => {
    const r = flung()
    const ringed = r.scene.line.ringed
    expect(ringed?.is).toBe('mast')
    let [turned, was] = [0, NaN]
    r.go(4, [F, D], () => {
      const { held } = r.scene.line
      if (held !== null) {
        const { far, near } = held.swing
        const a = Math.atan2(near.y - far.y, near.x - far.x)
        turned += Number.isNaN(was) ? 0 : Math.atan2(Math.sin(a - was), Math.cos(a - was))
        was = a
      }
      return false
    })
    expect(r.scene.line.held?.what).toMatchObject({ is: 'mast', x: ringed?.x, y: ringed?.y })
    expect(Math.abs(turned)).toBeGreaterThan(Math.PI * 2)
    expect(r.did).toContain('line')
  })

  test('let go he flies straight on with that speed, and is lost', () => {
    const r = flung()
    r.go(3.2, [F, D])
    const { walker: { body: b } } = r.scene
    const v = speed(r)
    expect(v).toBeGreaterThan(110)
    r.go(0.02)
    const way = Math.atan2(b.vy, b.vx)
    r.go(0.4)
    expect(speed(r)).toBeGreaterThan(v * 0.9)
    expect(Math.abs(Math.atan2(b.vy, b.vx) - way)).toBeLessThan(0.15)
  })

  test('whoever drifts off is saved by a second shot, and nobody else comes for him', () => {
    const r = flung(150, -120, { x: 60, y: -40 })
    r.go(1.2)
    expect(r.scene.line.ringed).not.toBeNull()
    r.go(4, [F, W])
    expect(r.scene.fetcher.has).toBe(false)
    const { mast } = r.scene.plan
    expect(Math.hypot(r.scene.walker.body.x - (mast?.x1 ?? 0), r.scene.walker.body.y - (mast?.y1 ?? 0))).toBeLessThan(110)
  })

  test('without a second shot the drone still comes', () => {
    const r = flung(150, -120, { x: 60, y: -40 })
    r.go(25, [], () => r.scene.fetcher.has)
    expect(r.scene.fetcher.has).toBe(true)
    r.go(25, [], () => r.scene.walker.body.mode === 'stand')
    expect(r.scene.walker.body.mode).toBe('stand')
  })

  test.each([[20, 0, -70, 20], [150, -120, 60, -40], [-60, -90, 40, -70], [0, 40, 10, -90], [90, 0, 80, 60]])('he can draw himself up to the mast and take hold of it (%d %d from %d %d)', (vx, vy, x, y) => {
    const r = flung(vx, vy, { x, y })
    r.go(0.2)
    r.go(0.5, [F])
    r.go(9, [F, W], () => r.scene.walker.body.mode === 'mast')
    expect(r.scene.walker.body.mode).toBe('mast')
    r.go(1)
    expect(r.scene.walker.body.mode).toBe('mast')
    expect(r.scene.walker.on.byMast(r.scene.walker.middle.x, r.scene.walker.middle.y)).toBe(true)
  })

  test('a crate comes to him who stands, and thrown it goes on', () => {
    const r = onFoot(newStation(0), true, WORN)
    r.scene.walker.put(20, -58)
    const crate: Piece = { is: 'crate', ...KINDS.crate, x: 90, y: -120, z: 0, vx: 0, vy: 0, vz: 0, turn: 0, spin: 0, home: { x: 90, y: -120 }, broken: false, open: 0, owed: 0 }
    r.scene.line.scrap.all.splice(0, Infinity, crate)
    r.go(0.3)
    r.scene.walker.left = false
    r.scene.line.aim.look(0, 0)
    expect(r.scene.line.ringed).toMatchObject({ is: 'scrap' })
    const far = Math.hypot(crate.x - 20, crate.y + 66)
    r.go(0.4, [F])
    r.go(0.9, [F, W])
    expect(r.scene.walker.body.mode).toBe('stand')
    expect(Math.hypot(crate.x - 20, crate.y + 66)).toBeLessThan(far - 30)
    r.go(0.42, [F, A])
    r.go(0.1)
    expect(r.scene.line.held).toBeNull()
    expect(Math.hypot(crate.vx, crate.vy)).toBeGreaterThan(90)
  })

  const loose = (is: Piece['is'], x: number, y: number, vx = 0): Piece => ({ is, ...KINDS[is], x, y, z: 0, vx, vy: 0, vz: 0, turn: 0, spin: 0, home: { x, y }, broken: false, open: 0, owed: 0 })

  test('he leans against what he swings, and too much of it tears his boots off the hull', () => {
    const r = onFoot(newStation(0), true, WORN)
    const { walker, line } = r.scene
    walker.put(20, -58)
    line.scrap.all.splice(0, Infinity, loose('crate', 90, -120))
    r.go(0.3)
    walker.left = false
    line.aim.look(0, 0)
    r.go(0.4, [F])
    r.go(0.9, [F, W])
    expect(line.held?.braced).toBe(true)
    let leans = 0
    r.go(1.2, [F, A], () => {
      leans = Math.max(leans, Math.abs(walker.leans))
      return line.held?.braced === false
    })
    expect(leans).toBeGreaterThan(0.05)
    expect([line.held?.braced, walker.body.mode, walker.leans]).toEqual([false, 'air', 0])
    r.go(0.1)
    expect([line.held, walker.leans]).toEqual([null, 0])
  })

  test('what is thrown knocks another one on, with sparks', () => {
    const r = onFoot(newStation(0), true, WORN)
    const { line } = r.scene
    const [crate, drum] = [loose('crate', 0, -150, 90), loose('drum', 60, -150)]
    line.scrap.all.splice(0, Infinity, crate, drum)
    let sparks = 0
    r.go(1, [], () => {
      sparks = Math.max(sparks, line.bits.all.length)
      return false
    })
    expect(drum.vx).toBeGreaterThan(60)
    expect(crate.vx).toBeLessThan(45)
    expect(sparks).toBeGreaterThan(8)
  })
})

test('what floats is laid quickly just as any small picture is, also at the edge', () => {
  const laid = (paint: (s: Screen) => void): Uint32Array => {
    const s = new Screen()
    s.size(60, 50, false)
    paint(s)
    return s.px32.slice()
  }
  for (const [is, turn, x, y] of [['crate', 0.4, 30, 25], ['girder', 2, 3, 47], ['panel', 5, 58, 1]] as const) {
    expect(laid((s) => layLoose(s, is, turn, x, y))).toEqual(laid((s) => laySprite(s, spriteOf(is, turn, true), x, y)))
  }
})

describe('whatever he presses', () => {
  const KEYS = [W, A, S, D, SPACE, F, F, F]

  test.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('he is never in a wall, never too fast, and always comes back (%d)', (seed) => {
    const kept = { ...newStation(0), kind: (seed % 3 === 0 ? 'relay' : 'watch') as Kind }
    const r = onFoot(kept, true, WORN)
    const { walker, walker: { body: b, on }, line } = r.scene
    let free = true
    for (let k = 0; k < 70; k++) {
      const down = KEYS.filter((_, n) => hash(seed * 1000 + k, n) > 0.62)
      r.go(0.15 + hash(seed, k) * 0.8, [...new Set(down)], () => {
        free &&= on.free(b.x, b.y) || walker.bound || r.scene.fetcher.has
        return false
      })
      expect(Number.isFinite(b.x + b.y + b.vx + b.vy)).toBe(true)
      expect(speed(r)).toBeLessThan(LINE.most * 1.6)
      expect(line.shot.full).toBeGreaterThanOrEqual(0)
    }
    expect(free).toBe(true)
    r.go(60, [], () => b.mode === 'stand' || b.mode === 'mast')
    expect(['stand', 'mast']).toContain(b.mode)
  })
})
