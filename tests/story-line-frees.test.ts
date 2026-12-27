import { describe, expect, test } from 'bun:test'
import { Voyage } from '../src/story/jump/voyage'
import { MIDDLE, WET } from '../src/story/land/ground/ground.constants'
import type { Ground } from '../src/story/land/ground/ground'
import { take } from '../src/story/land/settle'
import { Landings } from '../src/story/play/landings'
import { Matter } from '../src/story/sky/matter'
import { DT, madeGround } from './helpers/storyAfoot'
import { landing, withWorker } from './helpers/storyGround'
import { lineOn } from './helpers/storyGroundLine'
import { bake, groundWhere } from './helpers/storyRiver'

const TREE = { col: MIDDLE.col + 90, row: MIDDLE.row + 60, kind: 0, dark: 0, high: 30, seed: 1 }
const AT = { col: MIDDLE.col, row: MIDDLE.row + 60 }

/* He is out on a ground in the game itself, with the line on something heavy. */
function roped<T>(what: (all: ReturnType<typeof landing>) => T): T {
  return withWorker((worker) => {
    const all = landing(worker)
    const { scene, go } = all
    go(40, () => scene.phase === 'foot')
    const { line, hands } = scene.works
    hands.gear.wear('line', 'belt2')
    const { pilot } = scene.afoot
    const log = { col: pilot.col + 60, row: pilot.row }
    let ended = 0
    const haul = { what: log, mass: 4, r: 8, up: 4, holds: () => 300, may: () => true, goes: () => undefined, lasts: () => true, begins: () => undefined, comes: () => false, ends: () => void ended++ }
    line.shot.fire(line.hand, { x: log.col, y: log.row }, true)
    Reflect.set(line.shot, 'is', 'holds')
    Reflect.get(line, 'bites').call(line, { is: 'haul', haul, ...log, up: 4, r: 8, worth: 1 }, scene.afoot.springs)
    expect(line.held).not.toBeNull()
    const got = what(all)
    expect([line.held, line.shot.goes, ended]).toEqual([null, false, 1])
    return got
  })
}

describe('what is on his line is free', () => {
  test('when nobody is at the page any more', () => roped(({ scene }) => {
    Landings.prototype.wake.call({ land: scene } as unknown as Landings)
  }))

  test('when the map opens over him', () => roped(({ scene, input }) => {
    const shown: unknown[] = []
    const loop = { now: null as unknown, cut: () => undefined, go: (to: unknown) => void shown.push(to) }
    const landings = { land: scene, down: true, asleep: false, out: false, on: -1, stop: null }
    const flown = { flight: { needs: scene.ports.needs, ship: { heading: 0 }, whole: { turn: () => undefined, home: () => undefined } }, sky: null, voice: null, scout: null, share: 1, dash: { chart: { open: false, step: () => true } } }
    loop.now = landings
    const here = { landings, scene: flown, cradle: { hostId: 0 }, backdrop: { seen: { u: 0, v: 0, box: 1 } }, finds: { lore: scene.ports.finds.lore } }
    const ports = { loop, input, calm: true, needs: scene.ports.needs, wheel: { take: () => 0 }, sky: {}, link: { look: () => undefined, frame: null, matter: new Matter() }, did: () => undefined, keep: () => undefined, here: () => here }
    const voyage = new Voyage(ports as unknown as ConstructorParameters<typeof Voyage>[0])
    Reflect.set(voyage, 'note', () => undefined)
    voyage.step(DT)
    expect(shown).toHaveLength(1)
  }))

  test('when the ground is made anew under him', () => roped(({ scene }) => {
    take(scene, scene.here.ground!, false)
  }))

  test('when the water draws back from it', () => roped(({ scene }) => {
    const { heirs } = scene.lands as unknown as { heirs: { dried(g: Ground): void } }
    heirs.dried(scene.here.ground!)
  }))
})

test('the stone before a lake does not hang him in the air as he flies into it', () => withWorker((worker) => {
  const lake = bake(groundWhere(6666, (g) => g.lake !== undefined && !g.lake.ice))
  const { scene, go, input } = landing(worker)
  go(40, () => scene.phase === 'foot')
  scene.here.ground = lake
  take(scene, lake, true)
  scene.works.hands.gear.wear('line', 'belt2')
  go(0.2)
  const stone = scene.rivers.stone!
  const { pilot } = scene.afoot
  pilot.put({ col: stone.at.col - 12, row: stone.at.row }, null)
  const { line } = scene.works
  line.ride.hops({ x: 0.2, y: 0 })
  const keys = Reflect.get(input, 'keys') as Set<string>
  keys.add('KeyD')
  let high = 0
  for (let k = 0; k < 120; k++) {
    scene.step(DT)
    high = Math.max(high, pilot.climb)
  }
  expect(high).toBeGreaterThan(4)
  expect([pilot.climb, scene.afoot.lined]).toEqual([0, false])
}))

describe('a number pressed while the rope has him', () => {
  const swings = () => {
    const r = lineOn({ ...madeGround(() => ({ wet: WET.land })), trees: [TREE] }, AT)
    r.gear.wear('glove', 'belt1')
    r.gear.choose(2)
    r.pilot.look = 0
    r.run(0.6, {}, true)
    expect(r.afoot.lined).toBe(true)
    return r
  }
  test('is his choice once he is down', () => {
    const r = swings()
    r.taps.add('Digit2')
    r.run(0.1, {}, true)
    expect([r.taps.size, r.gear.chosen]).toEqual([0, 'line'])
    r.run(4)
    expect([r.pilot.aloft, r.gear.chosen]).toEqual([false, 'glove'])
  })
  test('and twice is the same', () => {
    const r = swings()
    for (let k = 0; k < 2; k++) {
      r.taps.add('Digit2')
      r.run(0.1, {}, true)
    }
    r.run(4)
    expect(r.gear.chosen).toBe('glove')
  })
})

test('F is what he found last, and is never without an answer: with the glove in hand it shoots no line but shakes his head', () => {
  const r = lineOn({ ...madeGround(() => ({})), trees: [TREE] }, AT)
  r.pilot.look = 0
  r.run(0.3)
  expect([r.gear.chosen, r.line.ringed?.is, r.line.tool === null]).toEqual(['line', 'fast', false])
  r.gear.wear('glove', 'belt1')
  r.run(0.3)
  expect([r.gear.chosen, r.pilot.nay > 0]).toEqual(['glove', false])
  r.run(0.1, {}, true)
  expect([r.line.ringed, r.line.shot.is, r.line.tool, r.pilot.nay > 0]).toEqual([null, 'rests', null, true])
  r.run(0.1)
  r.gear.choose(2)
  r.run(0.3)
  r.run(0.3, {}, true)
  expect(r.line.shot.goes).toBe(true)
})
