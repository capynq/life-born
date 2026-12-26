import { describe, expect, test } from 'bun:test'
import type { WorldRow } from '../src/app/worldWatch'
import { CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS, CIV_SHIP_COLUMNS } from '../src/features/civs/frame'
import { Input } from '../src/story/flight/input'
import { KEYS } from '../src/story/flight/keys.constants'
import { Aboard, type Next } from '../src/story/land/aboard/aboard'
import { SLEEP } from '../src/story/land/aboard/aboard.constants'
import { Sleep } from '../src/story/land/aboard/sleep'
import { NO_HAND, readHand, type Hand } from '../src/story/land/aboard/steer/hand'
import { glanceOf } from '../src/story/land/aboard/steer/glance'
import { NearOmens } from '../src/story/land/aboard/steer/nearOmens'
import { SIGN } from '../src/story/land/aboard/steer/paint/panel.constants'
import { besideHer } from '../src/story/land/aboard/steer/paint/wokenSign'
import { AGE, ageOfEra, HERE, type Night, type Omen } from '../src/story/land/aboard/steer/night'
import { COUNT, ENDS, FASTEST, GLANCE, LIE, NEARS, PACE, PACES, WOKEN } from '../src/story/land/aboard/steer/steer.constants'
import { Years, yearsTold } from '../src/story/land/aboard/steer/years'
import type { News } from '../src/story/land/ports'
import type { Will } from '../src/story/land/will'
import { CIV_AT, COLONY_AT, SHIP_AT } from '../src/story/play/play.constants'
import { NightNews, type Sky } from '../src/story/play/night/nightNews'
import { Tempo } from '../src/story/start/tempo'
import { STAGE } from '../src/systems/civ/config'
import { advance } from '../src/systems/civ/loop'
import { buildWorld, classById } from '../src/systems/world/classes'
import { ERA } from '../src/systems/world/config'
import { createRun } from '../src/systems/world/run'
import { advanceWorld } from '../src/systems/world/tick'
import { Rising } from '../src/story/village/rising'
import type { People } from '../src/story/village/village'
import { FALL, farming, landing, peopleWith, quietNews, withWorker } from './helpers/storyGround'

const STEP = 0.05
const will = (extra: Partial<Will> = {}): Will => ({ x: 0, y: 0, keys: false, click: null, held: false, act: false, rest: false, rise: false, ...extra })
const night = (at: number, omens: readonly Omen[] = [], near = 0): Night => ({ age: { at, near }, omens, hot: null, end: null })
const omen = (what: Omen['what'], grave: boolean, extra: Partial<Omen> = {}): Omen => ({ what, key: what, slot: HERE, grave, ...extra })
const at = (age: number, omens: readonly Omen[] = []): News => quietNews({ night: night(age, omens) })

/* He lies and the years run, the key let go. */
function asleep(first = at(AGE.village)) {
  const ran: [number | null, number | undefined][] = []
  const sleep = new Sleep((year, rate) => void ran.push([year, rate]))
  const go = (s: number, w = will(), n = first, hand: Partial<Hand> = {}): void => {
    for (let t = 0; t < s; t += STEP) {
      sleep.step(STEP, w, false, n, t === 0 ? { ...NO_HAND, ...hand } : NO_HAND)
    }
  }
  go(STEP, will({ act: true, rest: true }))
  go(LIE.s, will({ rest: true }))
  go(SLEEP.falls)
  expect(sleep.asleep).toBe(true)
  return { sleep, ran, go }
}

describe('lying down', () => {
  test('takes a key held till the ring is full; let go before, it sinks and he stays awake', () => {
    const sleep = new Sleep(() => undefined)
    const step = (w: Will): void => sleep.step(STEP, w, false, at(AGE.bare))
    step(will({ act: true, rest: true }))
    for (let k = 0; k < 7; k++) {
      step(will({ rest: true }))
    }
    expect(sleep.ring).toBeGreaterThan(0.5)
    expect(sleep.lying).toBe(true)
    for (let k = 0; k < 20; k++) {
      step(will())
    }
    expect([sleep.ring, sleep.lying, sleep.held]).toEqual([0, false, false])
  })

  test('each key that wakes is fresh; one that is down since before says nothing', () => {
    const keys = new Set<string>()
    const fresh = new Set<string>()
    const input: Input = Object.assign(Object.create(Input.prototype), { fresh, keys })
    for (const key of [...KEYS.hop, ...KEYS.hand]) {
      keys.add(key)
      expect(readHand(input).wake).toBe(false)
      fresh.add(key)
      expect(readHand(input).wake).toBe(true)
      expect(readHand(input).wake).toBe(false)
    }
  })

  test('the press that wakes him does nothing else, however long it is held', () => {
    const board = new Aboard(() => undefined, true)
    const nowhere = { ship: false, mark: false, smoke: false, out: false }
    const news = at(AGE.bare)
    const next: (Next | null)[] = []
    const go = (s: number, w: Will, hand = NO_HAND): void => {
      for (let t = 0; t < s; t += STEP) {
        next.push(board.step(STEP, w, nowhere, news, t === 0 ? hand : NO_HAND))
      }
    }
    board.enter()
    go(STEP, will())
    go(STEP, will({ act: true, rest: true }))
    go(5, will({ rest: true }))
    expect(board.sleep.asleep).toBe(true)
    go(3, will({ rest: true }), { ...NO_HAND, wake: true })
    expect(board.sleep.held).toBe(false)
    expect(board.sleep.ring).toBe(0)
    expect(next.every((k) => k === null)).toBe(true)
    go(STEP, will())
    go(STEP, will({ act: true, rest: true }))
    expect(board.sleep.lying).toBe(true)
  })
})

/* He is aboard the ship of a real landing, and each step ends as the page ends it. */
function aboard(worker: Parameters<typeof landing>[0]) {
  const { scene, input, says, desk, go: run } = landing(worker)
  const { fresh, keys } = input as unknown as Record<'fresh' | 'keys', Set<string>>
  Object.assign(input, { told: [], stale: new Set(), place: '' })
  const { board, board: { sleep, steering } } = scene
  const go = (s: number, until = (): boolean => false): void => {
    for (let t = 0; t < s && !until(); t += STEP) {
      desk.answer()
      scene.step(STEP)
      input.lapse(sleep.held ? 'asleep' : scene.phase)
    }
  }
  const down = (code: string): void => {
    keys.add(code)
    fresh.add(code)
  }
  const up = (): void => keys.clear()
  const lie = (): void => {
    down('Space')
    go(2, () => sleep.held)
    up()
    go(SLEEP.falls + 0.5)
    expect(sleep.asleep).toBe(true)
  }
  const enter = (): void => {
    scene.phase = 'aboard'
    board.enter()
    go(0.5)
  }
  run(40, () => scene.phase === 'foot')
  enter()
  /* What the page tells from now on, and he has heard it. */
  const tell = (news: News): void => {
    says.news = news
    go(STEP)
  }
  return { scene, says, board, sleep, steering, go, down, up, lie, enter, tell, run }
}
const inVillage = (year = 100): News => ({ ...at(AGE.village), year })
const inKingdom = (year = 4100): News => ({ ...at(AGE.kingdom), year })

describe('a press from before he lay', () => {
  test('is no word to the sleep that follows; one made in it wakes him and does nothing else', () => {
    withWorker((worker) => {
      const { scene, sleep, go, down, up } = aboard(worker)
      down('Space')
      go(0.3)
      down('KeyE')
      go(2, () => sleep.held)
      up()
      go(3)
      expect([sleep.held, sleep.asleep, scene.phase]).toEqual([true, true, 'aboard'])
      down('KeyE')
      go(3)
      expect([sleep.held, scene.phase]).toEqual([false, 'aboard'])
    })
  }, 30_000)
})

describe('just after something woke him', () => {
  for (const code of ['KeyD', 'KeyA', 'KeyW', 'KeyE'] as const) {
    test(`${code}, pressed for the sleep, does nothing, held on or not; pressed anew it counts`, () => {
      withWorker((worker) => {
        const { scene, sleep, go, down, up, lie, tell } = aboard(worker)
        tell(inVillage())
        for (const long of [0.1, 3]) {
          lie()
          tell(inKingdom())
          expect(sleep.woke?.what).toBe('age')
          down(code)
          go(long)
          up()
          go(3)
          expect([sleep.held, scene.phase]).toEqual([false, 'aboard'])
          tell(inVillage())
        }
        down(code)
        go(3, () => scene.phase !== 'aboard')
        expect(scene.phase).toBe(code === 'KeyE' ? 'set' : 'low')
      })
    }, 30_000)
  }

  test('Space tapped does nothing, and held it lies him down once keys count again', () => {
    withWorker((worker) => {
      const { sleep, go, down, up, lie, tell } = aboard(worker)
      tell(inVillage())
      lie()
      tell(inKingdom())
      down('Space')
      go(0.2)
      up()
      go(2)
      expect([sleep.held, sleep.ring]).toEqual([false, 0])
      tell(inVillage())
      lie()
      tell(inKingdom())
      go(0.2)
      down('Space')
      go(0.4)
      expect(sleep.ring).toBe(0)
      go(WOKEN.slow - 0.4 + LIE.s / 2)
      expect(sleep.lying).toBe(true)
      go(LIE.s)
      expect(sleep.held).toBe(true)
      down('KeyE')
      go(2)
      expect([sleep.held, sleep.ring]).toEqual([false, 0])
    })
  }, 30_000)

  test('a held Shift takes her up, and asleep it does nothing', () => {
    withWorker((worker) => {
      const { scene, sleep, go, down, up, lie, tell } = aboard(worker)
      tell(inVillage())
      lie()
      down('ShiftLeft')
      go(1.5)
      expect([sleep.held, scene.leave.share]).toEqual([true, 0])
      tell(inKingdom())
      go(1.5)
      expect(scene.phase).toBe('aboard')
      up()
      down('ShiftLeft')
      go(1)
      expect(scene.board.chosen === 'rise' || scene.phase === 'up').toBe(true)
    })
  }, 30_000)
})

describe('what is told of a sleep', () => {
  const seen = ({ sign, years }: Aboard['steering']) => [sign.left, years.share > 0]

  test('goes when he climbs out or takes off, and does not come back', () => {
    withWorker((worker) => {
      for (const code of ['KeyE', 'ShiftLeft'] as const) {
        const { scene, steering, go, down, up, lie, enter, tell } = aboard(worker)
        tell(inVillage())
        lie()
        tell(inKingdom())
        go(1.5)
        expect([code, ...seen(steering)]).toEqual([code, true, true])
        down(code)
        go(3, () => scene.phase !== 'aboard')
        up()
        go(COUNT.fades + 0.1)
        expect([code, ...seen(steering)]).toEqual([code, false, false])
        if (code === 'KeyE') {
          go(20, () => scene.phase === 'foot')
          enter()
        } else {
          go(30, () => scene.phase === 'none')
          scene.begin(FALL)
          go(40, () => scene.phase === 'foot')
          enter()
        }
        go(1)
        expect([code, ...seen(steering)]).toEqual([code, false, false])
      }
    })
  }, 60_000)

  test('of a world he lost is not told on the next one', () => {
    withWorker((worker) => {
      const { scene, steering, go, lie, enter, tell, says } = aboard(worker)
      tell(inVillage())
      lie()
      tell(quietNews({ prep: null }))
      expect(steering.sign.left).toBe(true)
      go(12, () => scene.phase === 'none')
      says.news = quietNews()
      scene.begin(FALL)
      expect(seen(steering)).toEqual([false, false])
      go(40, () => scene.phase === 'foot')
      enter()
      go(1)
      expect(seen(steering)).toEqual([false, false])
    })
  }, 60_000)

  test('counts the years of the step that woke him, and what the simulation tells a moment later', () => {
    withWorker((worker) => {
      const { steering, go, lie, tell } = aboard(worker)
      tell(inVillage(100))
      lie()
      tell(inKingdom(4100))
      go(1)
      expect(steering.years.shown).toBe(4000)
      tell(inKingdom(4900))
      go(1)
      expect(steering.years.shown).toBe(4000)
      tell(inVillage(5000))
      lie()
      tell(inKingdom(6000))
      tell(inKingdom(6200))
      go(1)
      expect(steering.years.shown).toBe(1200)
    })
  }, 30_000)
})

describe('the sign of what woke him', () => {
  test('is over her, goes round her without a jump as she nears the top, and never covers her', () => {
    const half = { x: 14, y: 10 }
    const all = { w: 720, h: 450 }
    let was = besideHer(all, { x: 600, y: 240 }, half, -1)
    expect(was).toEqual({ x: 600, y: 240 - SIGN.up })
    for (let y = 240; y > 40; y -= 0.25) {
      const now = besideHer(all, { x: 600, y }, half, -1)
      expect(now.y - half.y).toBeGreaterThanOrEqual(SIGN.under)
      expect(Math.abs(now.x - 600) > 30 + half.x + SIGN.rim || y - now.y > 30 + half.y + SIGN.rim).toBe(true)
      expect(Math.hypot(now.x - was.x, now.y - was.y)).toBeLessThan(9)
      was = now
    }
    expect(was.x).toBeLessThan(500)
  })
})

describe('the view, when he is woken', () => {
  const half = (z: number) => ({ half: { x: 360 / z, y: 225 / z }, z })
  /* Where a place is in the picture, in points. */
  const inPicture = (lean: { col: number; row: number }, z: number, { x, y }: { x: number; y: number }) => ({ x: 360 + (x - lean.col) * z, y: 225 + (y - lean.row) * z })

  test('has both her and what woke him, from as near as there is room, and else what woke him', () => {
    const ship = { x: 600, y: 300 }
    const { side, top, foot } = GLANCE.edge
    let both = 0
    let one = 0
    for (let k = 0; k < 400; k++) {
      const spot = { x: 100 + ((k * 61) % 1100), y: 60 + ((k * 37) % 600) }
      const { fits } = glanceOf(ship, spot, half(1))
      expect(glanceOf(ship, spot, half(3)).fits).toBe(fits)
      const lean = glanceOf(ship, spot, half(fits))
      const { x, y } = inPicture(lean, fits, spot)
      expect(x > side && x < 720 - side && y > top && y < 450 - foot).toBe(true)
      const she = inPicture(lean, fits, ship)
      if (Math.abs(spot.x - ship.x) < 560 && Math.abs(spot.y - ship.y) < 170) {
        both++
        expect(she.x > side && she.x < 720 - side && she.y > top && she.y < 450 - foot).toBe(true)
      } else {
        one++
      }
    }
    expect(Math.min(both, one)).toBeGreaterThan(20)
    expect(glanceOf(ship, { x: 660, y: 300 }, half(1)).fits).toBeGreaterThan(1)
  })

  test('comes back to her evenly from near and far, and has her in the picture in every frame', () => {
    const back = (code: string | null, wheel: number, places: readonly (readonly [number, number])[]): void => withWorker((worker) => {
      for (const [col, row] of places) {
        const { scene, scene: { near, here, ship }, sleep, go, down, up, lie, tell } = aboard(worker)
        near.turn(-20)
        go(2)
        tell(inVillage())
        lie()
        tell(inKingdom())
        Object.assign(sleep.woke!, { at: { col: ship.col + col, row: ship.row + row } })
        const she = () => ({ x: (here.x(ship.col) - near.fx) * near.z, y: (here.y(ship.row, ship.col) - ship.z.x - near.fy) * near.z })
        let was = she()
        let far = 0
        let out = 0
        const watch = (s: number): void => go(s, () => {
          const now = she()
          far = Math.max(far, Math.hypot(now.x - was.x, now.y - was.y))
          out += now.x < 0 || now.y < 0 || now.x > near.picture.w || now.y > near.picture.h ? 1 : 0
          was = now
          return scene.phase === 'up'
        })
        watch(1)
        near.turn(wheel)
        watch(1)
        if (code !== null) {
          down(code)
        }
        watch(1.5)
        up()
        watch(8)
        const { z } = near
        expect({ col, row, code, out, even: far / STEP < 12 * 60, z: scene.phase === 'aboard' ? z : 3 }).toEqual({ col, row, code, out: 0, even: true, z: 3 })
      }
    })
    const near = [[120, 0], [-250, 0], [0, 150], [0, -200]] as const
    const far = [[-400, 0], [400, 100], [-500, 0], [500, 150], [-600, -200], [600, 0]] as const
    back(null, 0, [...near, ...far])
    back(null, -20, [...near, ...far])
    back('KeyD', 0, [near[1], ...far])
    back('KeyE', 0, [near[1], ...far])
    back('ShiftLeft', 0, [near[1], ...far])
  }, 120_000)

  test('goes to the fire of those whose age it is, and to what is left of those who are gone', () => {
    const near = { hearth: { col: 700, row: 300 } }
    const homes = { hamlets: [{ hearth: { col: 100, row: 300 } }, near], ruins: [{ hearth: { col: 640, row: 300 } }] } as never
    const heard = (age: number, omens: readonly Omen[] = []): News => new NearOmens().heard(at(age, omens), { fire: { blazes: [] } } as never, homes, { col: 650, row: 300 })
    const wokenTo = (n: News) => {
      const { sleep, go } = asleep()
      go(STEP, will(), n)
      return sleep.woke
    }
    expect(wokenTo(heard(AGE.kingdom))).toMatchObject({ what: 'age', at: near.hearth })
    expect(wokenTo(heard(AGE.life))).toMatchObject({ what: 'ruin', at: { col: 640, row: 300 } })
    expect(wokenTo(heard(AGE.village, [omen('ship', true)]))?.at).toBeUndefined()
    expect(wokenTo(heard(AGE.village, [omen('ruin', true, { slot: 3 })]))?.at).toBeUndefined()
    const wild = asleep(at(AGE.life))
    wild.go(STEP, will(), { ...heard(AGE.village), arrived: true })
    expect(wild.sleep.woke).toMatchObject({ what: 'age', at: near.hearth })
  })
})

describe('a people that rises while he sleeps where nobody lived', () => {
  const FIRST = { camps: 1e7, village: 1.3e7, kingdom: 1.3e7 + 3800 }
  const town = peopleWith([farming(9)])

  /* The simulation's clock as `worker/tempo.ts` keeps it, and a ground on which the village comes up a while after word of it. */
  function wild(start: number) {
    const clock = { year: 0, run: null as { to: number; rate: number } | null }
    const lands = { now: { hamlets: [] as unknown[] }, busy: false, was: null, people: null as People | null }
    const sleep = new Sleep((year, rate = Infinity) => {
      clock.run = year === null ? null : { to: clock.year < FIRST.village ? Math.min(year, FIRST.village) : year, rate }
    })
    const board = { sleep, dream: { settled: false } }
    const rising = new Rising(lands as never)
    let grows = 0
    const step = (hand: Partial<Hand>, w = will()): void => {
      const { run } = clock
      clock.year = run === null ? clock.year + STEP : Math.min(run.to, clock.year + Math.min(run.rate, 5e7) * STEP)
      const { year } = clock
      const lives = year >= FIRST.village
      grows += lives ? STEP : 0
      if (grows > 2) {
        lands.people = town
        lands.now.hamlets = [{}]
      }
      board.dream.settled = grows > 6
      const age = year < FIRST.camps ? AGE.life : !lives ? AGE.camps : year < FIRST.kingdom ? AGE.village : AGE.kingdom
      const news = quietNews({ year, peopled: year >= FIRST.camps, people: lives ? town : null, arrived: run !== null && year >= run.to, night: night(age) })
      sleep.step(STEP, w, false, rising.hear(STEP, news, board as never), { ...NO_HAND, ...hand })
    }
    step({}, will({ act: true, rest: true }))
    while (!sleep.held) {
      step({}, will({ rest: true }))
    }
    for (let k = PACE.wild; k > start; k--) {
      step({ pace: -1 })
    }
    return { clock, sleep, step }
  }

  for (const start of [2, 3, 4]) {
    for (const by of [0, 1, -1]) {
      test(`wakes him at its first village: pace ${start}, ${['slower', 'nothing', 'faster'][by + 1]} pressed as it comes`, () => {
        const { clock, sleep, step } = wild(start)
        let rested = 0
        if (start === 2) {
          clock.year = FIRST.village - 9000
        }
        for (let k = 0; k < 3000 && sleep.held; k++) {
          const comes = clock.year >= FIRST.village - 100
          rested += sleep.pace.rests ? 1 : 0
          step({ pace: comes ? by : 0 })
        }
        expect(sleep.woke).toEqual({ what: 'age', slot: HERE, age: AGE.village })
        expect(clock.year - FIRST.village).toBeLessThan(12)
        expect(rested).toBeGreaterThan(50)
        expect(sleep.pace.seen).toBe(-1)
        expect(clock.run).toBeNull()
      })
    }
  }
})

describe('the end of the star', () => {
  const near = (end: number, omens: readonly Omen[] = []): News => quietNews({ year: 1000, rung: 0, night: { ...night(AGE.bare, omens), end } })

  test('is where the years stop a while before, and once more shortly before', () => {
    const [far, last] = ENDS
    const toOf = (end: number): number => asleep(near(end)).ran[0][0]! - 1000
    expect(toOf(2e9)).toBe(2e9 - far)
    expect(toOf(far)).toBe(far - last)
    expect(toOf(last)).toBe(SLEEP.years)
  })

  test('wakes him with its picture, each time once', () => {
    const news = new NightNews()
    const omens = (end: number) => news.of(2, sky(), NONE, end).omens
    expect(omens(2e9)).toEqual([])
    const { sleep, go } = asleep(near(2e9))
    go(STEP, will(), near(ENDS[0], omens(ENDS[0])))
    expect(sleep.woke).toMatchObject({ what: 'ends', slot: HERE })
    go(1)
    go(STEP, will({ act: true, rest: true }), near(2e8, omens(2e8)))
    go(3, will({ rest: true }), near(2e8, omens(2e8)))
    expect(sleep.asleep).toBe(true)
    go(STEP, will(), near(ENDS[1], omens(ENDS[1])))
    expect(sleep.woke).toMatchObject({ what: 'ends', slot: HERE })
  })

  test('and a world that is no more, told once', () => {
    const { sleep, ran } = asleep(near(1e7))
    sleep.lose(quietNews({ star: 'dead', prep: null }))
    const { woke } = sleep
    expect(woke).toMatchObject({ what: 'dark' })
    sleep.lose(quietNews({ star: 'dead', prep: null }))
    expect(sleep.woke).toBe(woke)
    expect(ran.at(-1)).toEqual([null, undefined])
  })
})

describe('the pace', () => {
  test('is a rate of the same run, asked for anew and never another year', () => {
    const { ran, go } = asleep()
    go(STEP, will(), at(AGE.village), { pace: 1 })
    go(STEP, will(), at(AGE.village), { pace: -1 })
    go(STEP, will(), at(AGE.village), { pace: -1 })
    expect(ran.map(([, rate]) => rate)).toEqual([PACES[1], PACES[2], PACES[1], PACES[0]])
    expect(new Set(ran.map(([year]) => year)).size).toBe(1)
  })

  test('goes no further than its ends, and says so', () => {
    const { sleep, ran, go } = asleep()
    for (let k = 0; k < 6; k++) {
      go(STEP, will(), at(AGE.village), { pace: 1 })
    }
    expect(sleep.pace.step).toBe(FASTEST[AGE.village]!)
    expect(sleep.pace.refused).toEqual({ ago: 0, by: 1 })
    expect(ran.length).toBe(2)
    for (let k = 0; k < 6; k++) {
      go(STEP, will(), at(AGE.village), { pace: -1 })
    }
    expect(sleep.pace.step).toBe(0)
    expect(sleep.pace.refused).toEqual({ ago: 0, by: -1 })
  })

  test('is slowed by itself when a people is there, and begins each sleep at the gentlest', () => {
    const wild = asleep(at(AGE.life))
    expect(wild.ran.at(-1)?.[1]).toBe(PACES[PACE.wild])
    wild.go(1, will(), at(AGE.camps))
    expect(wild.ran.at(-1)?.[1]).toBe(PACES[FASTEST[AGE.camps]!])
    wild.go(1, will(), at(AGE.village))
    expect(wild.ran.at(-1)?.[1]).toBe(PACES[FASTEST[AGE.village]!])
    const { sleep, go } = asleep()
    go(STEP, will(), at(AGE.village), { pace: 1 })
    go(STEP, will(), at(AGE.village), { wake: true })
    go(1)
    go(STEP, will({ act: true, rest: true }))
    go(3, will({ rest: true }))
    expect(sleep.asleep).toBe(true)
    expect(sleep.pace.step).toBe(PACE.homes)
  })

  test('reaches the simulation as it was asked for', () => {
    const asked: unknown[] = []
    const nothing = (): void => undefined
    const tempo = new Tempo({ setSpeed: nothing, setPace: nothing, setRest: nothing, runTo: (...all) => void asked.push(all) })
    const world = { sysId: 5, slot: 2 }
    PACES.forEach((rate) => tempo.sleep(900, world, rate))
    expect(asked).toEqual([10, 100, 1000, 3e6, undefined].map((rate) => [900, rate, world]))
  })
})

describe('what the place grows to', () => {
  test('each new age wakes him, but the first village, which rises before his eyes', () => {
    const { sleep, go } = asleep()
    go(1, will(), at(AGE.village))
    expect(sleep.asleep).toBe(true)
    go(STEP, will(), at(AGE.kingdom))
    expect(sleep.woke).toMatchObject({ what: 'age', age: AGE.kingdom })
    expect(sleep.held).toBe(false)
    const wild = asleep(at(AGE.life))
    wild.go(1, will(), at(AGE.village))
    expect(wild.sleep.asleep).toBe(true)
  })

  test('a mark on a later one lets the ages before it pass, and he wakes there', () => {
    const { sleep, go } = asleep()
    go(STEP, will(), at(AGE.village), { until: true })
    expect(sleep.watchman.goal).toBe(AGE.kingdom)
    go(STEP, will(), at(AGE.village), { until: true })
    expect(sleep.watchman.goal).toBe(AGE.early)
    go(1, will(), at(AGE.kingdom))
    expect(sleep.asleep).toBe(true)
    go(STEP, will(), at(AGE.early))
    expect(sleep.woke).toMatchObject({ what: 'age', age: AGE.early })
  })

  test('the mark goes round, and where nobody lives to the first people only', () => {
    const { sleep, go } = asleep()
    const goals = [1, 2, 3, 4, 5].map(() => {
      go(STEP, will(), at(AGE.village), { until: true })
      return sleep.watchman.goal
    })
    expect(goals).toEqual([AGE.kingdom, AGE.early, AGE.industry, AGE.stars, null])
    const wild = asleep(at(AGE.bare))
    const first = [1, 2, 3, 4].map(() => {
      wild.go(STEP, will(), at(AGE.bare), { until: true })
      return wild.sleep.watchman.goal
    })
    expect(first).toEqual([AGE.life, AGE.camps, AGE.village, null])
  })
})

describe('what comes', () => {
  test('wakes him with what it is and where, and once', () => {
    const spot = { col: 40, row: 30 }
    const fire = omen('fire', true, { at: spot })
    const { sleep, go } = asleep()
    go(STEP, will(), at(AGE.village, [fire]))
    expect(sleep.woke).toEqual({ what: 'fire', slot: HERE, to: undefined, at: spot, age: AGE.village })
    go(1, will(), at(AGE.village, [fire]))
    go(STEP, will({ act: true, rest: true }), at(AGE.village, [fire]))
    go(4, will({ rest: true }), at(AGE.village, [fire]))
    expect(sleep.asleep).toBe(true)
  })

  test('the end of the people beside him wakes him, whether they left or are no more', () => {
    for (const what of ['moved', 'ruin'] as const) {
      const { sleep, go } = asleep()
      go(STEP, will(), at(AGE.village), { until: true })
      go(STEP, will(), at(AGE.life, [omen(what, true)]))
      expect(sleep.woke?.what).toBe(what)
    }
    const { sleep, go } = asleep()
    go(STEP, will(), at(AGE.life))
    expect(sleep.woke?.what).toBe('ruin')
  })

  test('small things let him sleep on to the age he asked for, dangers do not', () => {
    const { sleep, go } = asleep()
    go(STEP, will(), at(AGE.village), { until: true })
    const ship = omen('ship', false)
    go(1, will(), at(AGE.village, [ship]))
    expect(sleep.asleep).toBe(true)
    go(STEP, will(), at(AGE.village, [ship, omen('war', true)]))
    expect(sleep.woke?.what).toBe('war')
    const other = asleep()
    other.go(STEP, will(), at(AGE.village, [ship]))
    expect(other.sleep.woke?.what).toBe('ship')
  })

  test('fire and a war on this ground are told, each once for as long as it lasts', () => {
    const near = new NearOmens()
    const hut = { col: 9, row: 8 }
    const hearth = { col: 5, row: 6 }
    const still = { fire: { blazes: [] } } as never
    const people = { ...peopleWith([farming(4)]), strife: new Set([3]) }
    const told = (danger: never, over: Partial<News> = {}, hamlets: never[] = []): string[] => near.heard(quietNews(over), danger, { hamlets, ruins: [] }, hut).night.omens.map((k) => `${k.key} ${k.at?.col}`)
    expect(told(still)).toEqual([])
    const burning = { fire: { blazes: [{ out: null, hut }] } } as never
    expect(told(burning)).toEqual(['fire:1 9'])
    expect(told(burning)).toEqual(['fire:1 9'])
    told(still)
    expect(told(burning)).toEqual(['fire:2 9'])
    expect(told(still, { people }, [{ id: 3, hearth }] as never[])).toEqual(['war:3:1 5'])
    expect(told(still, { people }, [{ id: 4, hearth }] as never[])).toEqual([])
  })
})

/* The year each era of a real people began, the first starfaring one of the last. */
function erasOf(seed: number): { began: number[] } {
  const { land, kind } = buildWorld(classById('temperate'), 1000 + seed)
  const run = createRun(seed, land, kind.under)
  const began: number[] = []
  let year = run.found
  for (let guard = 0; guard < 60_000 && run.world.era < ERA.interstellar; guard++) {
    year += run.world.stage === STAGE.rising ? 500 : 10
    advance(run.civ, Math.floor(year))
    advanceWorld(run.world, land, Math.min(run.civ.civYear, year + 1), 1e6)
    for (let era = began.length; era <= run.world.era; era++) {
      began.push(year)
    }
  }
  return { began }
}

/* Ten frames a second tell the page the year, and what it answers is heard two frames later. */
const FRAME = 0.1
const LATE = 2

/* He sleeps beside a people from its first village on, D always pressed: the ages the frames told, and where he was woken. */
function through({ began }: { began: number[] }, until: number) {
  const told: number[] = []
  let rate = 0
  const asked: number[] = []
  let year = began[ERA.villages] + 1
  const eraIn = (y: number): number => began.filter((from) => y >= from).length - 1
  const sleep = new Sleep((to, r = Infinity) => void (asked[LATE] = to === null ? 0 : r))
  const news = (): News => at(ageOfEra(eraIn(year)))
  const go = (w: Will, hand: Partial<Hand> = {}): void => {
    rate = asked.shift() ?? rate
    year += rate * FRAME
    const n = news()
    told.push(n.night.age.at)
    sleep.step(FRAME, w, false, n, { ...NO_HAND, ...hand })
  }
  const lie = (): void => {
    go(will({ act: true, rest: true }))
    for (let t = 0; t < LIE.s; t += FRAME) {
      go(will({ rest: true }))
    }
  }
  lie()
  for (let k = 0; k < until; k++) {
    go(will(), { until: true })
  }
  const woken: { age: number; era: number; late: number }[] = []
  for (let k = 0; k < 6000 && woken.at(-1)?.age !== AGE.stars; k++) {
    go(will(), { pace: 1 })
    if (!sleep.held) {
      for (let n = 0; n < LATE + 2; n++) {
        go(will())
      }
      woken.push({ age: sleep.woke!.age, era: eraIn(year), late: year - began[eraIn(year)] })
      lie()
    }
  }
  return { told: told.filter((a, k) => a !== told[k - 1]), woken }
}

describe('a real people, its years run as fast as they go', () => {
  const ALL = [AGE.village, AGE.kingdom, AGE.early, AGE.industry, AGE.stars]

  test.each([1, 3, 5, 8])('of seed %i shows every age in its order and stops within each', (seed) => {
    const eras = erasOf(seed)
    const { told, woken } = through(eras, 0)
    expect(told).toEqual(ALL)
    expect(woken.map((k) => k.age)).toEqual(ALL.slice(1))
    expect(woken.map((k) => ageOfEra(k.era))).toEqual(ALL.slice(1))
    const far = through(eras, 4)
    expect(far.told).toEqual(ALL)
    expect(far.woken.map((k) => [k.age, ageOfEra(k.era)])).toEqual([[AGE.stars, AGE.stars]])
  })

  test('at the gentlest pace shows each age for some seconds', () => {
    for (const seed of [1, 3, 5, 8]) {
      const { began } = erasOf(seed)
      const long = began.slice(ERA.villages, ERA.interstellar).map((from, k) => (began[ERA.villages + k + 1] - from) / PACES[0])
      expect(Math.min(...long)).toBeGreaterThanOrEqual(8)
    }
  })
})

const STAR = 70
const row = (over: Partial<WorldRow>): WorldRow => ({ civ: 1, era: ERA.villages, stage: 1, ended: -1, fallAt: -1, ...over }) as WorldRow

/* A frame with one people that has its seat on `seat`. */
function sky({ seat = 2, lost = false, year = 1000, rows = {}, alive = true, life = [] as { slot: number; rung: number }[], lights = [] as [number, number][], ship = Infinity } = {}): Sky {
  const civRows = new Float64Array(alive ? CIV_ROW_COLUMNS : 0)
  if (alive) {
    civRows[0] = 1
    Object.entries({ homeHost: STAR, stageYear: 0, seatHost: STAR, seatSlot: seat, lostHost: lost ? STAR : -1, lostSlot: lost ? 2 : -1, lostAt: lost ? year : -1 }).forEach(([k, v]) => {
      civRows[CIV_AT[k as keyof typeof CIV_AT]] = v
    })
  }
  const civLights = new Float64Array(lights.length * CIV_LIGHT_COLUMNS)
  lights.forEach(([civ, slot], k) => {
    civLights[k * CIV_LIGHT_COLUMNS + COLONY_AT.host] = STAR
    civLights[k * CIV_LIGHT_COLUMNS + COLONY_AT.civ] = civ
    civLights[k * CIV_LIGHT_COLUMNS + COLONY_AT.slot] = slot
  })
  const civShips = new Float64Array(ship === Infinity ? 0 : CIV_SHIP_COLUMNS)
  if (ship !== Infinity) {
    civShips[SHIP_AT.civ] = 8
    civShips[SHIP_AT.to] = 5
    civShips[SHIP_AT.arrive] = year + ship
  }
  const frame = { civRows, civLights, civShips, worldYear: year, id: Float64Array.of(STAR), count: 1, sysHit: Uint8Array.of(0) }
  const known = rows as Record<number, WorldRow>
  return { frame: frame as never, starId: STAR, sysId: 5, life: life as never, slots: [1, 2, 3], rowOf: (slot) => known[slot] ?? null }
}

const NONE = new Map<number, number>()
const heard = (first: Sky, then: Sky, slot = 2): readonly Omen[] => {
  const news = new NightNews()
  news.look(first)
  news.look(then)
  return news.of(slot, then, NONE).omens
}

describe('what one who lies there can know', () => {
  test('how old the place is, and how near the next age seems, never backward and never full', () => {
    const news = new NightNews()
    const ageAt = (year: number, era: number) => news.of(2, sky({ year, rows: { 2: row({ era }) } }), NONE).age
    expect(Object.values(ERA).map((era) => ageAt(100, era).at)).toEqual([AGE.camps, AGE.village, AGE.kingdom, AGE.early, AGE.industry, AGE.stars, AGE.stars, AGE.stars])
    const nears = [0, 500, 1500, 3000, 9000, 40000].map((year) => ageAt(year, ERA.villages).near)
    expect(nears).toEqual([...nears].sort((a, b) => a - b))
    expect(nears.at(-1)!).toBeLessThanOrEqual(1)
    expect(news.of(2, sky({ life: [{ slot: 2, rung: 4 }] }), NONE).age).toEqual({ at: AGE.life, near: 0.5 })
    expect(news.of(-1, sky(), NONE).age.at).toBe(AGE.bare)
  })

  test('a people that lost its world has gone to another one, away among the stars, or is no more', () => {
    expect(heard(sky(), sky({ seat: 3, lost: true }))).toMatchObject([{ what: 'moved', slot: HERE, to: 3, grave: true }])
    expect(heard(sky(), sky({ seat: -1, lost: true }))).toMatchObject([{ what: 'moved', slot: HERE, to: undefined }])
    expect(heard(sky(), sky({ alive: false }))).toMatchObject([{ what: 'ruin', slot: HERE, grave: true }])
    expect(heard(sky(), sky({ alive: false }), 1)).toMatchObject([{ what: 'ruin', slot: 2 }])
  })

  test('one that lives on, or moves by its own will, has lost nothing', () => {
    expect(heard(sky(), sky())).toEqual([])
    expect(heard(sky(), sky({ seat: 3 }))).toEqual([])
  })

  test('strangers at this star or nearly there, not its own people', () => {
    expect(heard(sky(), sky({ lights: [[1, 3]] }))).toEqual([])
    expect(heard(sky(), sky({ lights: [[8, 3]] }))).toMatchObject([{ what: 'ship', slot: 3, grave: false }])
    expect(heard(sky(), sky({ ship: NEARS.ship * 2 }))).toEqual([])
    expect(heard(sky(), sky({ ship: NEARS.ship / 2 }))).toMatchObject([{ what: 'ship', slot: HERE }])
  })

  test('life and people on another world of the star, and an age that broke down', () => {
    const lived = sky({ life: [{ slot: 3, rung: 2 }], rows: { 3: row({ civ: 9 }) } })
    expect(heard(sky(), lived)).toMatchObject([{ what: 'life', slot: 3 }, { what: 'folk', slot: 3 }])
    expect(heard(sky(), sky({ rows: { 2: row({ fallAt: 900 }) } }))).toMatchObject([{ what: 'fall', slot: HERE, grave: true }])
    expect(heard(sky(), sky({ year: 9000, rows: { 2: row({ fallAt: 900 }) } }))).toEqual([])
  })

  test('which world is near its end by heat', () => {
    const hot = (slot: number) => new NightNews().of(slot, sky(), new Map([[3, SLEEP.brink]])).hot
    expect([hot(2), hot(3)]).toEqual([3, HERE])
    expect(new NightNews().of(2, sky(), new Map([[3, 9 * SLEEP.brink]])).hot).toBeNull()
  })
})

describe('the years', () => {
  test('are told in the short form', () => {
    const told = [0, 1, 12, 999, 3407, 12_345, 1_250_000, 92_500_000, 3.2e9].map((y) => Object.values(yearsTold(y)).join(' '))
    expect(told).toEqual(['0 years', '1 year', '12 years', '999 years', '3 400 years', '12 300 years', '1.2 million years', '92 million years', '3.2 billion years'])
  })

  test('run up to the newest word and never past it, and stay a while after he wakes', () => {
    const years = new Years()
    years.begin(500)
    let was = 0
    for (let k = 0; k < 60; k++) {
      years.step(1 / 60, 1500, true)
      expect(years.shown).toBeGreaterThanOrEqual(was)
      expect(years.shown).toBeLessThanOrEqual(1000)
      was = years.shown
    }
    expect(years.shown).toBeGreaterThan(990)
    years.step(COUNT.stays - 1, 1500, false)
    expect(years.share).toBe(1)
    years.step(1, 1500, false)
    years.step(COUNT.fades, 1500, false)
    expect(years.share).toBe(0)
  })
})
