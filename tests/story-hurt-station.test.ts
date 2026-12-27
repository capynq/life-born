import { afterAll, beforeAll, expect, test } from 'bun:test'
import { Hurts } from '../src/story/hurt/hurts'
import { HullCues } from '../src/story/station/hullCues'
import { onBroken, wrong } from './helpers/brokenRig'
import { standInPage } from './helpers/storyRig'

let away: () => void
beforeAll(() => {
  away = standInPage()
})
afterAll(() => away())

test('a torn cable tears his sleeve', () => {
  const hurts = new Hurts()
  const { f, faults } = onBroken('watch', (b) => b.faults.some((k) => k.is === 'cable'), false, { hurts })
  const { at } = wrong(faults, 'cable')
  f.go(12, [], () => {
    Object.assign(f.scene.walker.body, { mode: 'air', x: at.x, y: at.y + 10, vx: 0, vy: 0 })
    return hurts.any
  })
  expect(hurts.marks.sleeve).toBeGreaterThan(0)
})

test('he goes down there, it grows dark, what is on his cord stays, and he is taken aboard', () => {
  const hurts = new Hurts()
  let home = 0
  const { f } = onBroken('watch', () => true, false, { hurts, done: () => void home++ })
  const { scene } = f
  const { x, y } = scene.walker.middle
  scene.carry.take('iron', x - 6, y, 0)
  f.go(0.5)
  const [hung] = scene.carry.behind.map((k) => ({ x: k.x, y: k.y }))
  hurts.down = true
  f.go(0.3)
  expect(scene.walker.limp).toBe(true)
  expect(new HullCues(scene).all()).toEqual([])
  f.go(6, [], () => home > 0)
  expect(home).toBe(1)
  expect(scene.walker.limp).toBe(false)
  expect(scene.carry.behind.length).toBe(0)
  const lies = scene.lying.all.filter((k) => k.load === 'iron')
  expect(lies.length).toBe(1)
  expect(Math.hypot(lies[0].x - hung.x, lies[0].y - hung.y)).toBeLessThan(6)
  /* And it can be fetched, once. */
  scene.lying.take('iron', lies[0])
  scene.lying.see(0)
  expect(scene.lying.all.some((k) => k.load === 'iron')).toBe(false)
  expect(scene.carry.has('iron')).toBe(true)
})

/* He has just gone down by her door, with iron on his cord or with nothing. */
const lying = (laden = true) => {
  const hurts = new Hurts()
  let home = 0
  const { f } = onBroken('watch', () => true, false, { hurts, done: () => void home++ })
  const { scene } = f
  const { x, y } = scene.walker.middle
  if (laden) {
    scene.carry.take('iron', x - 6, y, 0)
  }
  f.go(0.5)
  hurts.down = true
  f.go(0.1)
  return { f, scene, home: () => home, iron: () => scene.lying.all.find((k) => k.load === 'iron') }
}

test('while he lies there E does not take back what he dropped, nor does the button', () => {
  const { f, scene, iron } = lying()
  expect(scene.errands.reach).toBe('iron')
  f.go(0.2, ['KeyE'])
  expect(scene.carry.has('iron')).toBe(false)
  f.click(iron()!.x, iron()!.y)
  f.go(0.2)
  f.hand(iron()!.x, iron()!.y, true)
  f.go(0.2)
  expect([scene.carry.has('iron'), scene.errands.goal]).toEqual([false, null])
  expect(iron()).toBeDefined()
})

test('by her door E does not take him aboard before he has fallen', () => {
  const { f, scene, home } = lying(false)
  expect(scene.errands.reach).toBe('ship')
  f.go(0.3, ['KeyE'])
  expect([home(), scene.afloat.lies]).toEqual([0, true])
  f.go(6, [], () => home() > 0)
  expect([home(), scene.afloat.lies]).toEqual([1, false])
})

test('one who was on his way to her as he went down is brought there by the fall alone', () => {
  const { f, scene, home } = lying()
  scene.errands.goal = 'ship'
  f.go(0.3)
  expect(scene.errands.goal as string | null).toBeNull()
  expect([home(), scene.afloat.lies]).toEqual([0, true])
})
