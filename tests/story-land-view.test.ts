import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Screen } from '../src/story/base/screen'
import type { Ages } from '../src/story/land/aboard/ages/ages'
import { ORDERS } from '../src/story/land/aboard/ages/ages.constants'
import { bakeAges } from '../src/story/land/aboard/ages/bakeAges'
import { Dream } from '../src/story/land/aboard/dream'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { MIDDLE } from '../src/story/land/ground/ground.constants'
import type { Ground } from '../src/story/land/ground/ground'
import { MAP } from '../src/story/land/spot'
import { AIRS, InkTable, LEVEL_BITS, LOOK, SHEET_BITS } from '../src/story/land/aboard/view/inkTable'
import { KeptGround } from '../src/story/land/view/keptGround'
import { samplePlanet } from '../src/surface'
import { LAND_RUNG } from '../src/surface/lifeGate'
import { NEUTRAL_LOOK } from '../src/surface/look'

const prep: RigPrep = { planet: samplePlanet('temperate', 4242), cls: 'temperate', starSeed: 4242, seedIndex: 1, tempK: 288, look: { ...NEUTRAL_LOOK, life: LAND_RUNG } }
const bake = (life: number): Ground => bakeGround({ prep: { ...prep, look: { ...NEUTRAL_LOOK, life } }, cell: 30 * MAP.cols + 60, find: true, people: null, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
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
