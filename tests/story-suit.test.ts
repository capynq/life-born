import { describe, expect, test } from 'bun:test'
import { patchesOf, shapeOf, Suit } from '../src/story/suit/suit'
import { graspAt } from '../src/story/hands/press/grasp'
import { seenAt } from '../src/story/hands/bench'
import { garbThing, suitThings } from '../src/story/suit/lies'
import { DOFFS, DONS, GARBS } from '../src/story/suit/suit.constants'
import { DT } from './helpers/storyAfoot'
import { MEADOW } from './helpers/storyBeasts'
import { lineOn } from './helpers/storyGroundLine'
import { hunted } from './helpers/storyHunters'

const HERE = { sysId: 1, slot: 2, moon: -1, spot: 5 }

/* He wears the mask on a meadow, and the left button goes down and up on him. `mouse`: it steers him too; `springs`: he can leap. */
function maskedBy(mouse: boolean, springs: boolean) {
  const r = lineOn(MEADOW, { col: MEADOW.w / 2, row: MEADOW.rows / 2 }, springs)
  const { works, pilot, input, here, gear: { suit } } = r
  Object.assign(here.view, { cx: pilot.col, cy: pilot.row })
  works.bench.yard.key = HERE
  suit.wear('mask')
  pilot.suit = suit
  r.run(1)
  Object.defineProperty(input, 'mouse', { value: mouse })
  const home = { x: here.x(pilot.col), y: here.y(pilot.row, pilot.col) - 9 }
  const down = (): void => {
    Object.assign(input, { mx: home.x, my: home.y, grips: true, gripped: true, held: mouse })
    r.step({ click: mouse ? { ...home } : null })
  }
  const up = (): void => {
    Object.assign(input, { grips: false, held: false })
    r.run(0.1)
  }
  return { ...r, suit, home, down, up, doff: works.hands.doff }
}

/* A piece lies before him and E takes it. */
function putOn(garb: 'mask' | 'cloak') {
  const r = hunted()
  r.alone()
  const { works, pilot, gear } = r
  works.bench.yard.things = [garbThing(garb, { col: pilot.col + 4, row: pilot.row + 2 }, gear.suit)]
  const press = (): void => {
    r.run(0.2)
    r.hand()
    r.run(1)
  }
  let down = false
  const was = r.input.down.bind(r.input)
  r.input.down = (k, ...more) => (k === 'KeyE' && down ? 1 : was(k, ...more))
  /* E held down for so long, and let go. */
  const holds = (s: number, each: () => void = () => undefined): void => {
    r.run(0.2)
    down = true
    r.hand()
    r.run(s, each)
    down = false
    r.run(0.1)
  }
  return { ...r, press, holds, suit: gear.suit, things: () => works.bench.yard.things.filter((k) => k.kind === 'mask' || k.kind === 'cloak') }
}

describe('the pieces of his suit', () => {
  test('E puts one on, and it lies there no more', () => {
    const r = putOn('mask')
    expect(r.suit.wears('mask')).toBe(false)
    r.press()
    expect([r.suit.wears('mask'), r.things().length]).toEqual([true, 0])
    expect(r.works.hands.held.item).toBeNull()
  })

  test('his hand goes to it as he puts it on, and then is his own again', () => {
    const suit = new Suit()
    suit.wear('mask')
    suit.step(DONS.s / 2)
    expect([suit.tells, suit.telling]).toEqual(['sight', 1])
    suit.step(DONS.s)
    expect(suit.tells).toBeNull()
  })

  test('with nothing before him a tap of E shakes his head, and held it takes the mask off; once more puts it on', () => {
    const r = putOn('mask')
    r.press()
    r.run(0.2)
    r.hand()
    expect(r.pilot.nay).toBeGreaterThan(0)
    r.run(1)
    r.holds(DOFFS.holds / 2)
    r.run(1)
    expect(r.suit.wears('mask')).toBe(true)
    let most = 0
    r.holds(DOFFS.holds + 0.1, () => {
      most = Math.max(most, r.works.hands.doff.share)
    })
    r.run(1.2)
    expect(most).toBeGreaterThan(0.9)
    expect([r.suit.wears('mask'), r.suit.owns('mask'), r.things().map((k) => k.kind)]).toEqual([false, true, ['mask']])
    r.press()
    expect([r.suit.wears('mask'), r.things().length]).toEqual([true, 0])
  })

  test('beside a house the mask is laid on the ground, not on the roof before him', () => {
    const r = putOn('mask')
    r.press()
    const { here } = r.works.bench
    const [row, was] = [r.pilot.row, here.height.bind(here)]
    r.pilot.look = Math.PI / 2
    here.height = (c, y) => (y > row + 2 ? 14 : was(c, y))
    r.holds(DOFFS.holds + 0.1)
    r.run(1.2)
    expect(r.things().map((k) => [k.kind, k.row <= row + 2])).toEqual([['mask', true]])
  })

  test('E at something for his hands, however long, leaves the mask on', () => {
    const r = putOn('mask')
    r.press()
    r.works.bench.yard.things.push({ kind: 'iron', col: r.pilot.col + 4, row: r.pilot.row + 2, air: null, shape: 0, id: 3 })
    r.holds(DOFFS.holds + 0.5)
    expect([r.suit.wears('mask'), r.works.hands.held.item?.kind]).toEqual([true, 'iron'])
  })

  test('his hands have himself under the pointer while he wears it, and nothing beside him', () => {
    const r = putOn('mask')
    r.press()
    const at = (off: number): string | undefined => graspAt(r.works.hands, r.pilot.col + off, seenAt(r.here, r.pilot) - 9, false)?.does
    expect([at(0), at(24)]).toEqual(['doff', undefined])
    r.suit.lay('mask', HERE, r.pilot)
    expect(at(0)).not.toBe('doff')
  })

  /* The left button goes down on him: with the mouse at his hands only, steering him, and pulling at his springs. */
  for (const [name, mouse, springs] of [['at his hands', false, false], ['steering him', true, false], ['at his springs', true, true]] as const) {
    const onHim = () => maskedBy(mouse, springs)

    test(`the mouse ${name}: a click on himself leaves the mask on and shakes his head`, () => {
      const r = onHim()
      r.down()
      expect(r.pilot.springs).toBe(springs)
      r.run(DOFFS.holds / 3)
      r.up()
      expect([r.suit.wears('mask'), r.pilot.nay > 0, r.pilot.aloft]).toEqual([true, true, false])
      r.run(1)
      expect([r.suit.wears('mask'), r.doff.share]).toEqual([true, 0])
    })

    test(`the mouse ${name}: a pull taken back leaves it on, however long the button stays down`, () => {
      const r = onHim()
      r.down()
      r.input.mx = r.home.x + 60
      r.run(0.2)
      expect([r.doff.share, r.pilot.bend > 0]).toEqual([0, springs])
      r.input.mx = r.home.x
      r.run(DOFFS.holds * 2)
      r.up()
      expect([r.suit.wears('mask'), r.pilot.nay, r.pilot.aloft]).toEqual([true, 0, false])
    })

    test(`the mouse ${name}: held on himself it takes the mask off, and the ring fills by the button`, () => {
      const r = onHim()
      r.down()
      r.run(DOFFS.holds * 0.8)
      expect([r.suit.wears('mask'), r.doff.key, r.doff.share > 0.7]).toEqual([true, 'left', true])
      r.run(DOFFS.holds * 0.3)
      expect([r.suit.wears('mask'), r.doff.share]).toEqual([false, 0])
      r.up()
      r.run(1)
      expect([r.pilot.aloft, r.works.bench.yard.things.map((k) => k.kind)]).toEqual([false, ['mask']])
    })
  }

  test('a pull at his springs still sends him off, the mask on his face', () => {
    const r = maskedBy(true, true)
    r.down()
    r.input.mx = r.home.x + 50
    r.run(0.2)
    r.input.held = false
    r.step()
    expect([r.pilot.aloft, r.gear.suit.wears('mask')]).toEqual([true, true])
  })

  test('the mask he is offered lies where it lay when the ground is laid out anew, near him too, till he takes it', () => {
    const { gear } = putOn('mask')
    const thing = garbThing('mask', { col: 300, row: 200 }, gear.suit)
    gear.suit.offer = { key: HERE, thing }
    Object.assign(thing, { col: 310 })
    const lies = (key = HERE): number[][] => suitThings(key, gear, () => true).map((k) => [k.col, k.row])
    expect([lies(), lies()]).toEqual([[[310, 200]], [[310, 200]]])
    expect(lies({ ...HERE, slot: 3 })).toEqual([])
    gear.suit.wear('mask')
    expect(lies()).toEqual([])
  })

  test('a mask and a cloak are worn together', () => {
    const suit = new Suit()
    expect([suit.wear('mask'), suit.wear('cloak'), suit.wears('mask'), suit.wears('cloak')]).toEqual([null, null, true, true])
  })

  test('what he wears, where the rest lies and how it is sewn is kept', () => {
    const suit = new Suit()
    expect(suit.state).toBeUndefined()
    suit.wear('cloak')
    suit.lay('mask', HERE, { col: 40, row: 50 })
    suit.sew(3)
    suit.sew(6)
    suit.tear(0.4)
    const again = new Suit()
    again.restore(JSON.parse(JSON.stringify(suit.state)))
    expect(again.state).toEqual(suit.state)
    expect(again.on(HERE).map((k) => [k.garb, k.col, k.row])).toEqual([['mask', 40, 50]])
    expect([again.patches, again.torn, again.wears('cloak')]).toEqual([[3, 6], 0.4, true])
  })

  test('the shape of a cloak tells its patches', () => {
    for (const all of [[], [0], [7, 0, 3], [1, 2, 3, 4, 5, 6]]) {
      expect(patchesOf(shapeOf(all))).toEqual(all)
    }
  })

  test('each has a number of its own among the things', () => {
    expect(new Set(Object.values(GARBS).map((k) => k.id)).size).toBe(Object.keys(GARBS).length)
    expect(DT).toBeGreaterThan(0)
  })
})
