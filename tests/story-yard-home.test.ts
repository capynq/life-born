import { describe, expect, test } from 'bun:test'
import { copyOf } from '../src/story/station/kept'
import { dyesOf } from '../src/story/station/look/yard/inks'
import { Deeds, type ToDo } from '../src/story/station/within/deeds/deeds'
import { BALL, GARDEN, LANTERNS, LEAK, REACH, SWITCHES, type Deed } from '../src/story/station/within/deeds/deeds.constants'
import { newHome } from '../src/story/station/within/deeds/kept'
import type { Dweller } from '../src/story/station/within/folk/dweller'
import { Dwellers, roomAt } from '../src/story/station/within/folk/dwellers'
import { Lamplight } from '../src/story/station/within/folk/lamplight'
import { LAMPS, LIT_AT, MEETS, PACE, POSTS } from '../src/story/station/within/folk/folk.constants'
import { newYard } from '../src/story/station/yard/growth'
import { peopleOf } from './helpers/shipRig'
import { onYard, type OnYard } from './helpers/yardRig'

const DYES = dyesOf(peopleOf(3).dye)
const folkOf = (salt: number): Dwellers => new Dwellers(DYES, salt)
const STEP = 1 / 60

/* A pilot in the rooms, the wall open before him. */
const inside = (x: number): OnYard => {
  const r = onYard(0.4)
  r.go(18, ['KeyD'], () => r.scene.walker.body.x > 110)
  r.scene.walker.put(x, 44)
  r.go(3, [], () => r.yard.home.lives)
  expect(r.yard.home.lives).toBe(true)
  return r
}

const bare = (kept = newHome()): { deeds: Deeds; saved: () => number; does(job: Deed): boolean; after(s: number): void } => {
  let saved = 0
  const deeds = new Deeds(kept, folkOf(5), () => void saved++)
  const find = (job: Deed): ToDo | undefined => deeds.all.find((k) => k.job === job)
  return {
    deeds, saved: () => saved,
    does: (job) => {
      const k = find(job)
      return k !== undefined && deeds.does(k, { x: k.x - 12, y: 34 })
    },
    after: (s) => {
      for (let t = 0; t < s; t += STEP) {
        deeds.step(STEP, null)
      }
    },
  }
}

describe('the people of the rooms', () => {
  test('no two are ever at one place, and all of them move about', () => {
    for (const salt of [1, 2, 3]) {
      const folk = folkOf(salt)
      const been = folk.all.map(() => new Set<number>())
      for (let t = 0; t < 180; t += 1 / 20) {
        folk.step(1 / 20, null)
        expect(new Set(folk.all.map((q) => q.at)).size).toBe(folk.all.length)
        folk.all.forEach((q, k) => been[k].add(q.at))
      }
      expect(Math.min(...been.map((k) => k.size))).toBeGreaterThan(1)
    }
  })

  test('no pose jumps: each limb goes there by steps', () => {
    const folk = folkOf(4)
    let most = 0
    let was = folk.all.map((q) => ({ ...q.pose }))
    for (let t = 0; t < 90; t += STEP) {
      folk.step(STEP, null)
      const now = folk.all.map((q) => ({ ...q.pose }))
      now.forEach((p, k) => {
        most = Math.max(most, Math.abs(p.sits - was[k].sits), Math.abs(p.lies - was[k].lies), Math.abs(p.head - was[k].head))
      })
      was = now
    }
    expect(most).toBeGreaterThan(0)
    expect(most).toBeLessThan(0.34)
  })

  test('one who stands makes room for him, and looks at him', () => {
    const folk = folkOf(2)
    const stands = POSTS.findIndex((p) => p.act === 'stand')
    const [q, ...rest] = folk.all
    rest.forEach((o, k) => {
      if (o.at === stands) {
        o.at = POSTS.findIndex((_, n) => n !== stands && rest.every((r, i) => i === k || r.at !== n))
      }
    })
    Object.assign(q, { at: stands, x: POSTS[stands].x, y: POSTS[stands].y, there: true, t: 0 })
    for (let t = 0; t < 1; t += STEP) {
      q.step(STEP, { x: q.x + 3, y: q.y - 9 })
    }
    expect(q.aside).toBeLessThan(-MEETS.room / 3)
    expect(q.waves).toBeGreaterThan(0)
  })
})

/* Two of them alone on the floor of the living room. */
const two = (ax: number, bx: number): { folk: Dwellers; a: Dweller; b: Dweller } => {
  const folk = folkOf(6)
  const [a, b, ...rest] = folk.all
  rest.forEach((q) => Object.assign(q, { x: 400, there: true, t: 0 }))
  for (const [q, x, at] of [[a, ax, LIT_AT.bridge], [b, bx, LIT_AT.living]] as const) {
    Object.assign(q, { at, x, y: POSTS[at].y, there: false, back: 0 })
  }
  return { folk, a, b }
}

describe('they mind each other', () => {
  test('of two who meet one goes behind the other, and neither stops', () => {
    const { folk, a, b } = two(100, 140)
    let most = 0
    for (let t = 0; t < 4; t += STEP) {
      folk.step(STEP, null)
      most = Math.max(most, b.back)
      expect(a.back).toBeLessThan(0.01)
    }
    expect(most).toBeGreaterThan(0.6)
    expect(a.x).toBeGreaterThan(b.x)
    expect(b.back).toBeLessThan(0.2)
  })

  test('one who stands leans out of the way of one who walks by, and comes back', () => {
    const { folk, a, b } = two(90, 120)
    const stands = POSTS.findIndex((p) => p.act === 'stand')
    Object.assign(b, { at: stands, there: true, t: 0 })
    let most = 0
    for (let t = 0; t < 1.4; t += STEP) {
      folk.step(STEP, null)
      b.t = 0
      most = Math.max(most, Math.abs(b.aside))
    }
    expect(most).toBeGreaterThan(1)
    a.x = 400
    for (let t = 0; t < 2; t += STEP) {
      folk.step(STEP, null)
    }
    expect(Math.abs(b.aside)).toBeLessThan(0.2)
  })
})

describe('a lamp he puts out', () => {
  test('is looked up at by all who are awake there, and lit again by one of them', () => {
    for (const room of ['living', 'bridge'] as const) {
      const folk = folkOf(7)
      const lamps = new Lamplight()
      const there = folk.all.filter((q) => q.awake && roomAt(q.x) === room)
      let lit = 0
      for (let t = 0; t < 60 && lit === 0; t += STEP) {
        if (lamps.step(STEP, folk, [room]) === room) {
          lit = t
        }
        folk.step(STEP, null)
        if (Math.abs(t - 1) < STEP / 2) {
          there.forEach((q) => expect(q.want.nod).toBeLessThan(-0.5))
        }
        expect(folk.all.filter((q) => q.at === LIT_AT[room]).length).toBeLessThan(2)
      }
      expect(lit).toBeGreaterThan(LAMPS.waitS)
      expect(lit).toBeLessThan(30)
    }
  })

  test('is not gone to any more once he lights it himself', () => {
    const folk = folkOf(7)
    const lamps = new Lamplight()
    for (let t = 0; t < LAMPS.waitS + 0.1; t += STEP) {
      lamps.step(STEP, folk, ['bridge'])
    }
    expect(folk.all.filter((q) => q.at === LIT_AT.bridge).length).toBe(1)
    lamps.step(STEP, folk, [])
    expect(folk.all.filter((q) => q.at === LIT_AT.bridge).length).toBe(0)
  })
})

describe('for calm eyes', () => {
  test('they go slowly', () => {
    const [quick, slow] = [folkOf(9), new Dwellers(DYES, 9, true)]
    for (const folk of [quick, slow]) {
      Object.assign(folk.all[0], { x: 70, y: POSTS[LIT_AT.bridge].y, there: false, at: LIT_AT.bridge })
      for (let t = 0; t < 1; t += STEP) {
        folk.all[0].step(folk === slow ? STEP * PACE.calm : STEP, null)
      }
    }
    expect(slow.all[0].x - 70).toBeLessThan(0.5 * (quick.all[0].x - 70))
  })

  test('the ball rests, and comes to rest again after he pushed it', () => {
    const deeds = new Deeds(newHome(), folkOf(5), () => undefined, true)
    const runs = (s: number): number => {
      const { x, y } = deeds.ball
      for (let t = 0; t < s; t += STEP) {
        deeds.step(STEP, null)
      }
      return Math.hypot(deeds.ball.x - x, deeds.ball.y - y)
    }
    expect(runs(20)).toBe(0)
    deeds.ball.push({ x: deeds.ball.x - 10, y: deeds.ball.y })
    expect(runs(6)).toBeGreaterThan(3)
    expect(runs(2)).toBeLessThan(0.2)
  })
})

describe('what his hands do in the rooms', () => {
  test('the pointer catches the ball a little beside it, and holds it though it flies on', () => {
    const { deeds, after } = bare()
    const at = { x: deeds.ball.x + REACH.catches - 3, y: deeds.ball.y }
    expect(deeds.over(at)?.job).toBe('ball')
    after(1.2)
    expect(deeds.that('ball', at)).toMatchObject({ x: deeds.ball.x, y: deeds.ball.y })
    expect(deeds.over({ x: deeds.ball.x, y: deeds.ball.y - REACH.catches - 40 })?.job).not.toBe('ball')
  })

  test('the lamps, the window and the garden stay as he left them', () => {
    const { deeds, saved, does, after } = bare()
    expect(does('lamp')).toBe(true)
    expect(deeds.kept.out).toEqual([SWITCHES[0].room])
    expect(does('wheel')).toBe(true)
    expect(does('wheel')).toBe(false)
    after(3)
    expect(deeds.kept.world).toBe(1)
    for (let k: number = GARDEN.first; k < GARDEN.steps; k++) {
      expect(does('water')).toBe(true)
      expect(does('water')).toBe(false)
      after(4)
    }
    expect(deeds.grown).toBe(GARDEN.steps)
    expect(saved()).toBe(2 + GARDEN.steps - GARDEN.first)
    expect(bare({ ...deeds.kept }).deeds.grown).toBe(GARDEN.steps)
  })

  test('what is ripe is picked and given, and hangs a lantern', () => {
    const { deeds, does } = bare({ ...newHome(), grown: GARDEN.steps })
    const had = deeds.lanterns
    expect(does('give')).toBe(false)
    expect(does('pick')).toBe(true)
    expect(does('pick')).toBe(false)
    expect(does('give')).toBe(true)
    expect(deeds.fruit).toBe(false)
    expect(deeds.lanterns).toBe(had + 1)
    deeds.kept.gave = 99
    expect(deeds.lanterns).toBe(LANTERNS.most)
  })

  test('the ball never leaves the well', () => {
    const { deeds, does } = bare()
    for (let k = 0; k < 4000; k++) {
      if (k % 90 === 0) {
        does('ball')
      }
      deeds.step(STEP, { x: 208, y: 20 })
      const { x, y } = deeds.ball
      expect(x >= BALL.x0 && x <= BALL.x1 && y >= BALL.y0 && y <= BALL.y1).toBe(true)
    }
  })

  test('E on the switch puts the lamp out, F on the pipe closes it, and the voyage keeps both', () => {
    const r = inside(SWITCHES[0].x)
    r.go(0.1, ['KeyE'])
    r.go(1.5)
    expect(r.yard.home.deeds.kept.out).toEqual(['living'])
    expect(r.yard.home.light.living).toBeLessThan(0.05)
    r.scene.walker.put(LEAK.x, 44)
    r.go(0.3)
    r.go(LEAK.closeS + 0.5, ['KeyF'])
    r.go(0.2)
    expect(r.yard.home.deeds.kept.whole).toBe(true)
    const home = copyOf(r.kept).yard?.home
    expect(home).toMatchObject({ out: ['living'], whole: true })
    expect(home).not.toBe(r.yard.home.deeds.kept)
  })

  test('a yard nobody was in keeps nothing of its rooms', () => {
    expect(newYard(3, 0).home).toBeUndefined()
  })
})
