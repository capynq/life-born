import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Screen } from '../src/story/base/screen'
import { Aboard } from '../src/story/land/aboard/aboard'
import type { Ages } from '../src/story/land/aboard/ages/ages'
import { ORDERS } from '../src/story/land/aboard/ages/ages.constants'
import { bakeAges } from '../src/story/land/aboard/ages/bakeAges'
import { Dream } from '../src/story/land/aboard/dream'
import { QUIET } from '../src/story/land/aboard/steer/night'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { MAT_LEAST, MIDDLE } from '../src/story/land/ground/ground.constants'
import type { Ground } from '../src/story/land/ground/ground'
import { MAP } from '../src/story/land/spot'
import { AIRS, InkTable, LEVEL_BITS, LOOK, SHEET_BITS } from '../src/story/land/aboard/view/inkTable'
import type { News } from '../src/story/land/ports'
import { Spread } from '../src/story/land/spread'
import type { Patch } from '../src/story/land/view/groundView'
import { KeptGround } from '../src/story/land/view/keptGround'
import type { People } from '../src/story/village/village'
import type { ActRow } from '../src/systems/acts'
import { samplePlanet } from '../src/surface'
import { LAND_RUNG } from '../src/surface/lifeGate'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { MODE } from '../src/systems/world/config'

const prep: RigPrep = { planet: samplePlanet('temperate', 4242), cls: 'temperate', starSeed: 4242, seedIndex: 1, tempK: 288, look: { ...NEUTRAL_LOOK, life: LAND_RUNG } }
const bake = (life: number, col = 60): Ground => bakeGround({ prep: { ...prep, look: { ...NEUTRAL_LOOK, life } }, cell: 30 * MAP.cols + col, find: true, people: null, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
const FROM = { col: MIDDLE.col - 60, row: MIDDLE.row }
const aged = (life: number): Ages => bakeAges({ prep: { ...prep, look: { ...NEUTRAL_LOOK, life } }, cell: bake(life).spot, people: null, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, ship: MIDDLE, from: FROM })
const BARE = aged(0)
const LIVING = aged(LAND_RUNG)
const VIEW = { cx: MIDDLE.col, cy: MIDDLE.row, sx: 160, sy: 100, z: 1 }

/* The pictures of a sleep, `every` seconds one, and what each is after. */
const slept = (calm: boolean, seconds: number, every: number, seen: (p: Screen, t: number) => void): Dream => {
  const p = new Screen()
  p.size(320, 200, false)
  const dream = new Dream(calm)
  dream.take(BARE)
  let next = every
  for (let t = 0; t < seconds; t += 0.05) {
    if (Math.abs(t - seconds / 2) < 0.025) {
      dream.take(LIVING)
    }
    dream.step(0.05, true, 288, t * 60)
    dream.paint(p, VIEW)
    if (t >= next) {
      next += every
      seen(p, t)
    }
  }
  return dream
}

const lightOf = ({ px32 }: Screen): number => px32.reduce((n, v) => n + (v & 255) + ((v >> 8) & 255) + ((v >> 16) & 255), 0) / px32.length / 765

describe('the ages of a land', () => {
  test('are the same each time they are made', () => {
    const again = aged(LAND_RUNG)
    expect(Bun.hash(again.words.buffer)).toBe(Bun.hash(LIVING.words.buffer))
    expect(Bun.hash(again.place.buffer)).toBe(Bun.hash(LIVING.place.buffer))
  })

  test('have a wood that grows only where land lives', () => {
    expect(BARE.stages).toBe(1)
    expect(LIVING.stages).toBeGreaterThan(3)
    const n = LIVING.w * LIVING.h
    const last = LIVING.words.subarray((LIVING.stages - 1) * n)
    const changed = last.reduce((c, v, o) => c + (v === LIVING.words[o] ? 0 : 1), 0)
    expect(changed).toBeGreaterThan(5000)
  })

  test('let the green come from where the pilot walked', () => {
    const orderAt = (col: number): number => LIVING.place[MIDDLE.row * LIVING.w + col] & (ORDERS - 1)
    expect(orderAt(FROM.col)).toBeLessThan(orderAt(FROM.col + 400))
  })
})

describe('a sleep', () => {
  test('goes from day to night and back, and never flashes', () => {
    const light: number[] = []
    slept(false, 16, 0.1, (p, t) => (t > 1 ? light.push(lightOf(p)) : 0))
    let turns = 0
    let from = light[0]
    let way = 0
    for (const v of light) {
      const step = Math.sign(v - from)
      if (Math.abs(v - from) > 0.05) {
        turns += way !== 0 && step !== way ? 1 : 0
        way = step
        from = v
      } else if (step === way) {
        from = v
      }
    }
    expect(turns).toBeGreaterThan(1)
    expect(turns / 16).toBeLessThan(3)
    expect(Math.max(...light.slice(1).map((v, k) => Math.abs(v - light[k])))).toBeLessThan(0.06)
  })

  test('keeps the light still for who wants less motion', () => {
    const light: number[] = []
    slept(true, 8, 0.1, (p) => light.push(lightOf(p)))
    expect(Math.max(...light.slice(12, 38)) - Math.min(...light.slice(12, 38))).toBeLessThan(0.05)
  })

  test('lets the green creep, however fast the years run', () => {
    const dream = new Dream(true)
    const p = new Screen()
    p.size(320, 200, false)
    dream.take(BARE)
    const green: number[] = []
    dream.step(0.05, true, 300, 0)
    for (let t = 0; t < 12; t += 0.05) {
      dream.step(0.05, true, 300, 5000)
      dream.paint(p, VIEW)
      if (Math.abs(t - Math.round(t)) < 0.025) {
        green.push(p.px32.reduce((n, v) => n + (((v >> 8) & 255) > (v & 255) * 1.1 ? 1 : 0), 0))
      }
    }
    expect(green[3]).toBeGreaterThan(green[1])
    expect(green[5]).toBeGreaterThan(green[2])
  })

  test('does not begin before he sleeps, though the green goes on', () => {
    const dream = new Dream(false)
    dream.take(LIVING)
    for (let t = 0; t < 4; t += 0.05) {
      dream.step(0.05, false, 288, 100 + t * 9)
    }
    expect(dream.share).toBe(0)
  })

  test('ends in the hour the ground is lit by', () => {
    const dream = slept(false, 12, 99, () => undefined)
    for (let k = 0; k < 200; k++) {
      dream.step(0.05, false, 288, 720)
    }
    expect(dream.share).toBe(0)
    expect(dream.isGreen).toBe(false)
  })
})

test('asleep the ground has the green it has awake, the shores own and a patch far from her, until life there dies', () => {
  const living: RigPrep = { ...prep, look: { ...NEUTRAL_LOOK, life: 1 } }
  const g = bake(1)
  const news = (extra: Partial<News>): News => ({ year: 100, turn: null, turns: [], prep: living, mode: 1, rung: 1, peopled: false, lived: false, people: null, acts: [], star: 'burns', arrived: false, night: QUIET, sun: [255, 240, 200], ...extra })
  const greenOf = (why: 'took' | 'replaced', people: People | null = null): { shown: readonly Patch[]; ages: Ages } => {
    const spread = new Spread(() => undefined)
    spread.begin(7, 1)
    spread.stand(g.spot)
    const first = news(why === 'took' ? { rung: 0, prep: { ...prep, look: { ...NEUTRAL_LOOK, life: 0 } } } : {})
    spread.wade({ col: MIDDLE.col + 110, row: MIDDLE.row + 50 }, first)
    const after = news({ acts: [{ sysId: 7, slot: 1, kind: 'seed', took: true, why, year: 100, rung: 1, cell: 0 } as ActRow] })
    for (let k = 0; k < 600; k++) {
      spread.step(0.1, first, false)
    }
    return { shown: spread.shown(after), ages: bakeAges({ prep: living, cell: g.spot, people, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, ship: MIDDLE, from: spread.patches[0] }) }
  }
  const screen = (): Screen => {
    const p = new Screen()
    p.size(320, 200, false)
    return p
  }
  const awake = (green: readonly Patch[]): Uint32Array => {
    const p = screen()
    const kept = new KeptGround()
    for (let k = 0; k < 200; k++) {
      kept.paint(p, g, VIEW, k / 10, green)
    }
    return p.px32.slice()
  }
  /* He lies down, and in his sleep the news of the world is `then` for the last `lasts` steps. */
  const asleep = (ages: Ages, green: readonly Patch[], then?: { green: readonly Patch[]; news: News }, lasts = 45): Uint32Array => {
    const p = screen()
    const board = new Aboard(() => undefined, true)
    board.dream.take(ages)
    const still = { x: 0, y: 0, keys: false, click: null, held: false, act: false, rest: false, rise: false }
    for (let k = 0; k < 110; k++) {
      board.step(0.05, { ...still, act: k === 1, rest: k > 0 && k < 20 }, { ship: false, mark: false, smoke: false }, news({}))
      const late = then !== undefined && k >= 110 - lasts
      board.live(0.05, true, false, late ? then.green : green, late ? then.news : news({}), { step: () => undefined } as never)
    }
    expect(board.sleep.asleep).toBe(true)
    board.dream.paint(p, VIEW)
    return p.px32.slice()
  }
  const differ = (a: Uint32Array, b: Uint32Array): number => a.reduce((n, v, o) => n + (v === b[o] ? 0 : 1), 0)
  for (const why of ['replaced', 'took'] as const) {
    const { shown, ages } = greenOf(why)
    const bare = asleep(ages, [])
    const day = differ(awake(shown), awake([]))
    expect(day).toBeGreaterThan(500)
    const night = differ(asleep(ages, shown), bare)
    expect(night / day).toBeGreaterThan(0.95)
    expect(night / day).toBeLessThan(1.05)
    if (why === 'replaced') {
      const risen = differ(asleep(ages, shown, { green: shown.slice(-1), news: news({ rung: LAND_RUNG }) }), bare)
      expect(risen).toBe(night)
      const died = { green: [], news: news({ rung: 0 }) }
      expect(differ(asleep(ages, shown, died), bare)).toBe(0)
      const shores = shown.filter((patch) => patch.least !== undefined)
      const all = differ(asleep(ages, shores), bare)
      expect(all).toBeGreaterThan(100)
      const going = differ(asleep(ages, shores, died, 20), bare) / all
      expect(going).toBeGreaterThan(0.3)
      expect(going).toBeLessThan(0.7)
      const coming = differ(asleep(ages, [], { green: shores, news: news({}) }, 20), bare) / all
      expect(coming).toBeGreaterThan(0.3)
      expect(coming).toBeLessThan(0.7)
    }
  }
})

test('a village on land without life hides no green in a sleep, and one on living land needs none', () => {
  const cells = MAP.cols * MAP.rows
  const land = { mode: MODE.surface, habList: [], temp: new Float32Array(cells).fill(0.55), area: new Float32Array(cells), hab: new Uint8Array(cells), habCells: 0 } as unknown as People['land']
  /* Where no lake lies: the ground leaves it to the page to fill, a sleep has it full. */
  const cell = [60, 71, 82, 93, 104].map((col) => bake(0, col)).find((g) => g.lake === undefined)!.spot
  const people: People = { seed: 4242, hue: 12, lean: 0, land, villages: [{ id: 3, cell, size: 0.03, era: 1, purpose: 1 }], ruins: [] }
  const shown: readonly Patch[] = [{ col: 0, row: 0, r: Infinity, least: MAT_LEAST }]
  const VILLAGE = (life: number): Ages => bakeAges({ prep: { ...prep, look: { ...NEUTRAL_LOOK, life } }, cell, people, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, ship: MIDDLE, from: MIDDLE })
  const seen = (ages: Ages, mats: boolean): Uint32Array => {
    const p = new Screen()
    p.size(320, 200, false)
    const dream = new Dream(true)
    dream.take(ages)
    for (let k = 0; k < 80; k++) {
      dream.step(0.05, true, 288, 0, mats)
    }
    expect(dream.isGreen).toBe(ages.living)
    dream.paint(p, VIEW)
    return p.px32.slice()
  }
  const differ = (a: Uint32Array, b: Uint32Array): number => a.reduce((n, v, o) => n + (v === b[o] ? 0 : 1), 0)
  const day = (green: readonly Patch[]): Uint32Array => {
    const p = new Screen()
    p.size(320, 200, false)
    const g = bakeGround({ prep: { ...prep, look: { ...NEUTRAL_LOOK, life: 1 } }, cell, find: false, people, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
    expect(g.hamlets.length).toBeGreaterThan(0)
    const kept = new KeptGround()
    for (let k = 0; k < 200; k++) {
      kept.paint(p, g, VIEW, k / 10, green)
    }
    return p.px32.slice()
  }
  const low = VILLAGE(1)
  expect(low.kind).toBe('homes')
  const awake = differ(day(shown), day([]))
  const night = differ(seen(low, true), seen(low, false)) / awake
  expect(awake).toBeGreaterThan(500)
  expect(night).toBeGreaterThan(0.95)
  expect(night).toBeLessThan(1.05)
  const high = VILLAGE(LAND_RUNG)
  expect(differ(seen(high, true), seen(high, false))).toBe(0)
})

test('the snow has its colours in the first moment it falls, and those of the hour', () => {
  const [m] = LIVING.mats
  const sun = (light: number) => ({ x: 0, y: 0, z: 1, beam: [light, light, light], sky: [light, light, light], lamps: 0, lamp: [0, 0, 0] }) as const
  const stuffs = [LIVING.land, LIVING.film, LIVING.land] as const
  const white = (table: InkTable): number[] => Array.from({ length: AIRS * 28 }, (_, k) => table.inks[((LOOK.snow * AIRS + Math.floor(k / 28)) << SHEET_BITS) | (m << (LEVEL_BITS + 1)) | (k % 28)])
  const fresh = (light: number): number[] => {
    const table = new InkTable()
    table.mix(stuffs, LIVING.mats, sun(light), true)
    return white(table)
  }
  for (const before of [1, 2]) {
    const table = new InkTable()
    for (let k = 0; k < before; k++) {
      table.mix(stuffs, LIVING.mats, sun(0.4), false)
    }
    expect(white(table).every((v) => v === 0)).toBe(true)
    table.mix(stuffs, LIVING.mats, sun(0.4), true)
    expect(white(table)).toEqual(fresh(0.4))
    for (let k = 0; k < before; k++) {
      table.mix(stuffs, LIVING.mats, sun(0.4), false)
    }
    table.mix(stuffs, LIVING.mats, sun(0.1), true)
    expect(white(table)).toEqual(fresh(0.1))
  }
})

describe('the kept ground', () => {
  test('is laid down as it was made, and green comes up in it where the boots were', () => {
    const p = new Screen()
    p.size(320, 200, false)
    const view = { cx: MIDDLE.col, cy: MIDDLE.row, sx: 160, sy: 100, z: 1 }
    const g = bake(0)
    const kept = new KeptGround()
    kept.paint(p, g, view, 0, [])
    const bare = p.px32.slice()
    for (let k = 1; k < 40; k++) {
      kept.paint(p, g, view, k / 20, [{ col: MIDDLE.col, row: MIDDLE.row, r: 60 }])
    }
    const changed = p.px32.reduce((n, v, o) => n + (v === bare[o] ? 0 : 1), 0)
    expect(bare.some((v) => v !== 0xff000000)).toBe(true)
    expect(changed).toBeGreaterThan(1000)
  })
})
