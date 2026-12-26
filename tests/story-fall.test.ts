import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { StoryState } from '../src/story/keep/storyState'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { canLand } from '../src/story/land/ground/groundWorld'
import type { LandScene } from '../src/story/land/landScene'
import type { World } from '../src/story/system/storySystem'
import { plainSheet, roundOf, type Round } from './helpers/roundOf'
import { KNOT, THREAD } from '../src/story/trail/trail.constants'
import { withWorker, type SlowWorker } from './helpers/storyGround'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'

/* As a screen of 120 hertz shows it: one step a frame. */
const FRAME = 1 / 120

/* So many cells the disc may move or grow from one frame to the next. */
const SMOOTH = 3

/* After so many asks a picture of another size is there. */
const LATE = 9

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

interface Flown {
  r: Rig
  w: World
  land: LandScene
  /* Time goes on, and nobody looks. */
  pass(): void
  /* One frame, and the disc as it is seen on it. */
  frame(): Round | null
}

/* She hangs over the first world one can land on, `aside` of its middle in its radii. */
function over(worker: () => SlowWorker, aside: number, calm = false): Flown {
  const seen = { id: -1, asked: 0, shown: 0 }
  const sheets = new Map<number, ReturnType<typeof plainSheet>>()
  const sheetOf = (r: number): ReturnType<typeof plainSheet> => sheets.get(r) ?? sheets.set(r, plainSheet(r)).get(r)!
  const rig = storyRig(calm, {
    world: (id: number, r: number) => {
      if (id !== seen.id) {
        return null
      }
      const wanted = Math.round(r)
      seen.asked = wanted === seen.shown ? 0 : seen.asked + 1
      if (seen.shown === 0 || seen.asked > LATE) {
        seen.shown = wanted
      }
      return sheetOf(seen.shown)
    },
  })
  const journey = rig.journey as unknown as { resume(story: StoryState, lastsS: number): boolean }
  expect(journey.resume(keptAt(rig), 0)).toBe(true)
  expect(rig.until(() => rig.journey.stay !== null && rig.loop.now === rig.journey.stay.landings)).toBe(true)
  const landings = rig.journey.stay!.landings
  const { flight } = landings
  const preps = rigPrepsOf(flight.system)
  const w = flight.system.worlds.find((one) => canLand(preps[one.id].prep))!
  seen.id = w.id
  Object.assign(flight.ship, { x: w.x + w.r * aside, y: w.y, vx: w.vx, vy: w.vy })
  const pass = (): void => {
    worker().answer()
    rig.tick(1 / 20)
  }
  const frame = (): Round | null => {
    worker().answer()
    rig.tick(FRAME)
    return roundOf(rig.screen)
  }
  for (let k = 0; k < 900; k++) {
    worker().answer()
    flight.step(1 / 60, { ...rig.input, down: () => 0, click: () => false } as never, 720, 450)
    Object.assign(flight.ship, { x: w.x + w.r * aside, y: w.y, vx: w.vx, vy: w.vy })
  }
  return { r: rig, w, land: landings.land, pass, frame }
}

function click({ r, w }: Flown, u: number, v: number): void {
  const { lens } = r.journey.stay!.landings.flight
  Object.assign(r.input, { mx: lens.x(w.x + u * w.r), my: lens.y(w.y + v * w.r), clicked: true, seen: false })
}

/* The greatest step of the disc between two frames, in cells: of its middle or its radius. */
function leapOf(rounds: readonly (Round | null)[]): number {
  let most = 0
  for (let k = 1; k < rounds.length; k++) {
    const [a, b] = [rounds[k - 1], rounds[k]]
    if (a === null || b === null) {
      return Infinity
    }
    most = Math.max(most, Math.hypot(a.x - b.x, a.y - b.y), Math.abs(a.r - b.r))
  }
  return most
}

const many = (n: number, frame: () => Round | null): (Round | null)[] => Array.from({ length: n }, frame)

/* Down to the ground, and out again until the disc is seen whole. */
function thereAndBack(f: Flown): void {
  for (let k = 0; k < 400 && f.land.way.q < 1; k++) {
    f.pass()
  }
  expect(f.land.way.q).toBe(1)
  f.land.phase = 'up'
  for (let k = 0; k < 400 && f.land.way.q > 0.1; k++) {
    f.pass()
  }
  expect(f.land.phase).toBe('up')
}

describe('the world she comes down on', () => {
  test('goes on without a jump over the click and the change of its picture', () => {
    withWorker((worker) => {
      for (const aside of [0.4, 1.4]) {
        const f = over(worker, aside)
        const before = many(10, f.frame)
        click(f, -0.3, 0.2)
        const rounds = [...before, ...many(40, f.frame)]
        expect(f.land.phase).toBe('down')
        expect(leapOf(rounds)).toBeLessThan(SMOOTH)
      }
    })
  })

  test('goes on without a jump on the way up, and at the next click elsewhere', () => {
    withWorker((worker) => {
      const f = over(worker, 0.4)
      many(3, f.frame)
      click(f, -0.3, 0.2)
      f.frame()
      thereAndBack(f)
      const up = many(260, f.frame)
      expect(f.land.phase).toBe('none')
      expect(leapOf(up)).toBeLessThan(SMOOTH)
      click(f, 0.5, -0.4)
      expect(leapOf([...up.slice(-1), ...many(40, f.frame)])).toBeLessThan(SMOOTH)
      expect(f.land.phase).toBe('down')
    })
  })

  test('goes on without a jump when she turns back before she is down', () => {
    withWorker((worker) => {
      const f = over(worker, 0.4)
      many(3, f.frame)
      click(f, -0.3, 0.2)
      const rounds = many(1, f.frame)
      f.r.press('ShiftLeft')
      f.r.keys.add('ShiftLeft')
      rounds.push(...many(80, f.frame))
      f.r.keys.clear()
      for (let k = 0; k < 400 && f.land.phase === 'up'; k++) {
        rounds.push(f.frame())
      }
      rounds.push(...many(20, f.frame))
      expect(f.land.phase).toBe('none')
      expect(leapOf(rounds)).toBeLessThan(SMOOTH)
    })
  })
})

/* How much of the picture one thing makes: the picture with it against the one without. */
function shareOf({ r, land }: Flown, set: (on: boolean) => void): number {
  const { screen } = r
  set(false)
  land.paint(screen, 0)
  const bare = screen.px.slice()
  set(true)
  land.paint(screen, 0)
  return bare.reduce((sum, v, k) => sum + Math.abs(v - screen.px[k]), 0)
}

/* That share on every frame of the way down as far as `q`, and its greatest step and its last one against the most there was. */
function passing(f: Flown, q: number, set: (on: boolean) => void): { shares: number[]; leap: number; last: number } {
  click(f, -0.3, 0.2)
  f.frame()
  const shares = [shareOf(f, set)]
  for (let k = 0; k < 700 && f.land.way.q < q; k++) {
    f.frame()
    shares.push(shareOf(f, set))
  }
  expect(f.land.way.q).toBeGreaterThanOrEqual(q)
  const most = Math.max(...shares)
  return { shares, leap: Math.max(...shares.slice(1).map((v, k) => Math.abs(v - shares[k]))) / most, last: (shares.filter((v) => v > 0).at(-1) ?? 0) / most }
}

/* The most a thing may lose of itself between two frames, and the most that may be left of it on the last one. */
const PASSES = 0.12
const LEFT = 0.03

describe('what is seen beside the world', () => {
  test('the crack in her window passes little by little', () => {
    withWorker((worker) => {
      const f = over(worker, 0.4)
      const { window: pane } = f.r.needs.shown
      const { shares, leap, last } = passing(f, 0.34, (on) => pane.put(on ? 0.3 : 1))
      expect(shares[0]).toBeGreaterThan(0)
      expect(shares.at(-1)).toBe(0)
      expect(leap).toBeLessThan(PASSES)
      expect(last).toBeLessThan(LEFT)
    })
  }, 30000)

  test('what hangs before the disc passes little by little', () => {
    withWorker((worker) => {
      const f = over(worker, 0.4)
      const { trail, ship } = f.r.journey.stay!.landings.flight
      for (let k = 0; k < 60; k++) {
        trail.bit(ship.x + ((k % 10) - 5) * 5, ship.y + (Math.floor(k / 10) - 3) * 5, 0, 0, 1000, 1, 2)
      }
      const { life } = trail
      const { shares, leap, last } = passing(f, 0.42, (on) => life.forEach((v, n) => { life[n] = on ? Math.abs(v) : -Math.abs(v) }))
      expect(shares[0]).toBeGreaterThan(0)
      expect(shares.at(-1)).toBe(0)
      expect(leap).toBeLessThan(PASSES)
      expect(last).toBeLessThan(LEFT)
    })
  }, 30000)

  test('her trail of the way down is no more when she comes up again', () => {
    withWorker((worker) => {
      const f = over(worker, 0.4)
      const { trail, ship } = f.r.journey.stay!.landings.flight
      click(f, -0.3, 0.2)
      trail.knot(ship.x, ship.y, 0, 0, 1, 0, 1)
      const at = trail.knotAt(0)
      thereAndBack(f)
      expect(trail.knots[at + KNOT.age]).toBeGreaterThan(THREAD.life)
    })
  })

  test('with less motion her way is spent while it grows dark', () => {
    withWorker((worker) => {
      const f = over(worker, 0.4, true)
      click(f, -0.3, 0.2)
      for (let k = 0; k < 400 && f.land.way.dusk < 0.6; k++) {
        f.frame()
      }
      const { q, dusk, rush } = f.land.way
      expect([q, dusk >= 0.6]).toEqual([0, true])
      expect(rush).toBeLessThan(0.2)
    })
  })
})
