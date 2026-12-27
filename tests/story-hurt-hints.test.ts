import { expect, test } from 'bun:test'
import { caught } from '../src/story/hunters/ways/caught'
import { struckBy } from '../src/story/hurt/blow'
import { MARK } from '../src/story/hurt/hurt.constants'
import { Road } from '../src/story/hints/road/road'
import { Lore } from '../src/story/lore/lore'
import { landed } from './helpers/hintsRig'

const rig = () => {
  const r = landed()
  return { ...r, hurts: r.scene.works.bench.needs.hurts, far: () => r.stand({ col: r.scene.ship.col + 90, row: r.scene.ship.row + 40 }) }
}

test('one who is whole is told nothing of it, and a small mark is his own to see', () => {
  const { cue, hurts, far } = rig()
  far()
  expect(cue('mend')).toBeUndefined()
  hurts.struck('fall', 0.3)
  expect(cue('mend')).toBeUndefined()
})

test('with what helps in his hands the key stands over him, with that thing in its film', () => {
  const { cue, hurts, far, bears } = rig()
  far()
  bears('gourd')
  hurts.struck('fall', 0.3)
  expect(cue('mend')).toBeUndefined()
  hurts.marks.leg = 0.7
  bears('iron')
  expect(cue('mend')).toBeUndefined()
  bears('gourd')
  expect(cue('mend')).toMatchObject({ load: 'gourd', need: 'soon' })
  hurts.step(MARK.fresh)
  expect(cue('mend')).toMatchObject({ load: 'gourd', need: undefined })
})

test('with a large one and no one about he is led home', () => {
  const { cue, hurts, far } = rig()
  far()
  hurts.struck('leap', 0.7)
  expect(cue('aboard') ?? cue('walk')).toBeDefined()
  expect(cue('aboard')?.need).toBe('soon')
  hurts.step(MARK.fresh)
  expect(cue('aboard')?.need).toBeUndefined()
})

test('nothing is told while he lies there', () => {
  const { cue, hurts, far, bears, scene } = rig()
  far()
  bears('gourd')
  hurts.struck('leap', 0.7)
  expect(cue('mend')).toBeDefined()
  scene.ashore.falling.begin()
  expect(cue('mend')).toBeUndefined()
})

test('after a leap that caught him he is told of that first, and then the road goes on', () => {
  const { scene, hands, cues, hurts, far, go } = rig()
  far()
  const road = new Road(new Lore())
  const told = { fresh: new Set<string>(), later: new Set<string>() }
  caught(hands)
  expect(hurts.lasting).toBe(true)
  go(60, () => {
    cues.step(1 / 30)
    road.step(1 / 30, { place: cues.place, busy: false, cues: cues.cues() })
    if (road.tip !== null) {
      told[hurts.fresh ? 'fresh' : 'later'].add(road.tip.act)
    }
    return false
  })
  expect([scene.phase, hurts.lasting]).toEqual(['foot', true])
  expect([...told.fresh]).toEqual(['aboard'])
  expect([...told.later].filter((k) => k !== 'aboard' && k !== 'mend')).not.toEqual([])
})

/* The blow that takes him down knocks it out of his arms, or he still bears it as he falls. */
test.each([
  ['a leap', (r: ReturnType<typeof rig>) => caught(r.hands)],
  ['a bolt', (r: ReturnType<typeof rig>) => struckBy(r.hands, 1)],
  ['a fall', (r: ReturnType<typeof rig>) => void r.hurts.struck('fall', 0.7)],
])('what he bore as %s took him down he is led back to', (_, strikes) => {
  const r = rig()
  const { scene, bears, cue, far, stand, hands, go, input, draw, hurts } = r
  far()
  bears('gourd')
  go(0.5)
  Object.assign(hurts.marks, { glass: 0.6, sleeve: 0.6, leg: 0.6 })
  strikes(r)
  expect(hurts.down).toBe(true)
  go(12, () => scene.phase === 'aboard')
  const { dropped } = scene.ashore
  expect([dropped?.kind, hands.held.item]).toEqual(['gourd', null])
  go(4)
  ;(Reflect.get(input, 'fresh') as Set<string>).add('KeyE')
  go(12, () => scene.phase === 'foot')
  go(2)
  draw()
  stand({ col: dropped!.col - 60, row: dropped!.row })
  expect([scene.phase, scene.ashore.dropped]).toEqual(['foot', dropped])
  expect(cue('take')).toMatchObject({ far: true, asked: true })
  scene.ashore.leaves()
  expect(cue('take')?.asked).not.toBe(true)
})

test('one whose arms were empty as he went down is led back to nothing, whatever an earlier blow cost him', () => {
  const { scene, bears, far, hands, go, hurts } = rig()
  far()
  bears('gourd')
  go(0.5)
  caught(hands)
  expect(hands.fell?.kind).toBe('gourd')
  go(MARK.apart + 0.5)
  Object.assign(hurts.marks, { glass: 0.6, leg: 0.6 })
  caught(hands)
  expect(hurts.down).toBe(true)
  go(12, () => scene.phase === 'aboard')
  expect([scene.phase, scene.ashore.dropped]).toEqual(['aboard', null])
})
