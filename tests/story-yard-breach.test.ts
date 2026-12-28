import { afterEach, describe, expect, test } from 'bun:test'
import { HullCues } from '../src/story/station/hullCues'
import { Breach } from '../src/story/station/breach/breach'
import { SHOWS, byFlame, type Job } from '../src/story/station/loads/jobs'
import { Screen } from '../src/story/base/screen'
import { paintRock } from '../src/story/station/breach/paintAir'
import { BALL } from '../src/story/station/ball/ball.constants'
import { AIR, DOOR, HOLE, PLIGHT, RAILS, ROCK, SEAM, WHEN } from '../src/story/station/breach/breach.constants'
import { dueOn } from '../src/story/station/breach/when'
import { roomAt } from '../src/story/station/within/folk/dwellers'
import { copyHome, newHome, type HomeKept } from '../src/story/station/within/deeds/kept'
import { onYard, type OnYard } from './helpers/yardRig'

afterEach(() => (Breach.soon = false))

const WORN = { gear: { wears: (piece: string) => piece === 'line', wear: () => true } } as never

const inside = (x: number, calm = false): OnYard => {
  const r = onYard(0.4, calm, WORN)
  r.go(18, ['KeyD'], () => r.scene.walker.body.x > 110)
  r.scene.walker.put(x, 44)
  r.go(3, [], () => r.yard.home.lives)
  expect(r.yard.home.lives).toBe(true)
  return r
}

const struck = (x: number, calm = false): OnYard => {
  const r = inside(x, calm)
  Breach.soon = true
  r.go(3, [], () => r.yard.home.breach.phase === 'blows')
  expect(r.yard.home.breach.phase).toBe('blows')
  return r
}

const many = (r: OnYard): number => r.yard.home.folk.all.length

/* Every one of them is somewhere they can breathe. */
const safe = (r: OnYard): boolean => r.yard.home.folk.all.every((q) => roomAt(q.x) !== 'living' && Number.isFinite(q.x + q.y))

describe('the bad night', () => {
  test('it comes once in a yard at the most, always the same, and not in the first two minutes of the first visit', () => {
    let yards = 0
    for (let civ = 0; civ < 400; civ++) {
      for (let visit = 1; visit < 12; visit++) {
        const at = dueOn(civ, visit)
        expect(dueOn(civ, visit)).toBe(at)
        if (visit === 1 && at !== null) {
          expect(at).toBeGreaterThanOrEqual(120)
        }
      }
      yards += Number(Array.from({ length: 11 }, (_, k) => dueOn(civ, k + 1)).some((at) => at !== null))
    }
    expect(yards / 400).toBeGreaterThan(WHEN.yards - 0.1)
    expect(yards / 400).toBeLessThan(WHEN.yards + 0.1)
    const r = struck(100)
    r.yard.home.breach.away()
    Breach.soon = true
    r.go(8)
    expect(r.yard.home.breach.t).toBeGreaterThan(8)
    expect(r.yard.home.breach.phase).toBe('still')
  })

  test('nothing else presses him when it comes', () => {
    const { breach } = inside(100).yard.home
    Breach.soon = true
    for (let k = 0; k < 600; k++) {
      breach.step(1 / 60, { x: 100, y: 37 }, false)
    }
    expect(breach.phase).toBe('none')
  })

  test('he walks against it to the hole from either end, and closes it with F', () => {
    for (const [from, key] of [[60, 'KeyD'], [165, 'KeyA']] as const) {
      const r = struck(from)
      const { breach } = r.yard.home
      r.go(6, [key], () => breach.near(r.scene.walker.middle))
      expect(breach.near(r.scene.walker.middle)).toBe(true)
      r.go(SEAM.bareS + 2.5, ['KeyF'], () => breach.phase === 'shut')
      expect(breach.phase).toBe('shut')
      r.go(16)
      expect(breach.lit(HOLE.x)).toBe(1)
      expect(breach.lit(20)).toBe(1)
      expect(breach.bars).toBe(false)
      expect(r.yard.home.folk.all).toHaveLength(many(r))
    }
  })

  test('E slaps the table top over it: less air goes, and the flame takes less time', () => {
    const r = struck(140)
    const { breach } = r.yard.home
    r.go(2.2)
    const { leak } = breach
    r.go(1 / 120, ['KeyE'])
    r.go(2)
    expect(breach.plate).toBe(1)
    expect(breach.leak).toBeLessThan(leak * 0.6)
    r.go(SEAM.plateS + 0.3, ['KeyF'])
    expect(breach.phase).toBe('shut')
  })

  test('the pull never holds him: he can walk away from it to both sides, and out by the lock', () => {
    const r = struck(HOLE.x)
    r.go(2)
    r.go(9, ['KeyA'], () => r.scene.walker.body.x < 60)
    expect(r.scene.walker.body.x).toBeLessThan(60)
    r.go(22, ['KeyA'], () => !r.scene.walker.inside)
    expect(r.scene.walker.inside).toBe(false)
    const other = struck(HOLE.x)
    other.go(8)
    other.go(8, ['KeyD'], () => other.scene.walker.body.x > 200)
    expect(other.scene.walker.body.x).toBeGreaterThan(200)
    expect(other.yard.home.breach.door).toBe(1)
    other.go(8, ['KeyA'], () => other.scene.walker.body.x < 160)
    expect(other.scene.walker.body.x).toBeLessThan(160)
  })

  test('at the door he is not held fast either', () => {
    const r = struck(150)
    r.go(7, ['KeyD'])
    r.scene.walker.put(174.9, 44)
    r.go(2)
    expect(r.scene.walker.body.x).toBeLessThan(174)
  })

  test('with nothing done nobody is lost: they flee, the door shuts, the room stays dark until he mends it', () => {
    const r = struck(80)
    const { breach, folk } = r.yard.home
    const all = many(r)
    r.go(DOOR.waitS + 1)
    expect(folk.all.filter((q) => roomAt(q.x) === 'living').length).toBeLessThanOrEqual(1)
    r.go(AIR.lastsS * 3 + PLIGHT.holdsS, [], () => breach.phase === 'still')
    expect(breach.phase).toBe('still')
    r.go(6)
    expect(folk.all).toHaveLength(all)
    expect(safe(r)).toBe(true)
    expect(breach.lit(HOLE.x)).toBe(0)
    expect(r.yard.home.deeds.kept.breach?.shut).toBe(false)
    r.scene.walker.put(HOLE.x, 44)
    r.go(SEAM.bareS + 0.5, ['KeyF'])
    expect(breach.phase).toBe('shut')
    r.go(12)
    expect(breach.lit(HOLE.x)).toBe(1)
  })

  test('the one who holds on is let in by his hand, and she thanks him in the end', () => {
    const r = struck(150)
    const { breach, folk } = r.yard.home
    r.go(12, [], () => breach.plight.hangs)
    expect(breach.plight.hangs).toBe(true)
    r.go(3)
    r.scene.walker.put(170, 44)
    r.go(1 / 120)
    expect(r.yard.near(r.scene.walker.middle)?.job).toBe('haul')
    r.go(1 / 120, ['KeyE'])
    r.go(5)
    expect(safe(r)).toBe(true)
    r.scene.walker.put(HOLE.x, 44)
    r.go(SEAM.bareS + 0.5, ['KeyF'])
    let hearts = 0
    r.go(PLIGHT.seeksS, [], () => {
      hearts = Math.max(hearts, ...folk.all.map((q) => q.hearts))
      return hearts > 0
    })
    expect(hearts).toBeGreaterThan(0)
  })

  test('his hook bites a rail while it blows, and he hangs there', () => {
    const r = struck(60)
    r.go(3)
    const { x, y } = RAILS[0]
    r.scene.walker.put(70, 44)
    r.hand(x, y)
    r.go(0.1)
    expect(r.scene.line.aim.now?.is).toBe('rail')
    r.go(2, ['KeyF', 'KeyW'])
    expect(r.scene.line.held).not.toBeNull()
    expect(r.scene.walker.body.mode).toBe('air')
    r.go(1, [])
    expect(r.scene.walker.body.mode).toBe('air')
    r.go(1 / 60, ['KeyF'])
    r.go(3)
    expect(r.scene.line.held).toBeNull()
    expect(r.scene.walker.body.mode).toBe('stand')
  })

  test('left in the middle and kept, it is found again as he left it, and the patch stays for good', () => {
    const r = struck(HOLE.x)
    r.go(2)
    r.go(SEAM.bareS * 0.5, ['KeyF'])
    r.go(1 / 60)
    const kept: HomeKept = copyHome(JSON.parse(JSON.stringify(r.yard.home.deeds.kept)))
    expect(kept.breach?.seam).toBeGreaterThan(0.3)
    expect(kept.breach?.shut).toBe(false)
    const again = onYard(0.4)
    Object.assign(again.yard.home.deeds.kept, kept)
    const { folk } = again.yard.home
    const back = new Breach(again.yard.home.deeds.kept, folk, { civ: 3, calm: false, saves: () => undefined })
    expect(back.phase).toBe('still')
    expect(back.seam).toBeCloseTo(kept.breach?.seam ?? 0, 5)
    const m = { x: HOLE.x, y: 37 }
    for (let k = 0; k < 60 * SEAM.bareS; k++) {
      back.welds(1 / 60, true, m)
      back.step(1 / 60, m, true)
    }
    expect(back.phase).toBe('shut')
    const later = new Breach(copyHome(again.yard.home.deeds.kept), folk, { civ: 3, calm: false, saves: () => undefined })
    expect(later.phase).toBe('shut')
    expect(later.old).toBe(true)
    expect(copyHome(newHome()).breach).toBeUndefined()
  })

  test('its key stands at the hole, and from farther off the way there does, before all else', () => {
    const r = struck(HOLE.x)
    r.go(2.2)
    r.yard.home.breach.slaps()
    r.go(1)
    r.scene.walker.put(HOLE.x, 44)
    r.go(1 / 60)
    const near = new HullCues(r.scene).all().find((k) => k.act === 'weld')
    expect(near?.far === true).toBe(false)
    expect(near?.need).toBe('now')
    r.scene.walker.put(50, 44)
    r.go(1 / 60)
    const far = new HullCues(r.scene).all().find((k) => k.act === 'weld')
    expect(far?.far).toBe(true)
    expect(far?.need).toBe('now')
  })

  /* The first cue whose key does something right here; those that only move him are for elsewhere. */
  const MOVES = new Set(['line', 'spring', 'over'])
  const drawn = (r: OnYard) => new HullCues(r.scene).all().find((k) => !MOVES.has(k.act) && k.far !== true)

  test('the drawn key is the one that does something, all over the room, however far he is with it', () => {
    const states: Record<string, (r: OnYard) => void> = {
      bare: () => undefined,
      hangs: (r) => { r.go(12, [], () => r.yard.home.breach.plight.hangs) },
      top: (r) => { r.yard.home.breach.slaps(); r.go(1) },
      begun: (r) => { r.yard.home.breach.seam = 0.3 },
      still: (r) => { r.yard.home.breach.air = 0; r.go(1) },
      stillTop: (r) => { r.yard.home.breach.slaps(); r.go(1); r.yard.home.breach.air = 0; r.go(1) }
    }
    const seen = new Set<string>()
    for (const [name, set] of Object.entries(states)) {
      for (const holds of [false, true]) {
        const r = struck(100)
        r.go(2.5)
        set(r)
        const { home, home: { breach, deeds: { ball } } } = r.yard
        for (let x = 24; x <= 176; x += 2) {
          r.scene.walker.put(x, 44)
          ball.lost = 0
          ball.his = holds
          if (!holds) {
            Object.assign(ball, { x: x + 6, y: 39, vx: 0, vy: 0 })
          }
          const cue = drawn(r)
          const { reach } = r.scene.errands
          const at = `${name} ${holds} ${x} ${reach} ${cue?.act}`
          if (reach === 'slab' || reach === 'haul') {
            expect(`${at} ${cue?.act}`).toBe(`${at} ${SHOWS[reach]}`)
          } else if (breach.near(r.scene.walker.middle)) {
            expect(`${at} ${cue?.act} ${reach === 'ball'}`).toBe(`${at} weld false`)
            expect(breach.ready).toBe(true)
          } else if (cue?.act === 'weld') {
            expect(at).toBe(`${at} but nothing burns there`)
          } else if (cue !== undefined && cue.act !== 'fling') {
            expect(`${at} ${cue.act}`).toBe(`${at} ${reach === null ? 'nothing' : SHOWS[reach as Job]}`)
          }
          expect(cue === undefined || cue.act !== 'fling' || home.holds).toBe(true)
          seen.add(`${name} ${cue?.act}`)
        }
      }
    }
    for (const k of ['bare set', 'hangs give', 'top weld', 'begun weld', 'still set', 'stillTop weld']) {
      expect([...seen]).toContain(k)
    }
    expect(byFlame('slab')).toBe(false)
  })

  test('with the ball in hand by the hole a press lets it go, out through it; with the top on, the same press welds', () => {
    for (const by of ['key', 'button'] as const) {
      const press = (r: OnYard, s: number): void => {
        r.hand(HOLE.x, HOLE.y, false)
        r.go(0.1)
        r.hand(HOLE.x, HOLE.y, by === 'button')
        r.go(s, by === 'key' ? ['KeyF'] : [])
        r.hand(HOLE.x, HOLE.y, false)
        r.go(1 / 60)
      }
      const r = struck(HOLE.x)
      r.go(3)
      r.scene.walker.put(HOLE.x, 44)
      const { breach, deeds: { ball } } = r.yard.home
      ball.lost = 0
      ball.take()
      r.go(0.2)
      press(r, 0.6)
      expect(ball.his).toBe(false)
      expect(breach.seam).toBe(0)
      r.go(3, [], () => ball.lost > 0)
      expect(ball.lost).toBeGreaterThan(0)
      press(r, 0.4)
      expect(breach.seam).toBeGreaterThan(0)
      ball.lost = 0
      ball.take()
      breach.slaps()
      r.go(1)
      const { seam } = breach
      press(r, 0.6)
      expect(breach.seam).toBeGreaterThan(seam + 0.1)
      expect(ball.his).toBe(false)
      r.go(BALL.anew.afterS + 2)
      expect(ball.lost).toBe(0)
    }
  })

  test('E twice by the hole puts the top on it, and never takes the ball the wind has brought', () => {
    const r = struck(HOLE.x)
    r.go(3)
    const { breach, deeds: { ball } } = r.yard.home
    ball.lost = 0
    Object.assign(ball, { x: 130, y: 38, vx: 0, vy: 0 })
    for (let k = 0; k < 4; k++) {
      r.scene.walker.put(HOLE.x, 44)
      r.go(0.4)
      r.go(1 / 120, ['KeyE'])
      expect(ball.his).toBe(false)
    }
    expect(breach.plate).toBe(1)
  })

  test('she who was led out is one of them again, while it still blows', () => {
    const r = struck(150)
    const { breach: { plight } } = r.yard.home
    r.go(12, [], () => plight.hangs)
    const { one } = plight
    plight.helped()
    r.go(5, [], () => plight.does === 'out')
    expect(plight.does).toBe('out')
    expect(one?.led).not.toBe((plight as unknown as { leads: unknown }).leads as never)
    expect(one?.haste).toBe(1)
    const at = { x: one?.x, y: one?.y }
    r.go(12)
    expect(Math.hypot((one?.x ?? 0) - (at.x ?? 0), (one?.y ?? 0) - (at.y ?? 0))).toBeGreaterThan(8)
  })

  test('not before he has been in there for a while, each time he comes out of the lock', () => {
    const { breach } = inside(100).yard.home
    const goes = (s: number, x: number | null): void => {
      for (let k = 0; k < s * 30 && breach.phase === 'none'; k++) {
        breach.step(1 / 30, x === null ? null : { x, y: 37 }, true)
      }
    }
    goes(1, 100)
    Object.assign(breach, { due: 45 })
    goes(30, 100)
    goes(20, -30)
    goes(WHEN.stays - 1, 100)
    goes(3, null)
    goes(WHEN.stays - 1, 100)
    expect(breach.phase).toBe('none')
    goes(2, 100)
    expect(breach.phase).toBe('blows')
    for (const { least } of [WHEN.first, WHEN.second, WHEN.later]) {
      expect(least).toBeGreaterThan(WHEN.stays)
    }
  })

  test('found again as it was given up, the stone lies there cold and nothing is drawn nowhere', () => {
    const r = struck(100)
    r.go(1)
    const { folk, deeds: { kept } } = r.yard.home
    const back = new Breach(copyHome(kept), folk, { civ: 3, calm: false, saves: () => undefined })
    expect(back.phase).toBe('still')
    expect(Number.isFinite(back.t)).toBe(true)
    expect(back.t).toBeGreaterThan(ROCK.cools)
    const s = new Screen()
    s.size(300, 200, false)
    const spots: number[] = []
    const ink = s.ink.bind(s)
    s.ink = (x, y, ...of) => {
      spots.push(x, y)
      ink(x, y, ...of)
    }
    paintRock(s, 20, 80, back, false)
    expect(spots.length).toBeGreaterThan(0)
    expect(spots.every(Number.isFinite)).toBe(true)
  })

  test('for calm eyes the rock comes without a flash', () => {
    const r = struck(100, true)
    const s = new Screen()
    s.size(300, 200, false)
    let flashes = 0
    s.stroke = () => void flashes++
    s.glow = (_x, _y, r2) => void (flashes += Number(r2 > 20))
    paintRock(s, 20, 80, Object.assign(r.yard.home.breach, { t: 0.05 }), true)
    expect(flashes).toBe(0)
  })

  test('for calm eyes nothing shakes and no red light turns', () => {
    const r = struck(100, true)
    const { breach } = r.yard.home
    r.go(1, [], () => {
      expect(Math.hypot(breach.jog.x, breach.jog.y)).toBe(0)
      return false
    })
  })
})
