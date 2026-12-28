import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import type { Part } from '../src/story/flight/needs'
import { Input } from '../src/story/flight/input'
import { Seam } from '../src/story/hands/weld/seam'
import { seenAt } from '../src/story/hands/bench'
import { Echo } from '../src/story/hints/echo/echo'
import type { Tells } from '../src/story/hints/cue'
import { Hints } from '../src/story/hints/hints'
import { dueSeam } from '../src/story/hands/weld/meant'
import { Lore } from '../src/story/lore/lore'
import { byMouse } from './helpers/mouseHand'
import { openPage } from './helpers/storyPage'
import { standInPage } from './helpers/storyRig'

const DT = 1 / 30

let leavePage: () => void
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const PARTS: readonly Part[] = ['engine', 'fins', 'window']

/* He stands before her, one piece of iron at his side. */
function atHer(...broken: Part[]) {
  const r = byMouse()
  r.breaks(...broken)
  r.stand({ col: r.ship.col + 6, row: r.ship.row + 28 })
  const iron = { col: r.pilot.col - 18, row: r.pilot.row }
  r.lay(iron)
  r.go(0.2)
  return { ...r, iron: { x: iron.col, y: seenAt(r.scene.here, iron) - 1 } }
}

const plates = (r: ReturnType<typeof byMouse>, ...parts: Part[]): void => void r.hands.spots.seams.push(...parts.map((k, n) => new Seam(k, { kind: 'iron', shape: n, id: -1 })))
const open = (r: ReturnType<typeof byMouse>): Part[] => r.hands.spots.seams.filter((k) => k.left > 0).map((k) => k.part as Part)

describe('with "Mouse control" off the left button works for his hands', () => {
  test('iron is taken under the pointer, dragged to the broken part and let go there; held on it, it is welded by itself', () => {
    const r = atHer('engine')
    const { hands, needs } = r
    const part = hands.spots.at('engine')
    r.to(r.iron.x, r.iron.y)
    r.go(0.1)
    expect(hands.grip.now?.does).toBe('take')
    expect(hands.grip.kind(hands)).toBe('open')
    r.down()
    r.go(0.1)
    expect(hands.held.item?.kind).toBe('iron')
    expect(hands.grip.kind(hands)).toBe('closed')
    r.drag(part.x, part.y, 0.3)
    expect(hands.grip.over).toBe('engine')
    r.up()
    r.go(0.8)
    expect(open(r)).toEqual(['engine'])
    expect(hands.torch.flame).toBeNull()
    expect(hands.grip.now?.does).toBe('weld')
    const was = needs.parts.engine
    r.down()
    let t = 0
    for (; t < 4 && open(r).length > 0; t += DT) {
      r.go(DT)
    }
    r.up()
    expect(t).toBeGreaterThan(0.8)
    expect(t).toBeLessThan(2.2)
    expect(needs.parts.engine).toBeGreaterThan(was + 0.3)
    expect(r.by()).toBe(true)
  })

  test('kept down after the drop it goes straight on into the weld', () => {
    const r = atHer('engine')
    const part = r.hands.spots.at('engine')
    r.to(r.iron.x, r.iron.y)
    r.go(0.1)
    r.down()
    r.go(0.1)
    r.drag(part.x, part.y)
    r.go(4, () => r.hands.spots.seams.length > 0 && open(r).length === 0)
    expect(r.hands.held.item).toBeNull()
    expect(r.hands.spots.seams.map((k) => [k.part, k.left])).toEqual([['engine', 0]])
  })

  test('let go in the middle, what is welded stays welded', () => {
    const r = atHer()
    plates(r, 'engine')
    const [seam] = r.hands.spots.seams
    const [all, part] = [seam.left, r.hands.spots.at('engine')]
    r.to(part.x, part.y)
    r.down()
    r.go(0.7)
    r.up()
    const { left } = seam
    expect(left).toBeGreaterThan(0)
    expect(left).toBeLessThan(all)
    r.go(1)
    expect(seam.left).toBe(left)
    r.down()
    r.go(2)
    expect(seam.left).toBe(0)
  })

  test('to her hatch it goes into her hold, and swung away it is thrown out', () => {
    const r = atHer()
    const { hands, needs } = r
    const hatch = hands.spots.at('hatch')
    r.to(r.iron.x, r.iron.y)
    r.down()
    r.go(0.1)
    r.drag(hatch.x, hatch.y, 0.3)
    expect(hands.grip.over).toBe('hatch')
    r.up()
    r.go(1.2)
    expect([needs.hold.length, r.bench.yard.things.filter((k) => k.kind === 'iron').length]).toEqual([1, 0])
    r.lay({ col: r.pilot.col - 18, row: r.pilot.row })
    r.go(0.2)
    r.to(r.iron.x, r.iron.y)
    r.down()
    r.go(0.1)
    r.drag(r.pilot.col + 34, r.iron.y - 4, 0.2)
    r.up()
    r.go(1.5)
    expect(hands.held.item).toBeNull()
    expect(needs.hold.length).toBe(1)
    expect(r.bench.yard.things.find((k) => k.kind === 'iron')?.col).toBeGreaterThan(r.pilot.col + 20)
  })
})

test('while a part waits for iron her hatch takes none: let go there it lies on the ground, and the next hand sets it', () => {
  const r = atHer('engine')
  const { hands, needs } = r
  const hatch = hands.spots.at('hatch')
  r.to(r.iron.x, r.iron.y)
  r.down()
  r.go(0.1)
  r.drag(hatch.x, hatch.y, 0.4)
  expect(hands.grip.over).not.toBe('hatch')
  r.up()
  r.go(1.5)
  const lies = r.bench.yard.things.length + hands.spots.seams.length
  expect([needs.hold.length, lies]).toEqual([0, 1])
})

describe('too far from her', () => {
  const off = (cells: number) => {
    const r = atHer('engine')
    r.bench.yard.things.length = 0
    r.stand({ col: r.ship.col + cells, row: r.ship.row + 28 })
    r.go(0.2)
    expect(r.by()).toBe(false)
    return r
  }

  test('a click with iron on the broken part, or a hold on an open seam, shows how far his arm goes and does nothing', () => {
    for (const cells of [70, 88]) {
      const iron = off(cells)
      iron.hands.held.raise({ kind: 'iron', shape: 1, id: -1 }, iron.pilot.col, iron.iron.y)
      const bare = off(cells)
      plates(bare, 'engine')
      for (const r of [iron, bare]) {
        const { hands, scene } = r
        const part = hands.spots.at('engine')
        r.to(part.x, part.y)
        r.go(0.2)
        expect([cells, hands.grip.now?.far, hands.grip.kind(hands), hands.grip.over]).toEqual([cells, true, 'cross', null])
        const was = [r.at(), hands.held.item?.kind, hands.spots.seams.map((k) => k.left)]
        r.down()
        r.go(0.3)
        expect(scene.works.beyond).not.toBeNull()
        r.go(1)
        r.up()
        r.go(0.5)
        expect([r.at(), hands.held.item?.kind, hands.spots.seams.map((k) => k.left)]).toEqual(was)
      }
    }
  })
})

describe('with "Mouse control" on the ground is as it was', () => {
  const walks = (...broken: Part[]) => {
    const r = atHer(...broken)
    Object.assign(r.input, { mouse: true })
    return r
  }

  test('iron out of his reach shows no cross and no arm\'s end', () => {
    const r = walks()
    const far = { col: r.pilot.col - 60, row: r.pilot.row }
    r.lay(far)
    r.to(far.col, seenAt(r.scene.here, far) - 1)
    r.go(0.2)
    expect([r.hands.grip.now, r.scene.works.beyond]).toEqual([null, null])
  })

  test('a piece dragged over the broken part neither snaps nor is set while the button is down', () => {
    const r = walks('engine')
    const part = r.hands.spots.at('engine')
    r.to(r.iron.x, r.iron.y)
    r.down()
    Object.assign(r.input, { held: true })
    r.hands.press(r.iron.x, r.iron.y, false)
    r.go(0.1)
    expect(r.hands.held.item?.kind).toBe('iron')
    r.drag(part.x, part.y, 0.4)
    r.go(2)
    expect([r.hands.held.item?.kind, r.hands.grip.over, r.hands.spots.seams.length]).toEqual(['iron', null, 0])
  })
})

test('button and key hold one weld between them: either let go, the other keeps it, and with both up it is out', () => {
  for (const first of ['button', 'key']) {
    const r = atHer()
    plates(r, 'engine')
    const [seam] = r.hands.spots.seams
    const part = r.hands.spots.at('engine')
    const [keys, fresh] = ['keys', 'fresh'].map((k) => Reflect.get(r.input, k) as Set<string>)
    const f = (on: boolean): void => {
      if (on) {
        keys.add('KeyF')
        fresh.add('KeyF')
      } else {
        keys.clear()
      }
    }
    const [one, other] = first === 'button' ? [(on: boolean) => (on ? r.down() : r.up()), f] : [f, (on: boolean) => (on ? r.down() : r.up())]
    r.to(part.x, part.y)
    r.go(0.1)
    one(true)
    r.go(0.4)
    expect([first, r.hands.torch.flame !== null]).toEqual([first, true])
    other(true)
    r.go(0.2)
    one(false)
    r.go(0.2)
    const { left } = seam
    expect([first, r.hands.torch.flame !== null, left > 0]).toEqual([first, true, true])
    r.go(0.2)
    expect(seam.left).toBeLessThan(left)
    other(false)
    r.go(0.1)
    expect([first, r.hands.torch.flame]).toEqual([first, null])
  }
})

test('the sign of the plates stays where it is while the pointer goes about far off her', () => {
  const r = atHer()
  plates(r, ...PARTS)
  const { ship, hands } = r
  const told = new Set<unknown>()
  for (const [x, y] of [[-120, 0], [120, -60], [0, -140], [90, 90]]) {
    r.to(ship.col + x, hands.spots.middle.y + y)
    r.go(0.1)
    told.add(dueSeam(hands)?.part)
  }
  expect([...told]).toEqual([hands.torch.open?.part])
  for (const part of PARTS) {
    const at = hands.spots.at(part)
    r.to(at.x, at.y)
    r.go(0.1)
    expect(dueSeam(hands)?.part).toBe(part)
  }
})

describe('no press walks him', () => {
  test('on empty ground, on her with empty hands, on one who lives here and far away, short or held', () => {
    const r = atHer()
    const { folk } = r.bench
    r.bench.yard.things.length = 0
    r.hands.nearby.clear()
    const stood = r.at()
    const { ship, pilot, scene } = r
    const hatch = r.hands.spots.at('hatch')
    folk.at = () => ({ at: { col: pilot.col + 40, row: pilot.row }, near: 20, role: null }) as never
    folk.owed = folk.at as never
    const y = seenAt(scene.here, pilot)
    for (const [x, at] of [[pilot.col + 40, y], [pilot.col - 70, y + 20], [hatch.x, hatch.y], [ship.col, hatch.y - 10], [pilot.col + 300, y - 100], [pilot.col, y - 8]]) {
      r.to(x, at)
      r.go(0.1)
      expect(r.hands.grip.now).toBeNull()
      r.down()
      r.go(1.2)
      r.up()
      r.go(0.6)
      expect([r.at(), r.hands.errand, r.hands.homeward, scene.phase]).toEqual([stood, null, false, 'foot'])
    }
  })

  test('but along her to the place he works at: a plate on her other side, and no farther', () => {
    const r = atHer()
    plates(r, 'engine')
    const spot = r.hands.spots.stand('engine')
    r.stand({ col: r.ship.col + 6, row: r.ship.row - 34 })
    expect([r.by(), r.hands.torch.lies(r.hands.spots.seams[0])]).toEqual([true, false])
    const part = r.hands.spots.at('engine')
    r.to(part.x, part.y)
    r.go(0.1)
    r.down()
    r.go(12, () => open(r).length === 0)
    expect(open(r)).toEqual([])
    expect(Math.hypot(r.pilot.col - spot.col, r.pilot.row - spot.row)).toBeLessThan(46)
    plates(r, 'window')
    r.up()
    r.stand({ col: r.ship.col + 130, row: r.ship.row + 20 })
    const stood = r.at()
    const window = r.hands.spots.at('window')
    r.to(window.x, window.y)
    r.go(0.1)
    r.down()
    r.go(2)
    expect([r.at(), open(r)]).toEqual([stood, ['window']])
  })
})

test('out of his arm\'s reach a thing is not taken, and the pointer shows it before and after the press', () => {
  const r = atHer()
  const far = { col: r.pilot.col - 60, row: r.pilot.row }
  r.lay(far)
  r.to(far.col, seenAt(r.scene.here, far) - 1)
  r.go(0.1)
  const { grip } = r.hands
  expect([grip.now?.far, grip.kind(r.hands)]).toEqual([true, 'cross'])
  expect(r.scene.works.beyond).not.toBeNull()
  const stood = r.at()
  r.down()
  r.go(0.5)
  r.up()
  r.go(0.5)
  expect([r.hands.held.item, r.at()]).toEqual([null, stood])
})

describe('the sign of an open plate', () => {
  /* As the owner met it: three plates set, he comes back from a walk, and the weld was told of many times. */
  const met = () => {
    const r = atHer()
    r.bench.yard.things.length = 0
    r.hands.nearby.clear()
    plates(r, ...PARTS)
    const lore = new Lore()
    lore.restore({ kinds: [], acts: { ...Object.fromEntries(['walk', 'take', 'set', 'weld', 'aboard', 'out', 'land', 'stow', 'scan', 'spring', 'vain/weld'].map((k) => [k, 9])) } })
    const hints = new Hints(lore, { mouse: false })
    const looks = (seconds: number, until: () => boolean = () => false): number => {
      let t = 0
      for (; t < seconds && !until(); t += DT) {
        r.go(DT)
        hints.step(DT, { place: 'foot', cues: () => r.cues.cues(), gear: r.scene.works.hands.gear, talk: { busy: false, stands: null, tipped: () => undefined } })
      }
      return t
    }
    r.stand({ col: r.ship.col + 160, row: r.ship.row + 30 })
    looks(20)
    r.stand({ col: r.ship.col + 6, row: r.ship.row + 28 })
    return { ...r, hints, looks }
  }
  const way = (hints: Hints): { key: string; how: string; or?: string; and?: string } => Reflect.get(hints, 'wayOf').call(hints, Reflect.get(hints, 'cue'))

  test('is there at once and for as long as he stands there, and three holds of the button finish her', () => {
    const r = met()
    Object.assign(r.input, { mx: -999, my: -999 })
    expect(r.looks(3, () => Reflect.get(r.hints, 'cue')?.act === 'weld')).toBeLessThan(0.6)
    expect(way(r.hints)).toEqual({ key: 'left', how: 'hold' })
    r.looks(40)
    expect(Reflect.get(r.hints, 'cue')?.act).toBe('weld')
    for (let holds = 1; holds <= 3; holds++) {
      const { x, y } = r.cues.cues().find((k) => k.act === 'weld')!
      const seams = r.hands.spots.seams.filter((k) => k.left > 0)
      const near = seams.sort((a, b) => off(r, a, x, y) - off(r, b, x, y))[0]
      const at = r.hands.spots.at(near.part)
      r.to(at.x, at.y)
      r.go(0.1)
      r.down()
      r.looks(8, () => near.left === 0)
      r.up()
      r.looks(1)
      expect(open(r).length).toBe(3 - holds)
    }
    r.looks(2)
    expect(r.cues.cues().some((k) => k.act === 'weld')).toBe(false)
    expect(Reflect.get(r.hints, 'cue')?.act).not.toBe('weld')
    expect(r.hands.spots.seams).toEqual([])
  })

  test('three holds of F finish her too, from any side of her, and no other key', () => {
    for (const row of [28, -34]) {
      const r = met()
      Reflect.set(r.input, 'pointing', undefined)
      r.stand({ col: r.ship.col + 6, row: r.ship.row + row })
      const [keys, fresh] = ['keys', 'fresh'].map((k) => Reflect.get(r.input, k) as Set<string>)
      const chosen = r.hands.gear.chosen
      for (let holds = 1; holds <= 3; holds++) {
        keys.add('KeyF')
        fresh.add('KeyF')
        r.looks(12, () => open(r).length === 3 - holds)
        keys.clear()
        r.looks(0.5)
        expect([row, open(r).length]).toEqual([row, 3 - holds])
      }
      expect(r.hands.gear.chosen).toBe(chosen)
      expect(r.hands.gear.habit.byKeys).toBe(true)
    }
  })

  test('shows the key alone to one who works by the keys, and the button again after one press of it', () => {
    const r = met()
    r.looks(1)
    const { habit } = r.hands.gear
    habit.did('keys')
    r.looks(0.1)
    expect(way(r.hints).key).toBe('left')
    habit.did('keys')
    r.looks(0.1)
    expect(way(r.hints)).toEqual({ key: 'f', how: 'hold' })
    habit.did('mouse')
    r.looks(0.1)
    expect(way(r.hints).key).toBe('left')
  })

  test('gives way to what he does not know yet beside him', () => {
    const r = met()
    const cues = r.cues.cues()
    const weld = cues.find((k) => k.act === 'weld')!
    expect(weld.stays).toBe(true)
    const hints = new Hints(new Lore(), { mouse: false })
    const all = [weld, { act: 'scoop', x: 0, y: 0, far: false, off: 4 } as const]
    Reflect.get(hints, 'lore').restore({ kinds: [], acts: { weld: 9, walk: 9 } })
    for (let k = 0; k < 90; k++) {
      hints.step(DT, { place: 'foot', cues: () => all })
    }
    expect(Reflect.get(hints, 'cue')?.act).toBe('scoop')
  })
})

const off = (r: ReturnType<typeof byMouse>, seam: Seam, x: number, y: number): number => {
  const at = r.hands.spots.at(seam.part)
  const { here } = r.scene
  return Math.hypot(here.x(at.x) - x, here.flat(at.y) - y)
}

describe('a press that is broken off', () => {
  const bears = () => {
    const r = atHer('engine')
    r.to(r.iron.x, r.iron.y)
    r.down()
    r.go(0.1)
    r.drag(r.pilot.col - 26, r.iron.y - 12, 0.1)
    return r
  }

  test('by the page that loses the hand: he goes on bearing it, and it is neither thrown nor set', () => {
    const r = bears()
    Reflect.get(Input.prototype, 'lose').call(r.input)
    r.go(1)
    expect([r.hands.held.item?.kind, r.hands.held.grip, r.bench.yard.things.length]).toEqual(['iron', false, 0])
  })

  test('by the way up into her: nothing is left in the hand, and the button that is still down does nothing aboard', () => {
    const r = bears()
    r.scene.afoot.send(null)
    r.go(12, () => r.scene.phase === 'aboard')
    expect(r.scene.phase).toBe('aboard')
    r.go(1)
    expect(r.hands.held.item).toBeNull()
    expect(r.hands.held.grip).toBe(false)
  })

  test('by the wheel nothing is: the view comes near and what he drags stays under the pointer', () => {
    const r = bears()
    const { z } = r.scene.near
    r.scene.near.turn(-1)
    r.go(1)
    expect(r.scene.near.z).not.toBe(z)
    expect([r.hands.held.item?.kind, r.hands.held.grip]).toEqual(['iron', true])
  })
})

describe('the button of a real page', () => {
  const page = () => {
    const p = openPage()
    const canvas = new EventTarget()
    const input = new Input(canvas as HTMLElement, () => 1)
    const now = spyOn(performance, 'now')
    let ms = 1000
    now.mockImplementation(() => ms)
    const says = (to: EventTarget, kind: string, over: object = {}): void => void to.dispatchEvent(Object.assign(new Event(kind), { clientX: 10, clientY: 10, button: 0, buttons: 1, ...over }))
    return { input, canvas, page: p.page, says, waits: (s: number) => (ms += s * 1000), leave: () => (now.mockRestore(), p.leave()) }
  }

  test('pressed on a drawn button grips nothing', () => {
    const { input, canvas, says, leave } = page()
    says(canvas, 'mousedown')
    expect(input.tap()).toBe(true)
    expect([input.grip(), input.grips, input.held, input.click()]).toEqual([false, false, false, false])
    leave()
  })

  test('let go outside the page is up as soon as the hand is back, and lost with the focus', () => {
    const { input, canvas, page: win, says, leave } = page()
    says(canvas, 'mousedown')
    expect([input.grip(), input.grips]).toEqual([true, true])
    says(win, 'mousemove', { clientX: 50, buttons: 0 })
    expect([input.grips, input.lost]).toEqual([false, true])
    says(canvas, 'mousedown')
    expect([input.grips, input.lost]).toEqual([true, false])
    win.dispatchEvent(new Event('blur'))
    expect([input.grips, input.grip(), input.lost]).toEqual([false, false, true])
    leave()
  })

  test('with the setting off every left click is answered by a small sign, once, whatever lies under it', () => {
    const { input, canvas, page: win, says, leave } = page()
    const scene = { place: 'foot', cues: () => [] } as unknown as Tells
    const echo = new Echo({ times: () => 0 }, input)
    says(canvas, 'mousedown')
    says(win, 'mouseup')
    echo.step(DT, scene)
    expect([echo.marks.length, echo.nay, echo.cue]).toEqual([1, null, null])
    echo.step(2, scene)
    says(canvas, 'mousedown', { button: 2 })
    says(win, 'mouseup', { button: 2 })
    echo.step(DT, scene)
    expect(echo.marks).toEqual([])
    leave()
  })

  test('with the setting off is no click and no hold for anything that walks', () => {
    const { input, canvas, says, waits, leave } = page()
    says(canvas, 'mousedown')
    waits(1)
    expect([input.click(), input.held, input.mouse, input.byMouse]).toEqual([false, false, false, false])
    leave()
  })
})
