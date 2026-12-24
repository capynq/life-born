import { beforeEach, describe, expect, test } from 'bun:test'
import { VisualClock } from '../src/app/visualClock'
import { MARK_IN_S, MARK_OUT_S, MARK_WAIT_S, OUT_OF_SIGHT_S, STALL_S } from '../src/render/way/way.constants'
import { TrafficWay, type LiveLink } from '../src/render/way/trafficWay'
import { wayClock } from '../src/render/way/wayClock'
import { rungOffset } from '../src/render/worldTraffic'
import { NO_TRAFFIC, planWorldTraffic, type TrafficLink, type TrafficPlan } from '../src/render/worldTrafficPlan'
import { worldHistory } from './helpers/worldHistory'

/* LB-142: carts, boats and aircraft keep their way from one plan of a world to the next. */
const plans = worldHistory(3, 50, 317).map((map) => planWorldTraffic(map, { ended: false, busy: 1 }))
const FPS = 60
const UNIT = 1 / 4294967296
/* The angle a globe of radius 120 carries a second. */
const TURN = 1 / 120

let year = 0
let wall = 0
let angle = 0
const frame = (dt = 1 / FPS, still = false, runs = true): void => {
  year += runs ? 1 : 0
  wall += dt
  angle += runs ? Math.min(dt, 0.25) * TURN : 0
  wayClock.step(year, wall, still)
}

/* Where each mark that can be seen is on its way, from the end with the lower cell, and how much of it is there. */
function marksOf(way: TrafficWay): Map<string, { at: number; there: number; arc: number }> {
  const out = new Map<string, { at: number; there: number; arc: number }>()
  const note = (kind: string, live: LiveLink): void => {
    const { link, base, rate, there } = live
    there.forEach((share, k) => {
      if (share > 0) {
        const p = (((link.seed * UNIT + base + angle * rate + rungOffset(k, 8)) % 1) + 1) % 1
        const forth = ((k & 1) === 0) === link.a < link.b
        out.set(`${kind}${Math.min(link.a, link.b)}-${Math.max(link.a, link.b)}-${link.lane}-${k}`, { at: forth ? p : 1 - p, there: share, arc: link.arc })
      }
    })
  }
  way.roads.forEach((live) => note('road', live))
  way.air.forEach((live) => note('air', live))
  return out
}

beforeEach(() => frame())

describe('the marks on the ways between two plans', () => {
  test('none jumps, appears or goes in one frame, over a whole real history and at a fast clock', () => {
    for (const frames of [90, 6]) {
      const way = new TrafficWay()
      frame()
      way.follow(plans[0], angle)
      let last = marksOf(way)
      let seen = 0
      let gone = 0
      let [leap, shows, goes] = [0, 0, 0]
      for (const plan of plans) {
        for (let f = 0; f < frames; f++) {
          frame()
          way.follow(plan, angle)
          const now = marksOf(way)
          for (const [key, mark] of now) {
            const was = last.get(key)
            const far = Math.abs(mark.at - (was?.at ?? mark.at))
            leap = Math.max(leap, Math.min(far, 1 - far) * mark.arc)
            shows = Math.max(shows, Math.abs(mark.there - (was?.there ?? 0)))
            seen += was === undefined ? 1 : 0
          }
          for (const [key, was] of last) {
            if (!now.has(key)) {
              gone++
              goes = Math.max(goes, was.there)
            }
          }
          last = now
        }
        if (frames === 90) {
          expect(way.moving).toBe(false)
          expect(last.size).toBe(plan.total)
          expect([...last.values()].every((mark) => mark.there === 1)).toBe(true)
        }
      }
      expect(leap).toBeLessThan((25 * TURN) / FPS)
      expect(shows).toBeLessThanOrEqual(1 / FPS / MARK_IN_S + 1e-6)
      expect(goes).toBeLessThanOrEqual(1 / FPS / MARK_OUT_S + 1e-6)
      expect(seen).toBeGreaterThan(50)
      expect(gone).toBeGreaterThan(50)
    }
  }, 60_000)

  test('a way whose towns change places in the plan keeps its marks where they are', () => {
    const plan = plans.reduce((a, b) => (b.air.length > a.air.length ? b : a))
    const turned = (l: TrafficLink): TrafficLink => ({ ...l, a: l.b, b: l.a, da: l.db, db: l.da, seed: l.seed ^ 0x5a5a })
    const way = new TrafficWay()
    frame()
    way.follow(plan, angle)
    const before = marksOf(way)
    way.follow({ ...plan, links: plan.links.map(turned), air: plan.air.map(turned) }, angle)
    const after = marksOf(way)
    expect(after.size).toBe(before.size)
    for (const [key, mark] of after) {
      expect(mark.at).toBeCloseTo(before.get(key)?.at ?? -1, 9)
    }
  })

  test('new ones wait for their road, and all is done within a second', () => {
    expect(MARK_WAIT_S + MARK_IN_S).toBeLessThanOrEqual(1)
    expect(MARK_OUT_S).toBeLessThanOrEqual(1)
    const way = new TrafficWay()
    const { rec } = plans[0]
    way.follow({ ...NO_TRAFFIC, rec }, angle)
    const busy = plans[plans.length - 1]
    for (let k = 0; k < 0.5 * FPS; k++) {
      frame()
      way.follow(busy, angle)
    }
    expect(marksOf(way).size).toBe(0)
    for (let k = 0; k < 0.6 * FPS; k++) {
      frame()
      way.follow(busy, angle)
    }
    expect(marksOf(way).size).toBe(busy.total)
    expect(way.moving).toBe(false)
  })

  test('stands under pause; a plan that lands then, after time away, of another record or under reduced motion is shown as it is', () => {
    const [from, to] = [plans[100], plans[200]]
    const set = (way: TrafficWay, plan: TrafficPlan): void => {
      expect(way.moving).toBe(false)
      expect(marksOf(way).size).toBe(plan.total)
    }
    const started = (): TrafficWay => {
      const way = new TrafficWay()
      frame()
      way.follow(from, angle)
      set(way, from)
      return way
    }
    const held = started()
    for (let k = 0; k < 20; k++) {
      frame()
      held.follow(to, angle)
    }
    const part = marksOf(held)
    for (let k = 0; k < 60; k++) {
      frame(1 / FPS, false, false)
      held.follow(to, angle)
    }
    expect(held.moving).toBe(true)
    expect(marksOf(held)).toEqual(part)
    const paused = started()
    for (let k = 0; k < 30; k++) {
      frame(1 / FPS, false, false)
      paused.follow(from, angle)
    }
    paused.follow(to, angle)
    set(paused, to)
    const stopping = started()
    frame()
    stopping.follow(to, angle)
    for (let k = 0; k < 30; k++) {
      frame(1 / FPS, false, false)
      stopping.follow(to, angle)
    }
    set(stopping, to)
    const away = started()
    frame(OUT_OF_SIGHT_S + 60)
    away.follow(to, angle)
    set(away, to)
    const other = started()
    frame()
    other.follow({ ...to, rec: 99 }, angle)
    set(other, to)
    const still = started()
    frame(1 / FPS, true)
    still.follow(to, angle)
    set(still, to)
  })

  const eras = plans.findIndex((p, k) => k > 0 && k + 1 < plans.length && p.era !== plans[k - 1].era && p.links.length > 5 && plans[k - 1].links.length > 5)
  /* A way that has been through a change of speed, so its marks no longer stand where the angle alone would put them. */
  const throughAnEra = (): TrafficWay => {
    const way = new TrafficWay()
    for (const plan of [plans[eras - 1], plans[eras]]) {
      for (let k = 0; k < 10 * FPS; k++) {
        frame()
        way.follow(plan, angle)
      }
    }
    expect(way.moving).toBe(false)
    expect(way.roads.filter((live) => Math.abs(live.base) > 0.01).length).toBeGreaterThan(5)
    return way
  }
  const faster: TrafficPlan = { ...plans[eras + 1], era: plans[eras - 1].era }
  const land: Record<string, (way: TrafficWay, to: TrafficPlan) => void> = {
    'under pause': (way, to) => {
      for (let k = 0; k < 30; k++) {
        frame(1 / FPS, false, false)
        way.follow(plans[eras], angle)
      }
      way.follow(to, angle)
    },
    'as the clock stops': (way, to) => {
      way.follow(to, angle)
      for (let k = 0; k < 30; k++) {
        frame(1 / FPS, false, false)
        way.follow(to, angle)
      }
    },
    'under reduced motion': (way, to) => {
      frame(0, true)
      way.follow(to, angle)
    },
  }
  for (const [when, lands] of Object.entries(land)) {
    test(`a plan that lands ${when} moves no mark on a way that is still there, at the same speed or another`, () => {
      for (const to of [plans[eras + 1], faster]) {
        const way = throughAnEra()
        const before = marksOf(way)
        lands(way, to)
        const after = marksOf(way)
        expect(way.moving).toBe(false)
        expect(after.size).toBe(to.total)
        expect([...after.values()].every((mark) => mark.there === 1)).toBe(true)
        const kept = [...after].filter(([key]) => before.has(key))
        expect(kept.length).toBeGreaterThan(5)
        for (const [key, mark] of kept) {
          const far = Math.abs(mark.at - (before.get(key)?.at ?? -1))
          expect(Math.min(far, 1 - far)).toBeLessThan(1e-6)
        }
      }
    })
  }

  test('a late frame of a world that runs is no pause: a change waits for it and then eases', () => {
    const visual = new VisualClock()
    let played = 1000
    const tick = (rate: number, late: boolean): void => {
      played += late ? 0 : rate / FPS
      wall += 1 / FPS
      wayClock.step(visual.step({ epochTime: played, speed: rate, paceScale: 1 }, played, wall * 1000), wall, false, rate)
    }
    const [from, to] = [plans[100], plans[200]]
    const way = new TrafficWay()
    tick(0.25, false)
    way.follow(from, angle)
    tick(0.25, false)
    way.follow(to, angle)
    for (let k = 0; k < 0.6 * FPS; k++) {
      tick(0.25, true)
      way.follow(to, angle)
      expect(wayClock.stands).toBe(false)
      expect(way.moving).toBe(true)
    }
    tick(0.25, false)
    way.follow(to, angle)
    expect(way.moving).toBe(true)
    for (let k = 0; k < STALL_S * FPS + 1; k++) {
      tick(0.25, true)
    }
    expect(wayClock.stands).toBe(true)
    tick(0.25, false)
    expect(wayClock.stands).toBe(false)
    for (let k = 0; k < 12; k++) {
      tick(0, true)
    }
    expect(wayClock.stands).toBe(true)
  })
})
