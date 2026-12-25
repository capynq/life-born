import { expect, test } from 'bun:test'
import { makePlate, type Plate } from '../src/render/closer/bake/plate'
import type { Light } from '../src/render/closer/bake/ask'
import { TownBake } from '../src/render/closer/bake/townBake'
import { FACADE } from '../src/render/closer/build/facade'
import { CORE_FRAME } from '../src/render/closer/frame'
import { layLots, makeLayers, STATUS } from '../src/render/closer/layers'
import { sampleCity } from '../src/render/closer/sample'
import { siteFor } from '../src/render/closer/sites'
import type { Stand } from '../src/render/closer/town/stand'
import { standOf } from '../src/render/closer/town/standOf'
import { CAUSE, type CloserCity } from '../src/render/closer/types'

const LIGHT: Light = { side: 2.7, up: 0.5, tint: [1, 1, 1], season: 1, turns: 1, rock: null, ink: {} }

function townOf(family: number, era: number, end: Partial<CloserCity> = {}): { key: ConstructorParameters<typeof TownBake>[0]; stand: (count: number) => Stand; full: number } {
  const city = sampleCity(family, era, 0, { site: siteFor(family), seed: 11 + family, ...end })
  const key = { site: city.site, family, seed: city.seed, port: true }
  const { plan } = new TownBake(key)
  const layers = layLots(city, plan, { toWater: [0, 0], toHill: [0, 0] }, makeLayers(plan.count))
  const reach = standOf(city, plan, layers).reach
  return { key, stand: (count) => ({ ...standOf(city, plan, layers, count), reach, rise: layers.rise.slice() }), full: Math.min(layers.now, plan.count) }
}

function off(a: Plate, b: Plate): number {
  let n = 0
  for (let o = 0; o < a.tones.length; o++) {
    n += a.tones[o] !== b.tones[o] || a.rows[o] !== b.rows[o] ? 1 : 0
  }
  return n + Math.abs(a.paneCount - b.paneCount)
}

/* A house that goes up repaints its own surroundings; the picture must be the one a whole bake gives. */
for (const [family, era] of [[0, 1], [0, 3], [0, 5], [1, 2], [2, 4], [3, 2], [3, 7]]) {
  test(`a changed lot leaves the same picture as a whole bake (people ${family}, age ${era})`, () => {
    const { key, stand, full } = townOf(family, era)
    const [step, whole] = [new TownBake(key), new TownBake(key)]
    const [a, b] = [makePlate(CORE_FRAME), makePlate(CORE_FRAME)]
    step.stand(stand(full - 6), CORE_FRAME)
    let worst = 0
    for (let k = 5; k >= 0; k--) {
      for (const rise of [0.2, 0.6, 1]) {
        const now = stand(full - k)
        now.rise[full - k - 1] = rise
        step.stand(now, CORE_FRAME)
        step.light(LIGHT, a)
        whole.stand(now, CORE_FRAME, true)
        whole.light(LIGHT, b)
        worst = Math.max(worst, off(a, b))
      }
    }
    expect(worst).toBe(0)
  }, 60000)
}

/* Where a town has ended or was thrown back, one house more in ruins must not change the rest either. */
const ENDS: readonly [string, number, number, Partial<CloserCity>][] = [
  ['dead by war', 0, 3, { cause: CAUSE.war, ruinAge: 1e5 }],
  ['dead by plague, long ago', 3, 5, { cause: CAUSE.plague, ruinAge: 1e7 }],
  ['a village after a Fall', 2, 1, { fallEra: 6 }],
]
for (const [name, family, era, end] of ENDS) {
  test(`a house falling to ruin leaves the same picture as a whole bake (${name})`, () => {
    const { key, stand, full } = townOf(family, era, end)
    const [step, whole] = [new TownBake(key), new TownBake(key)]
    const [a, b] = [makePlate(CORE_FRAME), makePlate(CORE_FRAME)]
    const now = stand(full)
    now.status = now.status.slice()
    step.stand(now, CORE_FRAME)
    for (const k of [2, full >> 1, full - 2]) {
      now.status[k] = now.status[k] === STATUS.ruin ? STATUS.abandoned : STATUS.ruin
      const next = { ...now, status: now.status.slice() }
      step.stand(next, CORE_FRAME)
      step.light(LIGHT, a)
      whole.stand(next, CORE_FRAME, true)
      whole.light(LIGHT, b)
      expect(off(a, b)).toBe(0)
    }
  }, 60_000)
}

/* The great station of the industrial age is what the eye meets first there: its glass must curve, not stand as a slab, and shine from within at night. */
test('the hall of a station is an arch of glass with light inside', () => {
  const { key, stand, full } = townOf(0, 4)
  const bake = new TownBake(key)
  bake.stand(stand(full), CORE_FRAME)
  const plate = makePlate(CORE_FRAME)
  bake.light({ ...LIGHT, up: -0.35 }, plate)
  const { f } = bake.site!
  const glass = [...f.pattern.keys()].filter((c) => f.pattern[c] === FACADE.skylight)
  const row = glass.filter((c) => Math.floor(c / f.w) === Math.floor(glass[glass.length >> 1] / f.w)).map((c) => f.top[c])
  const mid = row.length >> 1
  expect(row[mid] - row[0]).toBeGreaterThan(5)
  expect(row.slice(1, mid).every((v, i) => v >= row[i])).toBe(true)
  const seen = new Set(glass.map((c) => (Math.floor(c / f.w) - f.top[c]) * f.w + (c % f.w)))
  const lit = [...plate.panes.subarray(0, plate.paneCount)].filter((o, k) => seen.has(o) && plate.turns[k] < plate.lamps * 65534)
  expect(lit.length).toBeGreaterThan(20)
}, 60000)
