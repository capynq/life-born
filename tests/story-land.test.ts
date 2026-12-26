import { describe, expect, test } from 'bun:test'
import { GlobeDesk } from '../src/story/globes/globeDesk'
import { Aboard, type Aim, type Next } from '../src/story/land/aboard/aboard'
import { SLEEP } from '../src/story/land/aboard/aboard.constants'
import { Sleep } from '../src/story/land/aboard/sleep'
import { NO_HAND, type Hand } from '../src/story/land/aboard/steer/hand'
import { LIE } from '../src/story/land/aboard/steer/steer.constants'
import { QUIET } from '../src/story/land/aboard/steer/night'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { MIDDLE } from '../src/story/land/ground/ground.constants'
import { canLand, groundWorldOf, isPool } from '../src/story/land/ground/groundWorld'
import { landingCell } from '../src/story/land/ground/shore'
import type { News } from '../src/story/land/ports'
import { cellOn, hangOf, MAP, placeOf } from '../src/story/land/spot'
import { pastRound } from '../src/story/land/footing'
import { FORE } from '../src/story/land/ground/ground.constants'
import type { Cell } from '../src/story/land/here'
import { isGreen } from '../src/story/land/view/groundView'
import { cellUnder, placeOnGround, Spread } from '../src/story/land/spread'
import type { Will } from '../src/story/land/will'
import type { RigPrep } from '../src/render/closeBodyRig'
import { samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { LAND_RUNG } from '../src/surface/lifeGate'
import type { ActRow } from '../src/systems/acts'
import { flatLookOf } from '../src/render/closeStarLook'

const prepOf = (cls: RigPrep['cls'], seed: number, tempK: number, life = 0): RigPrep => ({ planet: samplePlanet(cls, seed), cls, starSeed: seed, seedIndex: 1, tempK, look: { ...NEUTRAL_LOOK, life } })
const WET = prepOf('temperate', 4242, 288)
const LIGHTS = [0.4, 2.6].map((a) => ({ x: Math.cos(a), y: Math.sin(a) }))

const news = (extra: Partial<News> = {}): News => ({ year: 100, turn: null, turns: [], prep: WET, mode: 1, rung: 0, peopled: false, lived: false, people: null, acts: [], star: 'burns', arrived: false, night: QUIET, sun: [255, 240, 200], ...extra })
const will = (extra: Partial<Will> = {}): Will => ({ x: 0, y: 0, keys: false, click: null, held: false, act: false, rest: false, rise: false, ...extra })

describe('the ground is the globe one saw', () => {
  test('where its globe shows open sea there is water to step into, at every turn and light', () => {
    for (const way of LIGHTS) {
      const desk = new GlobeDesk()
      desk.system(flatLookOf(1, 12, 1), [{ id: 0, prep: WET }], true, true, { id: 0, lx: way.x, ly: way.y, time: 100, turn: null })
      for (const time of [100, 260]) {
        let sheet = desk.globe({ id: 0, r: 200, lx: way.x, ly: way.y, time, buffer: null }, 1)
        for (let k = 2; !sheet.made && k < 60; k++) {
          for (let n = 0; desk.work() && n < 20000; n++);
          sheet = desk.globe({ id: 0, r: 200, lx: way.x, ly: way.y, time, buffer: null }, k)
        }
        const { size, buffer, made, turn } = sheet
        expect(made).toBe(true)
        const cells = new Uint32Array(buffer)
        const hang = hangOf(WET, way, time, turn)
        const world = groundWorldOf(WET, hang.season)
        let seen = 0
        let wet = 0
        for (let j = -160; j <= 160; j += 5) {
          for (let i = -160; i <= 160; i += 5) {
            const c = cells[(j + size / 2) * size + i + size / 2]
            const [r, b] = [c & 255, (c >> 16) & 255]
            const cell = cellOn(hang, i / 200, j / 200)
            if (i * i + j * j < 26000 && b > r + 70 && b > 120 && r < 90) {
              seen++
              wet += [0, 1, -1, MAP.cols, -MAP.cols].some((k) => isPool(world, cell + k)) ? 1 : 0
            }
          }
        }
        expect(seen).toBeGreaterThan(30)
        expect(wet / seen).toBeGreaterThan(0.93)
      }
    }
  })

  test('a cell found on the disc stands where it was found', () => {
    const hang = hangOf(WET, LIGHTS[0], 100)
    for (const [u, v] of [[0, 0], [0.3, -0.4], [-0.6, 0.2]]) {
      const at = placeOf(hang, cellOn(hang, u, v))
      expect(at.front).toBe(true)
      expect(Math.hypot(at.x - u, at.y - v)).toBeLessThan(0.06)
    }
  })

  test('over water she comes down on a shore, and never on a world without ground', () => {
    const world = groundWorldOf(WET, 0.2)
    for (let cell = 0; cell < world.surface.terrain.length; cell += 97) {
      expect(isPool(world, landingCell(world, cell))).toBe(false)
    }
    expect(canLand(WET)).toBe(true)
    expect(canLand(prepOf('gas-giant', 9, 120))).toBe(false)
  })

  test('the same landing makes the same ground, with a dry place to stand', () => {
    const ask = { prep: WET, cell: 30 * MAP.cols + 60, find: true, people: null, light: LIGHTS[0], time: 100, turn: 0 }
    const a = bakeGround(ask)
    const b = bakeGround(ask)
    expect(Bun.hash(a.tones.buffer)).toBe(Bun.hash(b.tones.buffer))
    expect(a.spot).toBe(b.spot)
    expect(a.wet[MIDDLE.row * a.w + MIDDLE.col]).toBe(0)
  })
})

describe('the boots', () => {
  const SPOT = 30 * MAP.cols + 1
  const at = { col: MIDDLE.col - 180, row: MIDDLE.row + 20 }
  const row = (extra: Partial<ActRow>): ActRow => ({ sysId: 5, slot: 2, cell: cellUnder(SPOT, at), kind: 'seed', took: true, year: 100, rung: 1, ...extra }) as ActRow
  const landed = (): { sent: number[][]; spread: Spread } => {
    const sent: number[][] = []
    const spread = new Spread((...k) => sent.push(k))
    spread.begin(5, 2)
    spread.stand(SPOT)
    return { sent, spread }
  }

  test('sow once, at the cell of the map under them, round the back of the map too', () => {
    const { sent, spread } = landed()
    for (let k = 0; k < 40; k++) {
      expect(spread.wade(at, news())).toBe(true)
      spread.step(0.1, news(), false)
    }
    expect(sent).toEqual([[5, 2, 30 * MAP.cols + MAP.cols - 1]])
    const back = placeOnGround(SPOT, sent[0][2])
    expect(Math.abs(back.col - at.col)).toBeLessThan(45)
    expect(spread.patches.length).toBe(1)
  })

  test('do nothing where a people lives, where life stands high, on a moon', () => {
    for (const [what, slot] of [[{ peopled: true }, 2], [{ rung: LAND_RUNG }, 2], [{}, -1]] as const) {
      const { sent, spread } = landed()
      spread.begin(5, slot)
      spread.stand(SPOT)
      expect(spread.wade(at, news(what))).toBe(false)
      spread.step(1, news(what), false)
      expect(sent.length + spread.patches.length).toBe(0)
    }
  })

  test('nothing is painted green once the sim says it is dead, however many years go by', () => {
    const { spread } = landed()
    spread.wade(at, news())
    spread.step(5, news({ acts: [row({ rung: 3 })], year: 1e9 }), true)
    const grown = spread.patches[0].r
    expect(grown).toBeGreaterThan(0)
    spread.step(5, news({ acts: [row({ rung: 0 })], year: 5e9 }), true)
    expect(spread.patches.length).toBe(0)
    spread.step(5, news({ acts: [row({ rung: 3 })], prep: null }), true)
    expect(spread.patches.length).toBe(0)
  })

  test('where his life has died the boots may bring it again, once', () => {
    const { spread, sent } = landed()
    spread.wade(at, news())
    spread.step(1, news({ acts: [row({ rung: 2 })] }), true)
    const dead = news({ acts: [row({ rung: 0 })] })
    spread.step(1, dead, false)
    spread.wade(at, dead)
    spread.wade(at, dead)
    expect(sent.length).toBe(2)
  })

  test('on a world with life of its own the boots take none of its green from the ground', () => {
    const living = { rung: 1, prep: prepOf('temperate', 4242, 288, 1) }
    const { spread } = landed()
    const [own] = spread.shown(news(living))
    expect(own.r).toBe(Infinity)
    spread.wade(at, news(living))
    spread.step(1, news(living), false)
    const replaced = news({ ...living, acts: [row({ why: 'replaced' })] })
    for (const seen of [news(living), replaced]) {
      expect(spread.shown(seen)).toEqual([own, spread.patches[0]])
    }
    expect(spread.shown(news({ prep: living.prep, acts: [row({ why: 'took' })] }))).toEqual(spread.patches)
  })

  test('a refusal of the sim takes the green back', () => {
    const { spread } = landed()
    spread.wade(at, news())
    spread.step(1, news(), false)
    expect(spread.patches.length).toBe(1)
    spread.step(1, news({ acts: [row({ took: false, rung: 0 })] }), false)
    expect(spread.patches.length).toBe(0)
  })
})

describe('the sleep', () => {
  const lie = (): { calls: (number | null)[]; sleep: Sleep; go: (s: number, w: Will, n?: News) => void; hand: (extra: Partial<Hand>) => void } => {
    const calls: (number | null)[] = []
    const sleep = new Sleep((y) => calls.push(y))
    const go = (s: number, w: Will, n = news()): void => {
      for (let t = 0; t < s; t += 0.05) {
        sleep.step(0.05, w, true, n)
      }
    }
    const hand = (extra: Partial<Hand>): void => sleep.step(0.05, will(), false, news(), { ...NO_HAND, ...extra })
    go(0.05, will({ act: true, rest: true }))
    return { calls, sleep, go, hand }
  }

  test('the ring fills, then he sleeps on with nothing held, until a fresh press wakes him at once', () => {
    const { calls, sleep, go, hand } = lie()
    go(LIE.s - 0.15, will({ rest: true }))
    expect([sleep.lying, sleep.held]).toEqual([true, false])
    go(0.15, will({ rest: true }))
    expect(sleep.held).toBe(true)
    go(4, will({ rest: true }))
    go(4, will())
    expect(calls).toEqual([100 + SLEEP.years])
    expect(sleep.asleep).toBe(true)
    hand({ wake: true })
    expect(calls).toEqual([100 + SLEEP.years, null])
    expect(sleep.held).toBe(false)
  })

  test('let go before he sleeps, and no year has passed', () => {
    const { calls, go } = lie()
    go(0.2, will({ rest: true }))
    go(2, will())
    expect(calls).toEqual([])
  })

  test('he wakes when the run has ended by itself, and when the life he slept beside has died', () => {
    const first = lie()
    first.go(4, will({ rest: true }), news({ rung: 4 }))
    first.go(0.05, will({ rest: true }), news({ rung: 7, peopled: true, arrived: true }))
    expect(first.calls.at(-1)).toBeNull()
    const second = lie()
    second.go(4, will({ rest: true }))
    second.go(1, will({ rest: true }), news({ rung: 3 }))
    expect(second.calls.length).toBe(1)
    second.go(0.05, will({ rest: true }))
    expect(second.calls.at(-1)).toBeNull()
  })

  test('a key still held when he wakes lays him down no second time; pressed anew it does', () => {
    const { calls, sleep, go } = lie()
    go(6, will({ rest: true }))
    expect(sleep.asleep).toBe(true)
    go(0.05, will({ rest: true }), news({ arrived: true }))
    expect(sleep.asleep).toBe(false)
    go(9, will({ rest: true }))
    expect(sleep.held).toBe(false)
    expect(calls).toEqual([100 + SLEEP.years, null])
    go(0.05, will({ act: true, rest: true }))
    go(6, will({ rest: true }))
    expect(sleep.asleep).toBe(true)
  })

  test('a dying sun and a lost world wake him, and he can lie down again', () => {
    for (const change of [{ star: 'dead' }, { prep: null }] as const) {
      const { calls, go } = lie()
      go(4, will({ rest: true }))
      go(0.05, will({ rest: true }), news(change))
      expect(calls.at(-1)).toBeNull()
      go(3, will(), news(change))
      go(0.05, will({ act: true, rest: true }), news(change))
      go(4, will({ rest: true }), news(change))
      expect(calls.length).toBe(3)
    }
  })
})

describe('aboard', () => {
  const nowhere: Aim = { ship: false, mark: false, smoke: false }
  const click = { x: 9, y: 9 }
  const wants = (w: Partial<Will>, aim = nowhere): Next | null => {
    const board = new Aboard(() => undefined, true)
    board.enter()
    board.step(0.05, will(), nowhere, news())
    return board.step(0.05, will(w), aim, news())
  }

  test('up by a held Shift, out by E, and a little aside by any of WASD', () => {
    expect(wants({ rise: true })).toBe('rise')
    expect(wants({ click }, { ship: false, mark: true, smoke: false })).toBe('rise')
    expect(wants({}, { ...nowhere, out: true })).toBe('out')
    expect(wants({ keys: true, y: -1 })).toBe('hover')
    expect(wants({ keys: true, y: 1 })).toBe('hover')
    expect(wants({ click })).toBe('out')
    expect(wants({ keys: true, x: 1 })).toBe('hover')
    expect(wants({ click }, { ship: true, mark: false, smoke: false })).toBeNull()
  })

  test('the key that brought him in does nothing until it was let go', () => {
    const board = new Aboard(() => undefined, true)
    const up = will({ keys: true, x: 1 })
    board.enter()
    expect(board.step(0.05, up, nowhere, news())).toBeNull()
    board.step(0.05, will(), nowhere, news())
    expect(board.step(0.05, up, nowhere, news())).toBe('hover')
  })
})

describe('the way round the ship', () => {
  const ship = { col: 100, row: 100 }
  const walk = (from: Cell, to: Cell): { near: number; left: number } => {
    const at = { ...from }
    let near = Infinity
    for (let k = 0; k < 400; k++) {
      const via = pastRound(at, to, ship, 18)
      const x = via.col - at.col
      const y = (via.row - at.row) / FORE
      const d = Math.hypot(x, y)
      if (d < 1) {
        break
      }
      at.col += x / d
      at.row += (y / d) * FORE
      near = Math.min(near, Math.hypot(at.col - ship.col, (at.row - ship.row) / FORE))
    }
    return { near, left: Math.hypot(at.col - to.col, (at.row - to.row) / FORE) }
  }

  test('he comes from the ladder to a place behind her, and back, without walking into her', () => {
    for (const dx of [-9, -1, 0, 1, 9]) {
      const door = { col: 100 + dx, row: 114 }
      const behind = { col: 100 - dx * 2, row: 60 }
      const there = walk(door, behind)
      expect(there.left).toBeLessThan(2)
      expect(there.near).toBeGreaterThan(15)
      const back = walk(behind, { col: 100, row: 114 })
      expect(back.left).toBeLessThan(2)
      expect(back.near).toBeGreaterThan(15)
    }
  })
})

describe('the world\'s own first life', () => {
  const shown = (life: number) => new Spread(() => {}).shown(news({ prep: prepOf('temperate', 4242, 288, life) }))
  test('its mats lie where life takes soonest, and nowhere on a dead world or a green one', () => {
    expect(shown(0)).toEqual([])
    expect(shown(6)).toEqual([])
    expect(isGreen(shown(1), 250, 5000, -3000)).toBe(true)
    expect(isGreen(shown(1), 120, 0, 0)).toBe(false)
  })
})
