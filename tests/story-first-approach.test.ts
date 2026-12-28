import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { Hints } from '../src/story/hints/hints'
import { canLand } from '../src/story/land/ground/groundWorld'
import { free, inside, stayOf } from './helpers/postRig'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'

const DT = 1 / 60
let leave: () => void = () => undefined
beforeAll(() => {
  leave = standInPage()
})
afterAll(() => leave())

/* A Story that has just begun, beside its first world, with the hints of the page. */
function fresh(asInTheGame = false): { r: Rig; hints: Hints; tick(): void } {
  const r = storyRig()
  expect(inside(r.journey).resume(keptAt(r), 0)).toBe(true)
  expect(r.until(() => free(r))).toBe(true)
  const { scene, finds } = stayOf(r)
  const { flight } = scene
  const { system } = flight
  const { cradle } = r.found
  const world = system.worlds.find((w) => w.moon < 0 && system.facts.planets[w.planet].slot === cradle.wet && canLand(rigPrepsOf(system)[w.id].prep)) ?? system.worlds.find((w) => w.moon < 0 && canLand(rigPrepsOf(system)[w.id].prep))
  if (world === undefined) {
    throw new Error('no ground')
  }
  if (asInTheGame) {
    flight.begin(scene.beacon?.starts(world) ?? world, r.screen.w, r.screen.h)
  } else {
    flight.berth(world, r.screen.w, r.screen.h)
  }
  const hints = new Hints(finds.lore, { mouse: false })
  let told = r.done.length
  return { r, hints, tick: () => {
    r.tick(DT)
    for (; told < r.done.length; told++) {
      hints.did(r.done[told])
    }
    if (r.loop.now !== null) {
      hints.step(DT, r.loop.now)
    }
  } }
}

/* Even numbers from 0 to 1 that are the same on every run. */
function dice(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

/* One who only taps, slowly, and knows nothing but what he sees: he turns her about toward the ring, taps W, and presses what a tip or a key shows him about a second after it came. Seconds until she falls to a ground, or null. */
function clumsy(seed: number, most: number, hand = 0.9, aim = 0.5): { fell: number | null; pressed: string[]; top: number } {
  const { r, hints, tick } = fresh(true)
  const roll = dice(seed)
  const { scene, landings } = stayOf(r)
  const { ship } = scene.flight
  const pressed: string[] = []
  let [next, up, t, sees, top] = [1.5, 0, 0, 0, 0]
  let was: string | undefined
  const tap = (code: string, s: number): void => {
    r.keys.add(code)
    r.press(code)
    pressed.push(code)
    up = t + s
    next = up + 0.15 + roll() * 0.5
  }
  while (t < most) {
    tick()
    t += DT
    top = Math.max(top, ship.speed)
    if (landings.land.phase === 'down') {
      return { fell: t, pressed, top }
    }
    if (t >= up) {
      r.keys.clear()
    }
    const act = hints.cue?.act
    sees = act === was ? sees + DT : 0
    was = act
    if (t < next) {
      continue
    }
    if (sees > 0.7 + roll() * 0.6 && (act === 'brake' || act === 'land')) {
      tap(act === 'brake' ? 'KeyS' : 'KeyE', 0.2 + roll() * 0.5)
      continue
    }
    const to = scene.beacon?.to
    const off = to == null ? 0 : Math.atan2(to.y - ship.y, to.x - ship.x) - ship.heading + (roll() - 0.5) * aim
    const turn = Math.atan2(Math.sin(off), Math.cos(off))
    if (Math.abs(turn) > 0.45) {
      tap(turn > 0 ? 'KeyD' : 'KeyA', 0.08 + roll() * 0.25)
    } else {
      tap('KeyW', 0.15 + roll() * hand)
    }
  }
  return { fell: null, pressed, top }
}

describe('the first approach', () => {
  test('a clumsy player who only taps, now long and now short, and aims badly gets down within a minute', () => {
    for (const seed of [970, 1, 2, 3]) {
      const { fell, pressed } = clumsy(seed, 60, 5, 2.4)
      expect(fell).not.toBeNull()
      expect(pressed.at(-1)).toBe('KeyE')
    }
  }, 60000)

  /* She flies past the ringed world, so many radii from its middle and so fast. */
  function past(radii: number, speed: number) {
    const all = fresh()
    const { scene, landings, finds } = stayOf(all.r)
    all.r.until(() => scene.beacon?.to != null)
    const w = scene.beacon?.to
    if (w == null) {
      throw new Error('no ring')
    }
    const { ship } = scene.flight
    Object.assign(ship, { x: w.x - w.r * 6, y: w.y + w.r * radii, vx: w.vx + speed, vy: w.vy, heading: 0 })
    const radiiOff = (): number => Math.hypot(ship.x - w.x, ship.y - w.y) / w.r
    return { ...all, ship, w, landings, finds, radiiOff }
  }

  /* He lies five radii off to each side of it, her nose anywhere, as the first flight begins. */
  function off(heading: number) {
    const all = past(0, 0)
    Object.assign(all.ship, { x: all.w.x - all.w.r * 5, y: all.w.y + all.w.r * 5, vx: all.w.vx, vy: all.w.vy, heading })
    return all
  }

  /* One who holds his keys for a second or two, W with every turn, and does what a tip shows. Seconds until she falls to a ground. */
  function heavy(seed: number, most: number): number | null {
    const { r, tick, hints, ship, w, landings } = off((seed % 7) - 3)
    const roll = dice(seed)
    let [up, next, sees] = [0, 0, 0]
    for (let t = 0; t < most; t += DT) {
      tick()
      if (landings.land.phase === 'down') {
        return t
      }
      if (t >= up) {
        r.keys.clear()
      }
      const act = hints.cue?.act
      const told = act === 'land' || act === 'brake'
      sees = told ? sees + DT : 0
      if (t < next) {
        continue
      }
      const turn = Math.sin(Math.atan2(w.y - ship.y, w.x - ship.x) - ship.heading)
      const back = Math.cos(Math.atan2(w.y - ship.y, w.x - ship.x) - ship.heading) < 0
      const codes = sees > 1 ? [act === 'land' ? 'KeyE' : 'KeyS'] : ['KeyW', ...(back || Math.abs(turn) > 0.45 ? [turn > 0 ? 'KeyD' : 'KeyA'] : [])]
      codes.forEach((code) => {
        r.keys.add(code)
        r.press(code)
      })
      up = t + 1 + roll()
      next = up + 0.2 + roll() * 0.5
    }
    return null
  }

  test('one who holds W and a turning key for a second or two at a time can steer her there', () => {
    const fell = [970, 11, 52, 903].map((seed) => heavy(seed, 90))
    expect(fell.filter((t) => t === null)).toEqual([])
  }, 120000)

  test('who holds W and a turning key is turned onto her course and comes there', () => {
    const { r, tick, landings } = off(0)
    r.keys.add('KeyW').add('KeyD')
    for (let t = 0; t < 20 && landings.place !== 'over'; t += DT) {
      tick()
    }
    expect(landings.place).toBe('over')
  }, 60000)

  test('who flies in rings, the turning key pressed anew as often as she stops and W only where she looks away, is told again how she is turned and then sent, and again; he has not learned it, and his wish is not silenced', () => {
    const { r, ship, w, tick, hints, finds } = off(0)
    const { turns } = stayOf(r).scene.flight.pilot
    const films: string[] = []
    const kinds: boolean[] = []
    for (let t = 0; t < 60; t += DT) {
      r.keys.clear()
      if (!turns.stands) {
        r.keys.add('KeyD')
      }
      if (Math.cos(Math.atan2(w.y - ship.y, w.x - ship.x) - ship.heading) < 0.5) {
        r.keys.add('KeyW')
      }
      tick()
      const film = hints.film?.act ?? ''
      if (film !== films.at(-1)) {
        films.push(film)
      }
      kinds.push(film === 'go')
    }
    expect(films).toEqual(['', 'go', '', 'go', ''])
    expect(kinds.findIndex((k) => k) * DT).toBeLessThan(15)
    expect(finds.lore.times('go')).toBe(0)
    expect(finds.lore.times('wish/ground')).toBe(1)
  }, 60000)

  test('E brings her down from three radii until he has stood on a ground, then only from over the world', () => {
    const near = past(0, 0)
    Object.assign(near.ship, { x: near.w.x + near.w.r * 2.8, y: near.w.y, vx: near.w.vx, vy: near.w.vy })
    near.tick()
    expect(near.landings.place).toBe('over')
    near.finds.lore.did('land')
    Object.assign(near.ship, { x: near.w.x + near.w.r * 2.8, y: near.w.y, vx: near.w.vx, vy: near.w.vy })
    near.tick()
    expect(near.landings.place).toBe('fly')
  })

  test('left alone beside any world, great or small, she rests where E still brings her down, after the first landing too', () => {
    const { r, ship, landings, finds } = past(0, 0)
    finds.lore.did('land')
    const { system } = stayOf(r).scene.flight
    const sizes = new Set<number>()
    for (const w of system.worlds.filter((k) => canLand(rigPrepsOf(system)[k.id].prep))) {
      Object.assign(ship, { x: w.x + w.r * 1.7, y: w.y, vx: w.vx, vy: w.vy })
      for (let k = 0; k < 600; k++) {
        r.tick(DT)
      }
      expect({ id: w.id, size: Math.round(w.r), place: landings.place, off: Math.hypot(ship.x - w.x, ship.y - w.y) / w.r }).toMatchObject({ place: 'over' })
      sizes.add(Math.round(w.r))
    }
    expect(sizes.size).toBeGreaterThan(1)
  }, 60000)

  test('nothing draws her to it: beyond the field of a world she goes straight on', () => {
    const { r, ship, w } = past(3.4, 40)
    const across = ship.vy - w.vy
    for (let k = 0; k < 60; k++) {
      r.tick(DT)
    }
    expect(Math.abs(ship.vy - w.vy - across)).toBeLessThan(4)
  })

  test('as she is about to fly past, S is told at once; who brakes has done it, and three times are enough', () => {
    const { r, tick, hints, ship, finds, radiiOff } = past(2, 130)
    let from: number | null = null
    for (let k = 0; k < 240 && from === null; k++) {
      tick()
      from = hints.cue?.act === 'brake' ? radiiOff() : null
    }
    expect(from).not.toBeNull()
    expect(from as number).toBeGreaterThan(3)
    const { speed } = ship
    r.keys.add('KeyS')
    for (let k = 0; k < 120; k++) {
      tick()
    }
    expect(ship.speed).toBeLessThan(speed * 0.4)
    expect(finds.lore.times('brake')).toBe(1)
  })

  test('who leaves it from rest is told nothing of braking', () => {
    const { r, tick, hints, ship, w, radiiOff } = past(0, 0)
    Object.assign(ship, { x: w.x + w.r * 2.1, y: w.y, vx: w.vx, vy: w.vy, heading: 0 })
    tick()
    r.keys.add('KeyW')
    let top = 0
    while (radiiOff() < 6.5) {
      tick()
      top = Math.max(top, Math.hypot(ship.vx - w.vx, ship.vy - w.vy))
      expect(hints.cue?.act).not.toBe('brake')
    }
    expect(top).toBeGreaterThan(40)
  }, 30000)

  test('who comes slowly is told nothing of braking', () => {
    const { tick, hints } = past(2, 40)
    for (let k = 0; k < 400; k++) {
      tick()
      expect(hints.cue?.act).not.toBe('brake')
    }
  }, 30000)
})
