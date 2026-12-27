import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { RockScene } from '../src/story/belt/rock/rockScene'
import { Habit } from '../src/story/gear/habit'
import { ByHand, type Under } from '../src/story/station/loads/byHand'
import { HullCues } from '../src/story/station/hullCues'
import { middleOf } from '../src/story/station/yard/plates'
import { hung } from './helpers/beltRig'
import { onBroken, wrong } from './helpers/brokenRig'
import { DOCK, onFoot, type OnFoot } from './helpers/stationRig'
import { standInPage, type Rig } from './helpers/storyRig'
import { FIRST, onYard } from './helpers/yardRig'

let left = (): void => undefined
beforeAll(() => { left = standInPage() })
afterAll(() => left())

const middle = (f: OnFoot): { x: number; y: number } => ({ ...f.scene.walker.middle })
/* A thing that floats there, and he at rest beside it. */
function beside(f: OnFoot, load: 'iron' | 'fuel', dx: number): { x: number; y: number } {
  f.go(0.1)
  const k = f.scene.lying.all.find((q) => q.load === load)
  if (k === undefined) {
    throw new Error('none')
  }
  Object.assign(f.scene.walker.body, { mode: 'air', x: k.x - dx, y: k.y + 8, vx: 0, vy: 0 })
  f.go(0.02)
  return { x: k.x, y: k.y }
}

describe('on a station, with "Mouse control" off', () => {
  test('a press takes the thing in his reach, and at his ship it goes into her', () => {
    const f = onFoot()
    const thing = beside(f, 'iron', 12)
    const stood = middle(f)
    expect(Math.hypot(thing.x - stood.x, thing.y - stood.y)).toBeLessThan(24)
    f.hand(thing.x, thing.y)
    f.go(0.05)
    expect(f.scene.byHand.kind(false)).toBe('open')
    f.hand(thing.x, thing.y, true)
    f.go(0.05)
    f.hand(thing.x, thing.y, false)
    f.go(0.5)
    expect([f.scene.carry.has('iron'), f.did.includes('take')]).toEqual([true, true])
    expect(middle(f).x).toBeCloseTo(stood.x, 0)
    f.scene.walker.put(DOCK.out - 6, DOCK.sole)
    f.go(0.3)
    f.hand(DOCK.x, DOCK.y, true)
    f.go(0.05)
    f.hand(DOCK.x, DOCK.y, false)
    f.go(2)
    expect(f.given).toContain('iron')
    expect(f.home()).toBe(0)
  })

  test('a click on a thing that lies where she takes them only takes it', () => {
    const f = onFoot()
    f.go(0.1)
    const [thing] = f.scene.lying.all.filter((k) => k.load === 'iron')
    Object.defineProperty(f.scene.lying, 'all', { get: () => (f.scene.carry.has('iron') || f.given.length > 0 ? [] : [thing]) })
    f.scene.walker.put(DOCK.out - 6, DOCK.sole)
    f.go(3)
    const [m, bay] = [middle(f), DOCK]
    Object.assign(thing, { x: (m.x + bay.x) / 2, y: (m.y + bay.y) / 2 })
    f.hand(thing.x, thing.y)
    f.go(0.05)
    f.hand(thing.x, thing.y, true)
    f.go(0.1)
    f.hand(thing.x, thing.y, false)
    f.go(2)
    expect([f.scene.carry.has('iron'), f.given]).toEqual([true, []])
  })

  test('led there by his feet alone, the mouse still, it goes in where the button is let go', () => {
    const did: string[] = []
    const input = { mouse: false, leads: true, lost: false, mx: 50, my: 50, grips: false, grip: () => false }
    const walker = { roped: null, body: { x: 0 } }
    let under: Under = { what: 'iron' as Under['what'], far: false, at: { x: 0, y: 0 } }
    const by = new ByHand({ input, walker, under: () => under, does: (what: string) => void did.push(what) } as unknown as ConstructorParameters<typeof ByHand>[0])
    const step = (down: boolean, begins = false): void => {
      Object.assign(input, { grips: down, grip: () => begins })
      by.step({ x: 0, y: 0 }, true)
      by.acts()
    }
    step(true, true)
    under = { ...under, what: 'ship' }
    walker.body.x = 2
    step(false)
    expect(did).toEqual(['iron'])
    under = { ...under, what: 'iron' as Under['what'] }
    step(true, true)
    walker.body.x = 60
    under = { ...under, what: 'ship' }
    step(true)
    step(false)
    expect(did).toEqual(['iron', 'iron', 'ship'])
  })

  test('she glows about her hull while he has something for her, brighter under the pointer, and not with free hands', () => {
    const f = onFoot()
    f.scene.walker.put(DOCK.out - 6, DOCK.sole)
    f.go(3)
    f.hand(DOCK.x, DOCK.y + 300)
    f.go(0.1)
    const light = (): number => {
      const s = f.paint()
      f.scene.over(s)
      const at = f.scene.onPicture(DOCK.x - 32, DOCK.y)
      let sum = 0
      for (let j = -6; j <= 6; j++) {
        for (let i = -4; i <= 4; i++) {
          sum += s.px[((Math.round(at.y) + j) * s.w + Math.round(at.x) + i) * 4]
        }
      }
      return sum / 117
    }
    const free = light()
    f.scene.carry.take('fuel', DOCK.x + 40, DOCK.y, 0)
    f.go(0.1)
    const waits = light()
    f.hand(DOCK.x, DOCK.y)
    f.go(0.1)
    expect(waits).toBeGreaterThan(free + 8)
    expect(light()).toBeGreaterThan(waits + 8)
  })

  test('no press walks him, takes him aboard or takes what is too far, and the cross says so', () => {
    const f = onFoot()
    f.go(0.5)
    f.scene.walker.put(DOCK.out - 6, DOCK.sole)
    f.go(0.3)
    const stood = middle(f)
    const [thing] = f.scene.lying.all
    f.hand(thing.x, thing.y)
    f.go(0.05)
    expect([f.scene.byHand.now?.far, f.scene.byHand.kind(false)]).toEqual([true, 'cross'])
    for (const [x, y] of [[thing.x, thing.y], [DOCK.x, DOCK.y], [stood.x + 90, stood.y], [stood.x, stood.y], [stood.x - 200, stood.y - 60]]) {
      f.hand(x, y, true)
      f.go(0.8)
      f.hand(x, y, false)
      f.go(0.5)
      expect(middle(f).x).toBeCloseTo(stood.x, 5)
      expect([f.scene.walker.bound, f.scene.errands.goal, f.home(), f.scene.carry.behind.length]).toEqual([false, null, 0, 0])
    }
  })

  test('a cell is dragged from where it lies to the box that wants it', () => {
    const { f, faults } = onBroken('watch', (b) => b.faults.some((k) => k.is === 'lamp') && b.cells.length > 0)
    const box = wrong(faults, 'lamp')
    f.scene.walker.put(box.at.x, f.scene.walker.on.floorUnder(box.at.x, box.at.y, 200) ?? box.at.y)
    /* The picture has come to rest on him. */
    f.go(3)
    const m = middle(f)
    const cell = { load: 'cell' as const, x: m.x + 12, y: m.y, n: 0 }
    Object.defineProperty(faults.cells, 'lies', { get: () => (f.scene.carry.has('cell') || faults.mended(box) ? [] : [cell]) })
    f.go(0.05)
    f.hand(cell.x, cell.y, true)
    f.go(0.1)
    expect([f.scene.carry.has('cell'), f.scene.byHand.kind(false)]).toEqual([true, 'closed'])
    f.hand(box.at.x, box.at.y)
    f.go(0.1)
    expect(f.scene.byHand.place).toEqual(box.at)
    f.hand(box.at.x, box.at.y, false)
    f.go(1.5)
    expect(faults.mended(box)).toBe(true)
  })

  test('the flame closes a torn cable while the button is held on it, and goes out with it', () => {
    const { f, faults } = onBroken('relay', (b) => b.faults[0].is === 'cable')
    const cable = wrong(faults, 'cable')
    const floor = f.scene.walker.on.floorUnder(cable.at.x - 14, cable.at.y, 200) as number
    faults.harms.step = () => undefined
    f.scene.walker.put(cable.at.x - 14, floor)
    f.go(0.2)
    expect(faults.torn(f.scene.walker)).toBe(cable)
    f.hand(cable.at.x, cable.at.y)
    f.go(0.05)
    expect(f.scene.byHand.kind(false)).toBe('flame')
    f.hand(cable.at.x, cable.at.y, true)
    f.go(0.5)
    expect(faults.torch.flame).not.toBeNull()
    f.hand(cable.at.x, cable.at.y, false)
    f.go(0.2)
    expect(faults.torch.flame).toBeNull()
    const done = faults.torch.done.get(cable) as number
    expect(done).toBeGreaterThan(0.1)
    f.hand(cable.at.x, cable.at.y, true)
    f.go(2.5, [], () => faults.mended(cable))
    expect(faults.mended(cable)).toBe(true)
  })

  test('F and the button hold the flame on a cable between them, whichever lit it', () => {
    for (const first of ['button', 'key']) {
      const { f, faults } = onBroken('relay', (b) => b.faults[0].is === 'cable')
      const cable = wrong(faults, 'cable')
      faults.harms.step = () => undefined
      f.scene.walker.put(cable.at.x - 14, f.scene.walker.on.floorUnder(cable.at.x - 14, cable.at.y, 200) as number)
      f.go(0.2)
      const { x, y } = cable.at
      const [one, other] = first === 'button' ? [true, false] : [false, true]
      const go = (s: number, button: boolean, key: boolean): void => {
        f.hand(x, y, button)
        f.go(s, key ? ['KeyF'] : [])
      }
      go(0.4, one, other)
      expect([first, faults.torch.flame !== null]).toEqual([first, true])
      go(0.2, true, true)
      go(0.2, other, one)
      expect([first, faults.torch.flame !== null]).toEqual([first, true])
      go(0.1, false, false)
      expect([first, faults.torch.flame]).toEqual([first, null])
    }
  })

  test('and so they do on a plate of the yard', () => {
    for (const first of ['button', 'key']) {
      const r = onYard(0.4)
      const { yard } = r
      const seat = middleOf(FIRST, yard.seats[0])
      r.scene.walker.put(seat.x - 30, FIRST.ridge(seat.x - 30))
      yard.plates.take({ x: seat.x - 20, y: seat.y - 40 })
      yard.plates.set(yard.seats[0])
      r.go(1.2)
      expect(yard.plates.rim).not.toBeNull()
      const go = (s: number, button: boolean): void => {
        r.hand(seat.x, seat.y, button)
        r.go(s, button ? [] : ['KeyF'])
      }
      r.hand(seat.x, seat.y)
      r.go(0.05)
      go(0.3, first === 'button')
      const rim = yard.plates.rim
      const was = rim!.left
      go(0.3, first !== 'button')
      expect([first, rim!.left < was]).toEqual([first, true])
      const then = rim!.left
      go(0.3, first !== 'button')
      expect([first, rim!.left < then]).toEqual([first, true])
      r.hand(seat.x, seat.y, false)
      r.go(0.1)
      const out = rim!.left
      r.go(0.4)
      expect(rim!.left).toBe(out)
    }
  })

  test('a plate at the yard is taken, dragged to its seat and welded by one held button each, without a step', () => {
    const r = onYard(0.4)
    const { yard } = r
    const seat = middleOf(FIRST, yard.seats[0])
    const near = { x: seat.x - 30, y: FIRST.ridge(seat.x - 30) }
    r.scene.walker.put(near.x, near.y)
    r.go(0.3)
    yard.plates.take({ x: seat.x - 20, y: seat.y - 40 })
    r.go(0.3)
    const stood = middle(r).x
    r.hand(seat.x, seat.y)
    r.go(0.05)
    expect(r.scene.byHand.place).toMatchObject(seat)
    r.hand(seat.x, seat.y, true)
    r.go(0.05)
    r.hand(seat.x, seat.y, false)
    r.go(1.2)
    expect(yard.plates.rim).not.toBeNull()
    const [cue] = new HullCues(r.scene).all().filter((k) => k.act === 'weld')
    expect([cue.stays, cue.far]).toEqual([true, false])
    r.hand(seat.x, seat.y, true)
    let s = 0
    for (; s < 4 && yard.plates.rim !== null; s += 0.05) {
      r.go(0.05)
    }
    expect(s).toBeGreaterThan(1)
    expect(s).toBeLessThan(2.2)
    r.hand(seat.x, seat.y, false)
    r.go(1.5)
    expect(r.scene.byHand.now?.what).not.toBe('gap')
    expect(middle(r).x).toBeCloseTo(stood, 0)
  })

  test('the hands\' key alone welds it too, with nothing but F', () => {
    const r = onYard(0.4)
    const { yard } = r
    const seat = middleOf(FIRST, yard.seats[0])
    r.scene.walker.put(seat.x - 30, FIRST.ridge(seat.x - 30))
    yard.plates.take({ x: seat.x - 20, y: seat.y - 40 })
    yard.plates.set(yard.seats[0])
    r.go(1.2)
    expect(yard.plates.rim).not.toBeNull()
    r.go(2.2, ['KeyF'], () => yard.plates.rim === null)
    expect(yard.plates.rim).toBeNull()
  })

  test('two deeds by the keys turn the signs to the key, one by the mouse turns them back', () => {
    const habit = new Habit()
    const f = onFoot(undefined, false, { gear: { wears: () => true, wear: () => true, habit } })
    for (const load of ['iron', 'fuel'] as const) {
      beside(f, load, 10)
      f.go(0.1, ['KeyE'])
      f.go(0.3)
    }
    expect([f.scene.carry.behind.length, habit.byKeys]).toEqual([2, true])
    f.scene.walker.put(DOCK.out - 6, DOCK.sole)
    f.go(0.3)
    f.hand(DOCK.x, DOCK.y, true)
    f.go(0.1)
    expect(habit.byKeys).toBe(false)
  })
})

describe('on a great rock, with "Mouse control" off', () => {
  const out = (): { r: Rig; rock: RockScene; hand(x: number, y: number, down: boolean): void; wait(s: number): void } => {
    const { r, belt } = hung(true)
    r.press('KeyE')
    r.tick()
    const rock = belt.rock as RockScene
    const wait = (s: number): void => {
      for (let k = 0; k < s * 60; k++) {
        r.tick()
      }
    }
    const hand = (x: number, y: number, down: boolean): void => {
      const presses = down && !(r.input as unknown as { grips?: boolean }).grips
      Object.assign(r.input, { mouse: false, leads: true, seen: true, mx: rock.at.x + x, my: rock.at.y + y, grips: down, gripped: presses, lost: false, grip() { const was = this.gripped; this.gripped = false; return was } })
    }
    return { r, rock, hand, wait }
  }

  test('a lump in reach is cut out by holding the button still on it, and brought into her by a press', () => {
    const { rock, hand, wait } = out()
    const [, lode] = rock.rock.lodes
    rock.walker.put(lode.x - 20, Math.floor(rock.ground.roofAt(lode.x - 20)))
    const [p] = lode.line
    const stood = rock.walker.body.x
    hand(p.x, p.y, false)
    wait(0.05)
    expect(rock.grip.now).toEqual({ flame: true, far: false })
    hand(p.x, p.y, true)
    let s = 0
    for (; s < 12 && lode.there; s += 0.1) {
      wait(0.1)
    }
    expect(lode.there).toBe(false)
    expect(rock.pieces.all[0].is).toBe(`lump${lode.form}`)
    expect(rock.walker.body.x).toBeCloseTo(stood, 0)
    hand(p.x, p.y, false)
    rock.carry.take('ore', rock.walker.body.x, rock.walker.body.y - 10, 0)
    Reflect.get(rock, 'tows').push(lode)
    const { dock } = rock.ground.plan
    hand(dock.x, dock.y, true)
    expect(rock.grip.now).toEqual({ flame: false, far: true })
    wait(0.3)
    expect(rock.carry.behind.length).toBe(1)
    hand(dock.x, dock.y, false)
    rock.walker.put(dock.out, dock.sole)
    wait(0.1)
    hand(dock.x, dock.y, true)
    wait(0.1)
    hand(dock.x, dock.y, false)
    wait(2)
    expect([rock.carry.behind.length, rock.out]).toEqual([0, true])
  }, 30_000)

  test('a press on her with free hands, on the bare ground or on a far lump does nothing', () => {
    const { rock, hand, wait } = out()
    wait(0.3)
    const stood = rock.walker.body.x
    const { dock } = rock.ground.plan
    hand(dock.x, dock.y, false)
    expect(rock.grip.now).toBeNull()
    const far = rock.rock.lodes.filter((k) => Math.abs(k.x - stood) > 60)[0]
    for (const [x, y] of [[dock.x, dock.y], [stood + 80, rock.walker.body.y], [far.x, far.y]]) {
      hand(x, y, true)
      wait(0.8)
      hand(x, y, false)
      wait(0.3)
      expect([rock.walker.body.x, rock.errand, rock.out, rock.working.on]).toEqual([stood, null, true, null])
    }
  }, 30_000)
})
