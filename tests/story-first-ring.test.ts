import { afterAll, beforeAll, describe, expect, spyOn, test } from 'bun:test'
import { coldHands } from '../src/story/adrift/coldHands'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { Beacon } from '../src/story/hints/road/beacon'
import { canLand } from '../src/story/land/ground/groundWorld'
import { MapScene } from '../src/story/map/mapScene'
import { alongside, beside, begun, free, inside, stayOf } from './helpers/postRig'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'

let leave: () => void = () => undefined
beforeAll(() => {
  leave = standInPage()
})
afterAll(() => leave())

/* Its tips are drawn with the ring and with nothing else. */
const drawn = spyOn(Beacon.prototype as unknown as { tips(): void }, 'tips')
afterAll(() => drawn.mockRestore())

/* Whether the next picture of the game has the ring in it. */
function rings(r: Rig): boolean {
  drawn.mockClear()
  r.tick()
  return drawn.mock.calls.length > 0
}

/* A Story woken in open space by one who has not landed yet, and never saw her engine catch. */
function flying(): Rig {
  const r = storyRig()
  expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
  expect(rings(r)).toBe(false)
  expect(r.until(() => free(r))).toBe(true)
  return r
}

describe('the ring round her first world, in the game', () => {
  test('is there after a reload, though her engine was never lit by him', () => {
    const r = flying()
    expect(r.until(() => rings(r), 120)).toBe(true)
    expect(stayOf(r).finds.lore.times('light')).toBe(0)
  }, 30000)

  test('is not there while her engine is cold', () => {
    const r = flying()
    const { scene } = stayOf(r)
    scene.hands = coldHands(r.input as never)
    r.until(() => false, 120)
    expect(rings(r)).toBe(false)
    scene.hands = r.input as never
    expect(r.until(() => rings(r), 120)).toBe(true)
  }, 30000)

  test('is not on the open map, and is there again when it shuts', () => {
    const r = flying()
    expect(r.until(() => rings(r), 120)).toBe(true)
    r.press('KeyM')
    expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 400)).toBe(true)
    expect(rings(r)).toBe(false)
    r.press('KeyM')
    expect(r.until(() => free(r), 600)).toBe(true)
    expect(r.until(() => rings(r), 120)).toBe(true)
  }, 30000)

  test('is not in the view of the whole system', () => {
    const r = flying()
    expect(r.until(() => rings(r), 120)).toBe(true)
    r.wheel(10)
    expect(r.until(() => stayOf(r).scene.flight.whole.x > 0.98, 300)).toBe(true)
    expect(rings(r)).toBe(false)
  }, 30000)

  test('is not there while she lies at a station', () => {
    const r = begun()
    beside(r, 3)
    expect(r.until(() => rings(r), 120)).toBe(true)
    const post = alongside(r)
    expect(post.berth.state).toBe('held')
    expect(rings(r)).toBe(false)
  }, 30000)

  test('stays for one whose first landing is broken off', () => {
    const r = flying()
    const { scene, landings } = stayOf(r)
    const { system, ship } = scene.flight
    const world = system.worlds.find((w) => w.moon < 0 && canLand(rigPrepsOf(system)[w.id].prep))
    if (world === undefined) {
      throw new Error('no ground')
    }
    Object.assign(ship, { x: world.x + world.r * 0.3, y: world.y, vx: world.vx, vy: world.vy })
    r.tick()
    r.press('KeyE')
    expect(r.until(() => landings.land.phase === 'down', 120)).toBe(true)
    r.press('ShiftLeft')
    r.keys.add('ShiftLeft')
    expect(r.until(() => !landings.down, 900)).toBe(true)
    r.keys.clear()
    expect(r.done).toContain('rise')
    expect(r.done).not.toContain('land')
    Object.assign(ship, { x: world.x + world.r * 6, y: world.y, vx: world.vx, vy: world.vy })
    expect(r.until(() => rings(r), 120)).toBe(true)
  }, 30000)
})
