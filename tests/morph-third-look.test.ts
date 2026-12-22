import { beforeEach, describe, expect, test } from 'bun:test'
import { MorphBook, type MorphView } from '../src/render/morphBook'
import { MorphSurface } from '../src/render/morphSlot'
import { clearClimateCache, clearSurfaceCache } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import type { MorphPlan, MorphSide } from '../src/surface/morphPlan'
import { generateSystem, type PlanetClass } from '../src/systems'

const PLANET = { ...generateSystem(5).planets[0], wet: true, bare: undefined }
const SEED = 4242
const TICK_MS = 1000 / 60
const WARM: Record<string, number> = { temperate: 285, desert: 330, frozen: 200 }

interface Made {
  plans: { a: MorphSide; b: MorphSide; plan: MorphPlan }[]
  sides: Map<string, { current: unknown; climateMap: unknown }>
}

/* The maps of its sides that a slot shows without the slices having made them: a plan is found by the very maps it joins, so one made ahead holds them. */
function madeLate(made: Made, ahead: Made['plans']): number {
  const ready = ahead.flatMap((p) => [p.a, p.b])
  return [...made.sides.values()].filter((side) => !ready.some((m) => m.surface === side.current && m.climate === side.climateMap)).length
}

/* A slot on a temperate world that has been looked at for a while, with the book's clock running. */
function settled(): { slot: MorphSurface; tell: (cls: PlanetClass) => MorphView; show: (view: MorphView, cls: PlanetClass) => void; slices: (cls: PlanetClass, now: () => MorphView) => ReturnType<MorphSurface['makeSlices']> } {
  const book = new MorphBook()
  const slot = new MorphSurface(book)
  let ms = 0
  const tell = (cls: PlanetClass): MorphView => {
    ms += TICK_MS
    book.tick(ms, false)
    return slot.follow(PLANET, cls, SEED, 0, WARM[cls], NEUTRAL_LOOK)
  }
  const show = (view: MorphView, cls: PlanetClass): void => {
    slot.show(view, PLANET, cls, SEED, 0, WARM[cls], 0, undefined, NEUTRAL_LOOK)
  }
  for (let n = 0; n < 90; n++) {
    show(tell('temperate'), 'temperate')
  }
  return { slot, tell, show, slices: (cls, now) => slot.makeSlices(now, PLANET, cls, SEED, 0, WARM[cls], 0, NEUTRAL_LOOK) }
}

/* Makes the change to desert in slices, with the frozen look arriving before slice `at` (after the last one, as in the ground bake, when there are fewer). True when it came before the end. */
function interrupted(at: number): boolean {
  const { slot, tell, show, slices } = settled()
  const made = slot as unknown as Made
  let cls: PlanetClass = 'desert'
  let view = tell(cls)
  for (let n = 0; n < 60; n++) {
    view = tell(cls)
  }
  const job = slices('desert', () => view)
  let ready: { view: MorphView } | null = null
  let n = 0
  while (ready === null) {
    cls = n === at ? 'frozen' : cls
    view = tell(cls)
    const step = job.next()
    ready = step.done === true ? step.value : null
    n++
  }
  const early = cls === 'frozen'
  for (let k = 0; k < 5; k++) {
    view = tell('frozen')
  }
  const plans = [...made.plans]
  show(ready.view, 'desert')
  expect(made.plans.filter((p) => !plans.includes(p)).length).toBe(0)
  expect(made.sides.size).toBeGreaterThan(0)
  expect(madeLate(made, plans)).toBe(0)
  expect(slot.morph?.latch.to.cls).toBe('desert')
  expect(slot.morph?.step).toBeGreaterThan(0)

  /* The look that came meanwhile is the next one made, and the change runs to its end. */
  const next = slices('frozen', () => view)
  for (ready = null; ready === null; ) {
    view = tell('frozen')
    const step = next.next()
    ready = step.done === true ? step.value : null
  }
  const before = [...made.plans]
  show(ready.view, 'frozen')
  expect(made.plans.filter((p) => !before.includes(p)).length).toBe(0)
  expect(madeLate(made, before)).toBe(0)
  expect(slot.morph?.latch.to.cls).toBe('frozen')
  for (let k = 0; k < 900; k++) {
    show(tell('frozen'), 'frozen')
  }
  expect(slot.morph).toBeNull()
  expect(slot.current?.kind).toBe('frozen')
  return early
}

beforeEach(() => {
  clearSurfaceCache()
  clearClimateCache()
})

describe('a third look that arrives while a change is being made', () => {
  test('at any slice, and after the last one, leaves nothing for the frame that shows the picture to make', () => {
    let at = 1
    while (interrupted(at)) {
      at++
    }
    expect(at).toBeGreaterThan(10)
  }, 30_000)
})
