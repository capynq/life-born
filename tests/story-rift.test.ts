import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Flight } from '../src/story/flight/flight'
import { Needs } from '../src/story/flight/needs'
import type { GlobeClient } from '../src/story/globes/globeClient'
import { gleamAt } from '../src/story/glint/glint'
import { GLEAM, TINY } from '../src/story/glint/glint.constants'
import { worldAt } from '../src/story/glint/oldWorld'
import { hangNow } from '../src/story/glint/onWorld'
import { beatAt, Rift } from '../src/story/glint/rift'
import { Finds, noFinds } from '../src/story/hands/finds'
import { placeOf } from '../src/story/land/spot'
import { wreckWorldOf } from '../src/story/play/wreckWorld'
import { ARRIVE } from '../src/story/start/start.constants'
import { moveWorlds } from '../src/story/system/storySystem'
import { withCleft } from '../src/story/yonder/cleftWorld'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const { frame, seed } = openAge600()
const found = firstStar(frame, seed)
const STEPS = 1600
const SINCE = 600

function sky(eye = true) {
  const flight = new Flight(flownSystem(found), new Needs())
  if (eye) {
    flight.needs.grown.grow('eye')
  }
  const finds = new Finds(withCleft(noFinds(wreckWorldOf(flight.system, found.cradle)), flight.system, SINCE))
  const world = worldAt(flight.system, finds.rift)!
  const asked: number[] = []
  const globes = {
    turnOf: () => 0,
    world: (id: number, r: number) => {
      asked.push(id)
      return { r, size: 2 * r, made: true, cells: new Uint32Array(4 * r * r).fill(0xff336699) }
    },
  } as unknown as GlobeClient
  const { slot, moon } = finds.rift!
  flight.restore({ t: 0, by: { slot, moon }, x: world.r * 2, y: world.r * 0.6, vx: 0, vy: 0, heading: 0 }, 720, 450)
  const ports = { flight, globes, finds, since: SINCE, calm: false }
  const rift = new Rift(ports)
  const lit = (t: number): number => {
    const p = new Screen()
    p.size(720, 450, false)
    flight.t = t
    rift.paint(p)
    return p.px32.reduce((n, c) => n + (c === 0xff000000 ? 0 : 1), 0)
  }
  return { flight, finds, rift, world, asked, lit, ports }
}

/* The time of the strongest beat. */
const TOP = Array.from({ length: STEPS }, (_, k) => (k / STEPS) * GLEAM.every).reduce((a, b) => (beatAt(b) > beatAt(a) ? b : a))

test('two soft beats, as rare as the gleam of the old ship and never with it', () => {
  const ts = Array.from({ length: STEPS }, (_, k) => (k / STEPS) * GLEAM.every)
  const all = ts.map(beatAt)
  expect(Math.max(...all)).toBeGreaterThan(0.9)
  expect(all.filter((a) => a > 0.02).length / all.length).toBeLessThan(0.25)
  expect(all.filter((a, k) => k > 0 && k < STEPS - 1 && a > 0.1 && a > all[k - 1] && a >= all[k + 1]).length).toBe(2)
  expect(ts.filter((t) => beatAt(t) > 0 && gleamAt(t) > 0)).toEqual([])
  expect(Math.max(...all.slice(1).map((a, k) => Math.abs(a - all[k])))).toBeLessThan(0.05)
})

describe('the light in the cleft', () => {
  test('is seen once she has her eye, and no more when the lump is hers', () => {
    const { flight, rift, lit } = sky()
    rift.step()
    expect(lit(TOP)).toBeGreaterThan(8)
    expect(lit(0)).toBe(0)
    flight.needs.grown.pieces.push('gleam')
    expect(lit(TOP)).toBe(0)
    const blind = sky(false)
    blind.rift.step()
    expect(blind.lit(TOP)).toBe(0)
  })

  test('has its place when she comes to the star, toward her, whenever and from wherever it is looked at', () => {
    const { finds, rift, world, ports, flight, lit } = sky()
    const { slot, moon, spot } = finds.rift!
    moveWorlds(flight.system, ARRIVE.lastsS)
    flight.t = ARRIVE.lastsS
    const at = placeOf(hangNow(ports, world), spot)
    expect([at.front, Math.hypot(at.x, at.y) < 0.6]).toEqual([true, true])
    expect(finds.spotOn(slot, moon)).toBe(spot)
    const was = finds.state
    lit(TOP + GLEAM.every * 40)
    rift.step()
    rift.face(0)
    expect(finds.state).toEqual(was)
    const all = (): (number | undefined)[] => flight.system.worlds.map((w) => {
      const place = { slot: flight.system.facts.planets[w.planet].slot, moon: w.moon, south: false, spot: -1 }
      return withCleft({ ...noFinds({ slot: 99, moon: -1, spot: -1 }), cleft: place }, flight.system, SINCE).cleft?.spot
    })
    const first = all()
    expect(first).toContain(spot)
    for (const t of [0, 700, 5000]) {
      moveWorlds(flight.system, t)
      expect(flight.system.worlds.map((_, k) => {
        moveWorlds(flight.system, t)
        return all()[k]
      })).toEqual(first)
    }
  })

  test('its world is seen in the empty socket once it was near', () => {
    const { rift, asked, world } = sky()
    expect(rift.face(0)).toBeNull()
    expect(asked).toEqual([])
    rift.step()
    expect(rift.face(0)?.r).toBe(TINY)
    expect(rift.face(1)?.r).toBe(TINY)
    expect(asked).toEqual([world.id])
  })

  test('and in it still after a pause, if her scanner has told of that world', () => {
    const { finds, rift, ports } = sky()
    const { slot, moon } = finds.rift!
    finds.scan(slot, moon)
    expect(new Rift({ ...ports, finds: new Finds(finds.state) }).face(0)?.r).toBe(TINY)
    expect(rift.face(0)?.r).toBe(TINY)
  })

  test('nothing where a star has none', () => {
    const { flight, ports } = sky()
    const none = new Rift({ ...ports, flight, finds: new Finds(noFinds(null)) })
    none.step()
    expect(none.face(0)).toBeNull()
  })
})
