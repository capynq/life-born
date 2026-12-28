import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { BEGINS } from '../src/story/flight/first/first.constants'
import { turnTo } from '../src/story/base/math'
import { Hints } from '../src/story/hints/hints'
import { Lore } from '../src/story/lore/lore'
import { free, stayOf } from './helpers/postRig'
import { dice, ofSeed, out, readyMade } from './helpers/firstFlight'
import { standInPage, type Rig } from './helpers/storyRig'

const DT = 1 / 60
let leave: () => void = () => undefined
beforeAll(() => {
  leave = standInPage()
})
afterAll(() => leave())

/* One who knows only W: he holds it, or for `holds` seconds with pauses up to `most`. Seconds until E is hers, or null after `ends`. */
function onlyW(r: Rig, ends: number, holds = Infinity, most = 0, seed = 1): number | null {
  const roll = dice(seed)
  let next = 0
  let up = 0
  for (let t = 0; t < ends; t += DT) {
    if (t >= next) {
      r.keys.add('KeyW')
      up = t + holds
      next = up + 0.3 + roll() * (most - 0.3)
    }
    if (t >= up) {
      r.keys.delete('KeyW')
    }
    /* The flight alone: neither the universe nor the picture is needed for it. */
    r.loop.now?.step(DT, 0)
    if (free(r) && stayOf(r).landings.place === 'over') {
      return t
    }
  }
  return null
}

/* E, and she goes down. */
function lands(r: Rig): boolean {
  r.press('KeyE')
  r.tick(DT)
  return stayOf(r).landings.land.phase === 'down'
}

const seeds = Array.from({ length: 24 }, (_, k) => k)
describe('the first flight', () => {
  test('out of the bang her nose stands on the ringed world and both are in the picture; W alone, held, brings her to it in ten to fourteen seconds, held now and then it does too, and E lands her', async () => {
    const took: number[] = []
    for (const from of [...seeds.map(ofSeed), ...(await readyMade())]) {
      const r = out(from)
      const { scene } = stayOf(r)
      const { flight: { ship, lens }, beacon } = scene
      const w = beacon?.first
      if (w == null) {
        throw new Error('no world')
      }
      expect(Math.abs(turnTo(ship.heading, Math.atan2(w.y - ship.y, w.x - ship.x)))).toBeLessThan(0.02)
      const [x, y, q] = [lens.wx(w), lens.wy(w), lens.wr(w)]
      expect([x - q > 0, x + q < lens.w, y - q > 0, y + q < lens.h - 38, lens.px > 20, lens.px < lens.w - 20, lens.py > 20, lens.py < lens.h - 50]).toEqual(Array(8).fill(true))
      const held = onlyW(r, 40)
      took.push(held ?? Infinity)
      expect(lands(r)).toBe(true)
      const again = out(from)
      expect(onlyW(again, 90, 1.5, 8, from.seed)).not.toBeNull()
      expect(lands(again)).toBe(true)
    }
    took.sort((a, b) => a - b)
    console.log('seconds from the first W to E', took[0].toFixed(1), took[took.length >> 1].toFixed(1), took.at(-1)?.toFixed(1))
    expect(took[0]).toBeGreaterThan(10)
    expect(took.at(-1)).toBeLessThan(14)
  }, 300000)

  test('she lies there for as long as he likes: others that come near on their rounds she slides away from, and W still brings her there', () => {
    for (const k of [6, 13]) {
      const r = out(ofSeed(k))
      const { flight: { ship }, beacon } = stayOf(r).scene
      for (let n = 0; n < 90 * 60; n++) {
        r.loop.now?.step(DT, 0)
      }
      const w = beacon!.first!
      expect([Math.hypot(w.x - ship.x, w.y - ship.y) < BEGINS.across, ship.field.near]).toEqual([true, 0])
      expect(Math.abs(turnTo(ship.heading, Math.atan2(w.y - ship.y, w.x - ship.x)))).toBeLessThan(0.05)
      expect(onlyW(r, 20)).not.toBeNull()
    }
  }, 60000)

  test('a key held while her engine is cold only shakes her nose, and it swings back', () => {
    const r = out(ofSeed(0))
    const { ship } = stayOf(r).scene.flight
    const was = ship.heading
    r.keys.add('KeyD')
    for (let k = 0; k < 180; k++) {
      r.loop.now?.step(DT, 0)
    }
    expect(ship.heading - was).toBeGreaterThan(0.1)
    expect(ship.heading - was).toBeLessThan(0.3)
    r.keys.clear()
    for (let k = 0; k < 120; k++) {
      r.loop.now?.step(DT, 0)
    }
    expect(Math.abs(ship.heading - was)).toBeLessThan(0.03)
  })

  test('who has lost his way is told it again, and a click on the corner pictures brings the thought at once all the same', () => {
    const r = out(ofSeed(0))
    const { landings, scene: { flight: { lens } } } = stayOf(r)
    const { wish } = (Reflect.get(landings, 'told') as unknown as { aims: { wish: { thinking: boolean; recall(): void } } }).aims
    const hints = new Hints(new Lore(), { mouse: false })
    const tick = (): void => {
      r.tick(DT)
      hints.step(DT, landings)
    }
    r.keys.add('KeyD').add('KeyW')
    for (let k = 0; k < 90; k++) {
      tick()
    }
    r.keys.delete('KeyD')
    const lost = (): boolean => landings.cues().some((k) => k.act === 'go' && k.x === lens.px)
    for (let k = 0; k < 60 * 40 && !(lost() && !wish.thinking && hints.cue?.act === 'go'); k++) {
      tick()
    }
    for (let k = 0; k < 30; k++) {
      tick()
    }
    expect([lost(), wish.thinking, hints.cue?.act]).toEqual([true, false, 'go'])
    wish.recall()
    tick()
    tick()
    expect([lost(), wish.thinking]).toEqual([true, true])
  }, 60000)
})
