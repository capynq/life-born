import { describe, expect, spyOn, test } from 'bun:test'
import type { Cue } from '../src/story/hints/cue'
import { Hints } from '../src/story/hints/hints'
import { ROAD } from '../src/story/hints/road/road.constants'
import { Lore } from '../src/story/lore/lore'
import { HullCues } from '../src/story/station/hullCues'
import { SHOWS, type Job } from '../src/story/station/loads/jobs'
import { Deeds } from '../src/story/station/within/deeds/deeds'
import { GARDEN, LEAK, REACH, SWITCHES, VISTA } from '../src/story/station/within/deeds/deeds.constants'
import { newHome } from '../src/story/station/within/deeds/kept'
import { Dwellers } from '../src/story/station/within/folk/dwellers'
import { PLACES } from '../src/story/station/within/places.constants'
import { dyesOf } from '../src/story/station/look/yard/inks'
import { onBroken, wrong } from './helpers/brokenRig'
import { peopleOf } from './helpers/shipRig'
import type { OnFoot } from './helpers/stationRig'
import { onYard, type OnYard } from './helpers/yardRig'

const STEP = 1 / 60

const inside = (x: number, calm = false, more: Parameters<typeof onYard>[2] = {}): OnYard => {
  const r = onYard(0.4, calm, more)
  r.go(18, ['KeyD'], () => r.scene.walker.body.x > 110)
  r.scene.walker.put(x, 44)
  r.go(3, [], () => r.yard.home.lives)
  expect(r.yard.home.lives).toBe(true)
  return r
}

/* What the key that stands there now says, for the hand or for the flame. */
const shown = (r: OnYard, flame = false): Cue | undefined => new HullCues(r.scene).all().find((k) => k.stays === true && k.far !== true && (k.act === 'weld') === flame)

/* The one key that is drawn, once he has stood there for `s` seconds: with all of it `learned`, or nothing yet. */
function drawn(r: OnYard | OnFoot, learned: boolean, s = 5): Cue | null {
  const lore = new Lore()
  if (learned) {
    ROAD.forEach(({ act }) => Array.from({ length: 12 }, () => lore.did(act)))
  }
  const hints = new Hints(lore, { mouse: false })
  const cues = new HullCues(r.scene)
  for (let t = 0; t < s; t += STEP) {
    hints.step(STEP, { place: 'hull', cues: () => cues.all(), talk: { busy: false, wants: false, stands: r.scene.walker.middle, tipped: () => undefined } })
  }
  return hints.cue
}

/* He presses E for one frame; what it came to, by what is another afterwards. */
function pressed(r: OnYard): Job | null {
  const { deeds, folk } = r.yard.home
  const { kept, ball } = deeds
  Object.assign(deeds, { pours: 0, turns: 1 })
  folk.all.forEach((q) => (q.shows = 0))
  const was = { out: kept.out.length, grown: kept.grown, world: kept.world, gave: kept.gave, fruit: deeds.fruit }
  const { middle } = r.scene.walker
  const push = spyOn(ball, 'push')
  r.go(1 / 120, ['KeyE'])
  const pushed = push.mock.calls.some(([by]) => Math.hypot(by.x - middle.x, by.y - middle.y) < 1)
  push.mockRestore()
  return kept.out.length !== was.out ? 'lamp' : kept.gave !== was.gave ? 'give' : deeds.fruit && !was.fruit ? 'pick' : kept.grown !== was.grown ? 'water' : kept.world !== was.world ? 'wheel' : folk.all.some((q) => q.shows > 0) ? 'greet' : pushed ? 'ball' : null
}

describe('the key that is shown is the deed that is done', () => {
  test('past every thing and everyone in each room, both ways', () => {
    const did = new Set<Job>()
    for (const left of [false, true]) {
      const r = inside(56)
      const { yard, scene: { walker } } = r
      yard.home.deeds.kept.whole = true
      for (let k = 56; k < 410; k += 2) {
        const x = left ? 466 - k : k
        walker.put(x, 44)
        walker.left = left
        r.go(1 / 120)
        const [cue, at] = [shown(r), yard.near(walker.middle)]
        const over = at === null ? null : r.scene.onPicture(at.x, at.y)
        expect([x, cue?.act, cue?.x]).toEqual([x, at === null ? undefined : SHOWS[at.job], over?.x])
        /* The ball floats on: at the very rim of his reach it may be gone by then. */
        if (at?.job === 'ball' && Math.hypot(at.x - x, at.y - walker.middle.y) > REACH.ball - 2) {
          continue
        }
        const deed = pressed(r)
        expect([x, deed]).toEqual([x, at?.job ?? null])
        if (deed !== null) {
          did.add(deed)
        }
      }
    }
    expect([...did]).toEqual(expect.arrayContaining(['greet', 'lamp', 'water', 'pick', 'give', 'wheel']))
  })

  test('everyone who is awake on the floor can be greeted, or something nearer is what answers', () => {
    const r = inside(100)
    const { yard, scene: { walker } } = r
    for (const q of yard.home.folk.all.filter((k) => k.awake && k.y === 44)) {
      walker.put(q.x + q.aside - 4, 44)
      walker.left = false
      q.shows = 0
      const at = yard.near(walker.middle)
      if (at?.job === 'greet' && Math.abs(at.x - q.x - q.aside) < 0.01) {
        yard.does('greet', walker)
        expect(q.shows).toBeGreaterThan(0)
      } else {
        expect(Math.abs(at!.x - walker.middle.x)).toBeLessThan(9)
      }
    }
  })
})

describe('his hand and his flame', () => {
  test.each([true, false])('all along the pipe the one key that is drawn is what E does, and F where E does nothing; learned: %p', (learned) => {
    const r = inside(281)
    const { yard, scene: { walker, errands } } = r
    const [q, ...others] = yard.home.folk.all.filter((k) => k.awake)
    const seen = new Set<string>()
    spyOn(yard.home.folk, 'step').mockReturnValue(undefined)
    spyOn(yard.home.deeds.ball, 'step').mockReturnValue(undefined)
    for (const near of [true, false]) {
      others.forEach((k) => Object.assign(k, { x: 400, there: true, t: 0 }))
      Object.assign(q, { x: near ? LEAK.x - 4 : 400, y: 44, there: true, t: 0 })
      for (let x = 250; x < 289; x++) {
        for (const left of [false, true]) {
          walker.put(x, 44)
          walker.left = left
          const hand = errands.reach
          const cue = drawn(r, learned, 4)
          expect([x, left, cue?.act]).toEqual([x, left, hand === null ? SHOWS.leak : SHOWS[hand as Job]])
          seen.add(hand ?? 'none')
          if (hand === null) {
            const { flames } = errands
            walker.nay = 0
            r.go(1 / 120, ['KeyE'])
            expect([x, errands.flames, walker.nay > 0, walker.left]).toEqual([x, flames + 1, true, left])
            r.go(1 / 120)
          }
        }
      }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['greet', 'wheel', 'none']))
  })

  test('E before the leak alone leaves it as it is, and the key of the flame hops', () => {
    const r = inside(LEAK.x + 8)
    const { yard, scene: { walker, errands } } = r
    yard.home.folk.all.forEach((q) => Object.assign(q, { x: 400, there: true, t: 0 }))
    walker.left = false
    expect(yard.near(walker.middle)).toBeNull()
    const cues = new HullCues(r.scene)
    const weld = (): number => cues.all().find((k) => k.act === 'weld')!.y
    const stood = weld()
    r.go(1 / 120, ['KeyE'])
    expect(errands.flames).toBe(1)
    expect(yard.home.deeds.kept.whole).toBe(false)
    const ys: number[] = []
    r.go(1.2, [], () => void ys.push(weld()) as unknown as boolean)
    expect(Math.min(...ys)).toBeLessThan(stood - 4)
    expect(ys.at(-1)).toBe(stood)
  })

  test.each([true, false])('before a torn cable E shakes his head, and the key of the flame stands by it; learned: %p', (learned) => {
    const { f, faults } = onBroken('relay', (b) => b.faults[0].is === 'cable')
    const { walker, errands } = f.scene
    const { at } = wrong(faults, 'cable')
    /* While something lies there for his hand, its key goes first. */
    walker.put(at.x - 16, walker.on.floorUnder(at.x - 16, at.y, 90)!)
    f.go(0.2)
    expect([faults.torn(walker)?.is, errands.reach]).toEqual(['cable', 'fuel'])
    expect(drawn(f, false)?.act).toBe('take')
    walker.put(at.x + 8, walker.on.floorUnder(at.x + 8, at.y, 90)!)
    f.go(0.2)
    expect([faults.torn(walker)?.is, errands.reach, walker.body.mode]).toEqual(['cable', null, 'stand'])
    f.go(1 / 120, ['KeyE'])
    expect([errands.flames, walker.nay > 0]).toEqual([1, true])
    const cue = drawn(f, learned)
    expect([cue?.act, cue?.far]).toEqual(['weld', false])
  })

  test('its key stands there however often he did it', () => {
    const r = inside(GARDEN.x - 6)
    for (const [x, act] of [[GARDEN.x - 6, 'scoop'], [SWITCHES[0].x, 'take'], [PLACES.wheel.x, 'take']] as const) {
      r.yard.home.folk.all.forEach((q) => Object.assign(q, { x: 400, there: true, t: 0 }))
      r.scene.walker.put(x, 44)
      for (let k = 0; k < 3; k++) {
        expect(shown(r)).toMatchObject({ act, stays: true, far: false })
        r.go(1 / 120, ['KeyE'])
        r.go(0.1)
      }
    }
  })

  test('a greeting is no gift', () => {
    const r = inside(200)
    const q = r.yard.home.folk.all.find((k) => k.awake)!
    r.scene.errands.does('greet', { x: q.x + q.aside, y: q.y - 10 })
    expect(r.did).not.toContain('give')
  })
})

describe('asked for again while it still goes on', () => {
  const deeds = (): Deeds => new Deeds(newHome(), new Dwellers(dyesOf(peopleOf(3).dye), 5), () => undefined)

  test.each([['wheel', PLACES.wheel.x, VISTA.turnS, 'world'], ['water', GARDEN.x, GARDEN.pourS, 'grown']] as const)('%s: once more as soon as that is over, if he is still there', (job, x, s, what) => {
    for (const stays of [true, false]) {
      const d = deeds()
      const him = { x, y: 36 }
      const at = d.near(him, { only: job })!
      const was = d.kept[what]
      expect(d.does(at, him)).toBe(true)
      expect(d.does(at, him)).toBe(false)
      for (let t = 0; t < s + 0.1; t += STEP) {
        d.step(STEP, stays ? him : { x: 90, y: 36 })
      }
      expect(d.kept[what]).toBe(was + (stays ? 2 : 1))
    }
  })

  test('not where his hand would do something else by then, though it is still in reach, nor once he has done something else', () => {
    const r = inside(PLACES.wheel.x)
    const { yard: { home: { deeds, folk } }, scene: { walker } } = r
    const [q, ...others] = folk.all.filter((k) => k.awake)
    const still = (x: number): void => {
      others.forEach((k) => Object.assign(k, { x: 60, there: true, t: 0 }))
      Object.assign(q, { x, y: 44, there: true, t: 0 })
    }
    for (const walks of [true, false]) {
      still(walks ? PLACES.wheel.x + 15 : 60)
      walker.put(PLACES.wheel.x, 44)
      walker.left = walks
      const was = deeds.kept.world
      r.go(1 / 120, ['KeyE'])
      r.go(1 / 120, ['KeyE'])
      expect(deeds.kept.world).toBe(was + 1)
      if (walks) {
        walker.put(PLACES.wheel.x + 13, 44)
        walker.left = false
        expect(r.yard.near(walker.middle)?.job).toBe('greet')
        expect(r.yard.near(walker.middle, undefined, 'wheel')).not.toBeNull()
      } else {
        deeds.lamp('bridge')
        deeds.does(deeds.near({ x: SWITCHES[1].x, y: 36 }, { only: 'lamp' })!, { x: SWITCHES[1].x, y: 36 })
      }
      r.go(VISTA.turnS + 0.3, [], () => (still(walks ? PLACES.wheel.x + 15 : 60), false))
      expect(deeds.kept.world).toBe(was + 1)
    }
  })
})

describe('how he goes about in the rooms', () => {
  test('sent out of the well, he comes down and is on his way, and does not go from wall to wall', () => {
    const r = inside(208)
    const { scene: { walker }, yard } = r
    r.go(8, ['KeyW'])
    r.go(0.4, ['KeyA'])
    const { dock } = yard.plan
    r.scene.errands.step({ side: 0, up: 0, spring: false, loosed: false, drawn: null }, { x: dock.x, y: dock.y })
    expect(walker.bound).toBe(true)
    r.go(30, [], () => walker.body.mode === 'stand' && walker.body.x < 180)
    expect([walker.body.mode, walker.body.x < 180]).toEqual(['stand', true])
  })

  test('a flame on the leak does not stop him in the air', () => {
    const r = inside(LEAK.x)
    const { scene: { walker: { body } }, yard } = r
    r.go(0.25, ['Space'])
    expect(body.mode).toBe('air')
    r.go(0.1, ['KeyF'])
    expect(yard.home.deeds.burns).toBe(true)
    const { y } = body
    r.go(0.1, ['KeyF'])
    expect(Math.abs(body.y - y)).toBeGreaterThan(0.5)
    r.go(8, ['KeyF'], () => body.mode === 'stand')
    expect(body.mode).toBe('stand')
  })

  test('for calm eyes the rooms come and go in their place, by and by', () => {
    const r = onYard(0.4, true)
    const { home } = r.yard
    const seen: number[] = []
    r.go(24, ['KeyD'], () => {
      if (home.open > 0) {
        seen.push(home.seen)
      }
      return home.lives
    })
    expect(home.lives).toBe(true)
    seen.forEach((a, k) => expect(a - (seen[k - 1] ?? 0)).toBeLessThan(0.05))
    r.scene.walker.put(-50, -11)
    const back: number[] = []
    r.go(6, [], () => void back.push(home.seen) as unknown as boolean)
    expect(back.at(-1)).toBe(0)
    back.forEach((a, k) => expect((back[k - 1] ?? 1) - a).toBeLessThan(0.05))
  })
})
